import express, { Response } from "express";
import { GoogleGenAI } from "@google/genai";
import { readJobOpportunities } from "../lib/sheets.ts";
import { readGoogleDoc, createGoogleDoc } from "../lib/docs.ts";
import { WorkflowService, DEFAULT_FALLBACK_MODEL } from "./WorkflowService.ts";
import onboardingRoutes from "./onboarding.ts";

const router = express.Router();

router.use("/onboarding", onboardingRoutes);

function withSSE(res: Response, handler: (onChunk: (chunk: string) => void) => Promise<any>) {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  
  const onChunk = (chunk: string) => {
    res.write(`data: ${JSON.stringify({ type: 'chunk', text: chunk })}\n\n`);
  };

  handler(onChunk)
    .then(result => {
      res.write(`data: ${JSON.stringify({ type: 'done', result })}\n\n`);
      res.end();
    })
    .catch(error => {
      console.error(`[Workflow] SSE Error: ${error.message}`);
      res.write(`data: ${JSON.stringify({ type: 'error', error: error.message })}\n\n`);
      res.end();
    });
}

// Health check
router.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

// Read Google Doc
router.post("/docs/read", async (req, res) => {
  const { documentId, accessToken } = req.body;
  if (!documentId || !accessToken) {
    return res.status(400).json({ error: "documentId and accessToken are required" });
  }

  try {
    const text = await readGoogleDoc(documentId, accessToken);
    res.json({ text });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Create Google Doc
router.post("/docs/create", async (req, res) => {
  const { title, content, accessToken } = req.body;
  if (!title || !content || !accessToken) {
    return res.status(400).json({ error: "title, content, and accessToken are required" });
  }

  try {
    const documentId = await createGoogleDoc(title, content, accessToken);
    res.json({ documentId });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Read Google Sheets
router.get("/models", async (req, res) => {
  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const availableModels = [];
    const listResult = await ai.models.list();
    for await (const model of listResult) {
      if (model.name && (model.name.includes("gemini") || model.name.includes("gemma"))) {
        availableModels.push({
          name: model.name,
          displayName: model.displayName || model.name,
        });
      }
    }
    res.json({ models: availableModels });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post("/sheets/jobs", async (req, res) => {
  const { sheetId, accessToken } = req.body;
  if (!sheetId || !accessToken) {
    return res.status(400).json({ error: "sheetId and accessToken are required" });
  }

  try {
    const jobs = await readJobOpportunities(sheetId, accessToken);
    res.json({ jobs });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Run Workflow Step: Start Assessment (Recruiter)
router.post("/workflow/start", async (req, res) => {
  const { background, jobs, llmConfig, thread_id } = req.body;
  
  if (req.query.stream === "true") {
    console.log(`[Workflow] Starting Workflow Stream for thread: ${thread_id}`);
    withSSE(res, async (onChunk) => {
      const state = await WorkflowService.startAssessment({
        background,
        jobs,
        llmConfig,
        threadId: thread_id,
        onChunk
      });
      console.log(`[Workflow] Assessment Complete. Next nodes: ${state.next.join(", ")}`);
      return state.values;
    });
    return;
  }

  try {
    const state = await WorkflowService.startAssessment({
      background,
      jobs,
      llmConfig,
      threadId: thread_id
    });
    res.json(state.values);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Run Workflow Step: Resume Graph
router.post("/workflow/resume", async (req, res) => {
  const { thread_id, stateUpdates, llmConfig } = req.body;
  
  if (req.query.stream === "true") {
    console.log(`[Workflow] Resuming Workflow for thread: ${thread_id}`);
    withSSE(res, async (onChunk) => {
      const state = await WorkflowService.resumeWorkflow({
        threadId: thread_id,
        stateUpdates,
        llmConfig,
        onChunk
      });
      console.log(`[Workflow] Resume Complete. Next nodes: ${state.next.join(", ")}`);
      return state.values;
    });
    return;
  }

  try {
    const state = await WorkflowService.resumeWorkflow({
      threadId: thread_id,
      stateUpdates,
      llmConfig
    });
    res.json(state.values);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Real-time AI resume tailoring
router.post("/tailor/resume", async (req, res) => {
  const { originalResume, jobTitle } = req.body;
  if (!originalResume || !jobTitle) {
    return res.status(400).json({ error: "originalResume and jobTitle are required" });
  }

  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    
    const prompt = `You are an expert resume writer. The user wants to tailor their resume for a "${jobTitle}" role.
Original Resume:
Role: ${originalResume.role}
Company: ${originalResume.company}
Period: ${originalResume.period}
Bullets:
${originalResume.bullets.map((b: string) => "- " + b).join("\\n")}

Return a JSON object with:
{
  "role": "Tailored role title",
  "company": "Company name",
  "period": "Period",
  "bullets": ["bullet 1", "bullet 2", ...],
  "edits": [
    {
      "id": "e1",
      "heading": "Summary of edit",
      "text": "Detailed explanation of why this edit was made",
      "originalText": "original string replaced",
      "suggestedText": "new string replacing it",
      "atsLogic": "Why this improves ATS"
    }
  ]
}
Return ONLY valid JSON. Do not use markdown blocks.`;

    const response = await ai.models.generateContent({
      model: process.env.GEMINI_PRIMARY_MODEL || "gemini-3.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json"
      }
    });

    const text = response.text || "{}";
    res.json(JSON.parse(text));
  } catch (error: any) {
    console.error("Tailor Error:", error);
    res.status(500).json({ error: error.message });
  }
});

// Chatbot endpoint
router.post("/chat/coach", async (req, res) => {
  const { messages } = req.body;
  if (!messages) {
    return res.status(400).json({ error: "messages array is required" });
  }

  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    
    const prompt = "You are an expert account partner. Respond helpfully to the user's questions based on their chat history.\\n\\n" + 
      messages.map((m: any) => `${m.sender.toUpperCase()}: ${m.text}`).join("\\n");

    const response = await ai.models.generateContent({
      model: process.env.GEMINI_PRIMARY_MODEL || "gemini-3.5-flash",
      contents: prompt,
    });

    res.json({ reply: response.text });
  } catch (error: any) {
    console.error("Chat Error:", error);
    res.status(500).json({ error: error.message });
  }
});

export default router;
