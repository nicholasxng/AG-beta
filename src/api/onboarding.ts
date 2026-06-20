import express, { Response } from "express";
import multer from "multer";
import { PDFParse } from "pdf-parse";
import * as mammoth from "mammoth";
import { createOnboardingWorkflow } from "../agents/onboardingWorkflow";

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
      res.write(`data: ${JSON.stringify({ type: "done", result })}\n\n`);
      res.end();
    })
    .catch((error) => {
      console.error(`[Workflow] SSE Error: ${error.message}`);
      res.write(`data: ${JSON.stringify({ type: "error", error: error.message })}\n\n`);
      res.end();
    });
}

// AGY-5: Base endpoint for resume upload
router.post("/upload", upload.single("resume"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "No resume file provided" });
  }

  try {
    let resumeText = "";
    if (req.file.mimetype === "application/pdf") {
      const parser = new PDFParse({ data: new Uint8Array(req.file.buffer) });
      const pdfData = await parser.getText();
      resumeText = pdfData.text;
    } else if (
      req.file.mimetype === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
      req.file.originalname.endsWith(".docx")
    ) {
      const result = await mammoth.extractRawText({ buffer: req.file.buffer });
      resumeText = result.value;
    } else {
      resumeText = req.file.buffer.toString("utf-8");
    }

    const workflow = createOnboardingWorkflow();
    const threadId = "thread-" + Date.now();
    const config = { configurable: { thread_id: threadId } };

    // Invoke the workflow with the resumeText
    const result = await workflow.invoke({ resumeText }, config);

    res.json({ thread_id: threadId, profile: result.profile });
  } catch (error: any) {
    console.error("[Onboarding Upload Error]", error);
    res.status(500).json({ error: error.message });
  }
});

// AGY-6: SSE streaming endpoint
router.get("/stream/:threadId", async (req, res) => {
  const { threadId } = req.params;

  console.log(`[Onboarding] Starting Stream for thread: ${threadId}`);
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
    return res.status(400).json({ error: "message is required" });
  }

  try {
    // TODO: execute graph resume with user message
    res.json({ success: true, threadId });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
