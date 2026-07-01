import express, { Response } from "express";
import multer from "multer";
import { PDFParse } from "pdf-parse";
import { createOnboardingWorkflow } from "../agents/onboardingWorkflow";
import logger from "../lib/logger";

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

function withSSE(res: Response, handler: (onChunk: (chunk: string) => void) => Promise<any>) {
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
      logger.error("[SSE] Stream error", { error: error.message, stack: error.stack });
      res.write(`data: ${JSON.stringify({ type: "error", error: error.message })}\n\n`);
      res.end();
    });
}

// AGY-5: Base endpoint for resume upload
router.post("/upload", upload.single("resume"), async (req, res) => {
  if (!req.file) {
    logger.warn("[Upload] Attempted upload with no file");
    return res.status(400).json({ error: "No resume file provided" });
  }

  logger.info("[Upload] Received file", { 
    filename: req.file.originalname, 
    mimetype: req.file.mimetype,
    size: req.file.size
  });

  try {
    let resumeText = "";
    if (req.file.mimetype === "application/pdf") {
      logger.info("[Upload] Parsing PDF resume");
      const parser = new PDFParse({ data: new Uint8Array(req.file.buffer) });
      const pdfData = await parser.getText();
      resumeText = pdfData.text;
    } else {
      logger.info("[Upload] Reading text/docx resume as string");
      resumeText = req.file.buffer.toString('utf-8');
    }

    logger.debug("[Upload] Extracted resume text details", { 
      textLength: resumeText.length 
    });

    const workflow = createOnboardingWorkflow();
    const threadId = "thread-" + Date.now();
    const config = { configurable: { thread_id: threadId } };
    
    logger.info("[Upload] Invoking onboarding workflow", { threadId });
    
    // Invoke the workflow with the resumeText
    const result = await workflow.invoke({ resumeText }, config);

    logger.info("[Upload] Workflow invocation completed", { 
      threadId, 
      profileStatus: result.profile?.status 
    });

    res.json({ thread_id: threadId, profile: result.profile });
  } catch (error: any) {
    logger.error("[Upload] Upload endpoint failed", { 
      error: error.message, 
      stack: error.stack 
    });
    if (error.message && error.message.includes("EXTRACTION_FAILED")) {
      return res.status(502).json({ error: "EXTRACTION_FAILED" });
    }
    res.status(500).json({ error: error.message });
  }
});

// AGY-6: SSE streaming endpoint
router.get("/stream/:threadId", async (req, res) => {
  const { threadId } = req.params;

  logger.info(`[SSE] Starting Stream request`, { threadId });
  withSSE(res, async (onChunk) => {
    // TODO: AGY-15 wire to meetAndGreet node to emit tokens
    onChunk("Connecting to workflow...");
    await new Promise(resolve => setTimeout(resolve, 500));
    return { status: "connected" };
  });
});

// AGY-13: Resume LangGraph thread with user message
router.post("/message/:threadId", async (req, res) => {
  const { threadId } = req.params;
  const { message } = req.body;

  if (!message) {
    logger.warn("[Message] Message missing in request body", { threadId });
    return res.status(400).json({ error: "message is required" });
  }

  logger.info("[Message] Resuming thread with message", { threadId, messageLength: message.length });

  try {
    // TODO: execute graph resume with user message
    res.json({ success: true, threadId });
  } catch (error: any) {
    logger.error("[Message] Failed to resume thread", { 
      threadId, 
      error: error.message, 
      stack: error.stack 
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

  logger.info("[ProfileSync] Syncing profile with LangGraph state", { threadId });

  try {
    const workflow = createOnboardingWorkflow();
    const config = { configurable: { thread_id: threadId } };
    
    // Map the rich UI Profile to the abstract UserProfile for the Agent
    const experienceString = Array.isArray(profile.experience) 
      ? profile.experience.map((e: any) => `${e.role} at ${e.company} (${e.period})`).join("\n")
      : "";

    const mappedUserProfile = {
      experience: experienceString,
      skills: profile.skills || [],
      intangibles: profile.intangibles || "",
      motivations: profile.motivations || "",
      nextRole: profile.nextRole || "",
      status: profile.status || "VERIFYING"
    };

    // Push state directly into the checkpointer memory
    await workflow.updateState(config, { profile: mappedUserProfile });
    
    logger.info("[ProfileSync] Successfully updated LangGraph state", { threadId });
    res.json({ success: true, threadId });
  } catch (error: any) {
    logger.error("[ProfileSync] Failed to sync profile", { 
      threadId, 
      error: error.message, 
      stack: error.stack 
    });
    res.status(500).json({ error: error.message });
  }
});

export default router;
