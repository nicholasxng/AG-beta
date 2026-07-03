import express, { Response } from "express";
import multer from "multer";
import { GoogleGenAI } from "@google/genai";
import { createOnboardingWorkflow } from "../agents/onboardingWorkflow";
import logger from "../lib/logger";

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

// Supported MIME types for multimodal document ingestion (FR-003)
const SUPPORTED_MIME_TYPES: Record<string, string> = {
  "application/pdf": "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain": "text/plain",
};

/**
 * AGY-62: Extract resume text from a raw file buffer using Gemini's native
 * multimodal API (FR-003). Replaces pdf-parse local parsing entirely.
 *
 * Returns structured text extracted natively by Gemini — no local parsing.
 * Falls back gracefully to empty string on failure (AGY-30 hardening handles error propagation).
 */
async function extractResumeWithGemini(
  fileBuffer: Buffer,
  mimeType: string
): Promise<string> {
  const apiKey =
    process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    throw new Error("No Gemini API key configured");
  }

  const genai = new GoogleGenAI({ apiKey });
  const base64Data = fileBuffer.toString("base64");

  logger.info("[Gemini Multimodal] Sending document for text extraction", {
    mimeType,
    bytes: fileBuffer.length,
  });

  const response = await genai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: [
      {
        role: "user",
        parts: [
          {
            inlineData: {
              mimeType,
              data: base64Data,
            },
          },
          {
            text: "Extract the full text content of this resume document. Preserve all sections, dates, titles, roles, company names, skills, and accomplishments. Output only the extracted text — no commentary, no formatting.",
          },
        ],
      },
    ],
  });

  const extractedText =
    response.candidates?.[0]?.content?.parts?.[0]?.text ?? "";

  logger.info("[Gemini Multimodal] Document extraction complete", {
    extractedLength: extractedText.length,
  });

  return extractedText;
}

function withSSE(
  res: Response,
  handler: (onChunk: (chunk: string) => void) => Promise<any>
) {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");

  const onChunk = (chunk: string) => {
    res.write(`data: ${JSON.stringify({ type: "chunk", text: chunk })}\n\n`);
  };

  handler(onChunk)
    .then((result) => {
      logger.info("[SSE] Stream ended successfully", { result });
      res.write(`data: ${JSON.stringify({ type: "done", result })}\n\n`);
      res.end();
    })
    .catch((error) => {
      logger.error("[SSE] Stream error", {
        error: error.message,
        stack: error.stack,
      });
      res.write(
        `data: ${JSON.stringify({ type: "error", error: error.message })}\n\n`
      );
      res.end();
    });
}

// AGY-5 / AGY-62: Resume upload — Gemini multimodal extraction (no pdf-parse)
router.post("/upload", upload.single("resume"), async (req, res) => {
  if (!req.file) {
    logger.warn("[Upload] Attempted upload with no file");
    return res.status(400).json({ error: "No resume file provided" });
  }

  const { mimetype, originalname, size, buffer } = req.file;

  logger.info("[Upload] Received file", {
    filename: originalname,
    mimetype,
    size,
  });

  // Validate MIME type (FR-002.1 client-side check is first; this is server-side guard)
  if (!SUPPORTED_MIME_TYPES[mimetype]) {
    logger.warn("[Upload] Unsupported file type", { mimetype });
    return res.status(400).json({ error: "Unsupported file type" });
  }

  try {
    // AGY-62: Use Gemini multimodal API to extract text natively (FR-003)
    // No pdf-parse. Raw bytes → Gemini → extracted text.
    const resumeText = await extractResumeWithGemini(buffer, SUPPORTED_MIME_TYPES[mimetype]);

    if (!resumeText || resumeText.trim().length === 0) {
      logger.warn("[Upload] Gemini returned empty text extraction");
      // Return empty profile canvas per FR-003.1 — frontend handles fallback UX
      return res.status(200).json({
        thread_id: null,
        profile: { status: "PENDING" },
        extraction_warning: "Document appears to contain no readable text.",
      });
    }

    logger.debug("[Upload] Extracted resume text via Gemini multimodal", {
      textLength: resumeText.length,
    });

    const workflow = createOnboardingWorkflow();
    const threadId = "thread-" + Date.now();
    const config = { configurable: { thread_id: threadId } };

    logger.info("[Upload] Invoking onboarding workflow", { threadId });

    const result = await workflow.invoke({ resumeText }, config);

    logger.info("[Upload] Workflow invocation completed", {
      threadId,
      profileStatus: result.profile?.status,
    });

    res.json({ thread_id: threadId, profile: result.profile });
  } catch (error: any) {
    logger.error("[Upload] Upload endpoint failed", {
      error: error.message,
      stack: error.stack,
    });
    if (
      error.message &&
      (error.message.includes("EXTRACTION_FAILED") ||
        error.message.includes("No Gemini API key"))
    ) {
      return res.status(502).json({ error: "EXTRACTION_FAILED" });
    }
    res.status(500).json({ error: error.message });
  }
});

// AGY-6 & AGY-15: SSE streaming endpoint for meetAndGreet tokens
router.get("/stream/:threadId", async (req, res) => {
  const { threadId } = req.params;

  logger.info(`[SSE] Starting Stream request`, { threadId });
  withSSE(res, async (onChunk) => {
    const workflow = createOnboardingWorkflow();
    const config = { configurable: { thread_id: threadId } };
    
    // AGY-15: Resume the graph from the interruption point.
    // passing `null` resumes execution. streamEvents intercepts the LLM tokens.
    const stream = await workflow.streamEvents(null, { ...config, version: "v2" });
    
    for await (const event of stream) {
      if (event.event === "on_chat_model_stream") {
        const chunkText = event.data.chunk?.content;
        if (typeof chunkText === "string" && chunkText.length > 0) {
          onChunk(chunkText);
        }
      }
    }
    
    // Fetch the final state after the graph pauses again (or finishes)
    const finalState = await workflow.getState(config);
    return { 
      status: finalState.values?.profile?.status || "VERIFYING",
      profile: finalState.values?.profile || null
    };
  });
});

// AGY-13 & AGY-16: Resume LangGraph thread with user message
router.post("/message/:threadId", async (req, res) => {
  const { threadId } = req.params;
  const { message } = req.body;

  if (!message) {
    logger.warn("[Message] Message missing in request body", { threadId });
    return res.status(400).json({ error: "message is required" });
  }

  logger.info("[Message] Resuming thread with message", {
    threadId,
    messageLength: message.length,
  });

  try {
    const workflow = createOnboardingWorkflow();
    const config = { configurable: { thread_id: threadId } };
    
    // AGY-16: Inject the user's message into the thread's memory BEFORE resuming.
    // The client will subsequently hit GET /stream to resume the graph and fetch the response.
    await workflow.updateState(config, {
      messages: [{ role: "user", content: message }]
    });

    res.json({ success: true, threadId });
  } catch (error: any) {
    logger.error("[Message] Failed to resume thread", {
      threadId,
      error: error.message,
      stack: error.stack,
    });
    res.status(500).json({ error: error.message });
  }
});

// AGY-34: Sync UI Profile with LangGraph State
router.post("/profile-sync/:threadId", async (req, res) => {
  const { threadId } = req.params;
  const { profile } = req.body;

  if (!profile) {
    logger.warn("[ProfileSync] Profile missing in request body", { threadId });
    return res.status(400).json({ error: "profile is required" });
  }

  logger.info("[ProfileSync] Syncing profile with LangGraph state", {
    threadId,
  });

  try {
    const workflow = createOnboardingWorkflow();
    const config = { configurable: { thread_id: threadId } };

    const experienceString = Array.isArray(profile.experience)
      ? profile.experience
          .map((e: any) => `${e.role} at ${e.company} (${e.period})`)
          .join("\n")
      : "";

    const mappedUserProfile = {
      name: profile.name || "",
      experience: experienceString,
      skills: profile.skills || [],
      intangibles: profile.intangibles || "",
      motivations: profile.motivations || "",
      nextRole: profile.nextRole || "",
      status: profile.status || "VERIFYING",
    };

    await workflow.updateState(config, { profile: mappedUserProfile });

    logger.info("[ProfileSync] Successfully updated LangGraph state", {
      threadId,
    });
    res.json({ success: true, threadId });
  } catch (error: any) {
    logger.error("[ProfileSync] Failed to sync profile", {
      threadId,
      error: error.message,
      stack: error.stack,
    });
    res.status(500).json({ error: error.message });
  }
});

export default router;
