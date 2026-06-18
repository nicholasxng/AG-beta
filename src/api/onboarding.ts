import express, { Response } from "express";

const router = express.Router();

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
router.post("/upload", async (req, res) => {
  const { resumeText } = req.body;
  if (!resumeText) {
    return res.status(400).json({ error: "resumeText is required" });
  }

  try {
    // TODO: AGY-11 execute ingestResume node and return threadId
    const mockThreadId = "thread-" + Date.now();
    res.json({ threadId: mockThreadId });
  } catch (error: any) {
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
