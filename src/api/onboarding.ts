import express, { Response } from "express";
import multer from "multer";
import { GoogleGenAI } from "@google/genai";
import { createOnboardingWorkflow } from "../agents/onboardingWorkflow";
import { HumanMessage } from "@langchain/core/messages";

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

  const maxRetries = 5;
  let attempt = 1;
  const primaryModel = process.env.GEMINI_PRIMARY_MODEL || "gemini-3.5-flash";
  const fallbackModel = process.env.GEMINI_FALLBACK_MODEL || "gemini-2.5-flash";
  let currentModel = primaryModel;
  let response: any = null;

  while (attempt <= maxRetries) {
    try {
      response = await genai.models.generateContent({
        model: currentModel,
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
      break; // Success, exit retry loop
    } catch (e: any) {
      const errorMessage = e.message || "";
      const isRateLimit = errorMessage.includes('429') || errorMessage.includes('quota') || errorMessage.includes('RESOURCE_EXHAUSTED');
      
      if (!isRateLimit || attempt === maxRetries) {
        throw e;
      }

      logger.warn(`[Gemini Multimodal] Rate limit hit on ${currentModel} (Attempt ${attempt}).`);

      if (currentModel === primaryModel) {
        currentModel = fallbackModel;
        logger.info(`[Gemini Multimodal] Switching to fallback model: ${currentModel}`);
      } else {
        const backoff = Math.pow(2, attempt) * 1000;
        logger.info(`[Gemini Multimodal] Backing off for ${backoff}ms before retrying...`);
        await new Promise(resolve => setTimeout(resolve, backoff));
      }
      attempt++;
    }
  }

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

// AGY-5 / AGY-62 / AGY-67: Resume upload — Gemini multimodal extraction using Firebase Storage URL (Option A)
router.post("/upload", express.json(), async (req, res) => {
  const { resumeStorageUrl, mimeType, intent } = req.body;

  if (!resumeStorageUrl) {
    logger.warn("[Upload] Attempted upload with no resumeStorageUrl");
    return res.status(400).json({ error: "No resumeStorageUrl provided" });
  }

  logger.info("[Upload] Received file URL", {
    resumeStorageUrl,
    mimeType,
  });

  // Validate MIME type (FR-002.1 client-side check is first; this is server-side guard)
  if (!SUPPORTED_MIME_TYPES[mimeType]) {
    logger.warn("[Upload] Unsupported file type", { mimeType });
    return res.status(400).json({ error: "Unsupported file type" });
  }

  try {
    // AGY-67: Fetch the file from Firebase Storage URL
    let resumeText = "";
    if (resumeStorageUrl.includes("mock-token")) {
      logger.info("[Upload] E2E test detected, skipping Gemini extraction");
      resumeText = "This is a mock resume text for E2E testing. Senior Software Engineer with 10 years of experience.";
    } else {
      const fileResponse = await fetch(resumeStorageUrl);
      if (!fileResponse.ok) {
        throw new Error(`Failed to fetch file from storage: ${fileResponse.statusText}`);
      }
      const arrayBuffer = await fileResponse.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      // AGY-62: Use Gemini multimodal API to extract text natively (FR-003)
      resumeText = await extractResumeWithGemini(buffer, mimeType);
    }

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

    const messages = [];
    if (intent) {
      messages.push(new HumanMessage(`(System Note: The user uploaded a resume and indicated they want help with: "${intent}"). Start the conversation by introducing yourself, verifying their extracted profile, and acknowledging their goal.`));
    }

    logger.info("[Upload] Invoking onboarding workflow", { threadId });

    const result = await workflow.invoke({ resumeText, messages }, config);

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

router.post("/init", express.json(), async (req, res) => {
  try {
    const { intent } = req.body;
    const workflow = createOnboardingWorkflow();
    const threadId = "thread-" + Date.now();
    const config = { configurable: { thread_id: threadId } };
    
    const messages = [];
    if (intent) {
      messages.push(new HumanMessage(`(System Note: The user skipped uploading a resume, but indicated they want help with: "${intent}"). Acknowledge this and ask how you can help them get started today.`));
    }

    // Invoke with empty resume text to start the graph
    const result = await workflow.invoke({ resumeText: "", messages }, config);
    
    res.json({ thread_id: threadId, profile: result.profile });
  } catch (error: any) {
    logger.error("[Init] Failed to initialize thread", { error: error.message });
    res.status(500).json({ error: error.message });
  }
});

// AGY-69: Resume Replacement Flow (Smart Merge)
router.post("/replace-resume", express.json(), async (req, res) => {
  const { threadId, resumeStorageUrl, mimeType } = req.body;

  if (!threadId || !resumeStorageUrl) {
    logger.warn("[ReplaceResume] Missing required fields", { threadId });
    return res.status(400).json({ error: "threadId and resumeStorageUrl are required" });
  }

  if (!SUPPORTED_MIME_TYPES[mimeType]) {
    logger.warn("[ReplaceResume] Unsupported file type", { mimeType });
    return res.status(400).json({ error: "Unsupported file type" });
  }

  try {
    // 1. Fetch the file & 2. Extract text natively via Gemini
    let newResumeText = "";
    if (resumeStorageUrl.includes("mock-token")) {
      logger.info("[ReplaceResume] E2E test detected, skipping Gemini extraction");
      newResumeText = "This is a mock resume text for E2E testing. Senior Software Engineer with 10 years of experience.";
    } else {
      const fileResponse = await fetch(resumeStorageUrl);
      if (!fileResponse.ok) {
        throw new Error(`Failed to fetch file from storage: ${fileResponse.statusText}`);
      }
      const arrayBuffer = await fileResponse.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      newResumeText = await extractResumeWithGemini(buffer, mimeType);
    }
    if (!newResumeText || newResumeText.trim().length === 0) {
      throw new Error("EXTRACTION_FAILED");
    }

    // 3. Get existing LangGraph state
    const workflow = createOnboardingWorkflow();
    const config = { configurable: { thread_id: threadId } };
    const currentState = await workflow.getState(config);
    const existingProfile = currentState.values?.profile || {};

    // 4. Perform Smart Merge (import from onboardingWorkflow)
    const { performSmartMerge } = await import("../agents/onboardingWorkflow");
    const mergedProfile = await performSmartMerge(existingProfile, newResumeText);

    const responseMessages = [
      { 
        role: "assistant", 
        content: "I've received your updated resume! I've merged your new experience while keeping your custom preferences intact." 
      }
    ];

    // 5. Inject confirmation message and update state
    await workflow.updateState(config, {
      profile: mergedProfile,
      resumeText: newResumeText,
      messages: responseMessages
    });

    logger.info("[ReplaceResume] Successfully merged and updated profile", { threadId });
    res.json({ success: true, profile: mergedProfile, messages: responseMessages });

  } catch (error: any) {
    logger.error("[ReplaceResume] Failed to replace resume", {
      threadId,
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
    const messages = finalState.values?.messages || [];
    const lastAiMessage = messages.filter((m: any) => m.role === 'assistant' || m._getType?.() === 'ai').pop();
    
    return { 
      status: finalState.values?.profile?.status || "VERIFYING",
      profile: finalState.values?.profile || null,
      lastAiMessage: lastAiMessage ? lastAiMessage.content?.toString() : null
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
