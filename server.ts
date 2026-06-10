import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

// Lazy initialize Gemini client
let aiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  if (!aiClient) {
    const key = process.env.GEMINI_API_KEY;
    if (key && key !== "MY_GEMINI_API_KEY") {
      aiClient = new GoogleGenAI({
        apiKey: key,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          }
        }
      });
    }
  }
  return aiClient;
}

app.use(express.json());

// API: Health Check
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", geminiConfigured: !!getGeminiClient() });
});

// API: Chat with Career Coach (Gemini Powered)
app.post("/api/coach/chat", async (req, res) => {
  const { messages, currentProfile } = req.body;
  const userMessage = messages[messages.length - 1]?.text || "";

  const ai = getGeminiClient();

  // If Gemini is not configured, use local rule-based smart advisor fallback
  if (!ai) {
    let reply = "Hello! I am your AI Career Advisor. I see you've worked as a Senior Backend Engineer. Let me know how I can help!";
    let updates: any = {};

    const msgLower = userMessage.toLowerCase();
    if (msgLower.includes("kafka") || msgLower.includes("bottleneck")) {
      reply = "That Kafka migration at DataSys is a stellar bottleneck story! It clearly shows deep architecture-level strategy of reducing synchronization lag from 45s to 200ms. I've updated your dynamic Profile Canvas summary and verified timeline with an AI note highlighting this leadership in migration.";
      updates = {
        summary: "Senior Backend Engineer with 4+ years specializing in distributed systems, high-throughput event streaming (Kafka), API architecture, and database optimization. Transitioning to Staff-level architectural design roles.",
        newSkills: ["Kafka", "Event-Driven", "Go", "Python", "PostgreSQL"],
        aiNote: "AI Note: Leadership in high-performance Kafka migration identified in chat.",
        readinessIncrease: 10
      };
    } else if (msgLower.includes("dynamics") || msgLower.includes("team") || msgLower.includes("lead")) {
      reply = "Mentorship and pod leadership are key metrics for Staff and Lead Engineer roles. Highlighting your guidance of 3 junior developers or cross-functional team collaborations will signal standard maturity to parsers.";
      updates = {
        newSkills: ["Mentorship", "Agile Leadership"],
        aiNote: "AI Note: Pod leadership and engineering mentorship identified.",
        readinessIncrease: 5
      };
    } else if (msgLower.includes("webgl") || msgLower.includes("three")) {
      reply = "Excellent. Adding WebGL and Three.js capabilities positions you very well for the Vercel Senior Frontend role, as they heavily emphasize high-performance interactive UI and 3D scenes on the web.";
      updates = {
        newSkills: ["WebGL", "Three.js"],
        aiNote: "AI Note: Interactive 3D graphics experience updated.",
        readinessIncrease: 5
      };
    }

    return res.json({ reply, updates });
  }

  try {
    // Format conversation history for Gemini
    const systemPrompt = `You are a world-class senior executive Career Coach robot agent named "CareerAgent". Your style is professional, warm, insightful, and highly strategic.
Nicholas Ng (who goes by "Alex" or user in general) is a Senior Backend Engineer aiming to optimize their resume and profile to target Staff Engineer or Senior Frontend/Backend engineer roles (especially at prestigious companies like Vercel).

You are designed to extract key insights from the chat. If Nicholas talks about details of their experience (e.g. migrating microservices to Kafka, mentorship, resolving scale timeouts, WebGL and frontend optimization, system metrics), you must update their Profile Canvas.

You must reply with a JSON object that satisfies this exact schema:
{
  "reply": "The conversational reply toNicholas ng's message, explaining your advice or ask, in helpful Markdown prose.",
  "updates": {
    "summary": "Optionally generate an revised professional summary string if their message helped fill in details of their expertise, else null",
    "newSkills": ["List any newly detected skills/technologies mentioned in their message, otherwise empty array"],
    "aiNote": "Optionally generate a brief one-line highlighted AI Note summarizing their achievement to place on their timeline, else null",
    "readinessIncrease": 0
  }
}
Keep readinessIncrease between 1 and 10 if they discussed significant achievements, else 0. Update readiness to maximize their profile completeness.`;

    // Construct simple Gemini call
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: [
        { text: systemPrompt },
        { text: `Current User Profile State: ${JSON.stringify(currentProfile)}` },
        { text: `Chat conversation history: ${JSON.stringify(messages.map((m: any) => `${m.sender}: ${m.text}`).slice(-6))}` },
        { text: `Latest user response to analyze and Reply to: "${userMessage}"` }
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          required: ["reply"],
          properties: {
            reply: { type: Type.STRING },
            updates: {
              type: Type.OBJECT,
              properties: {
                summary: { type: Type.STRING },
                newSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
                aiNote: { type: Type.STRING },
                readinessIncrease: { type: Type.INTEGER }
              }
            }
          }
        }
      }
    });

    const resultText = response.text || "{}";
    const parsed = JSON.parse(resultText);
    res.json(parsed);
  } catch (error: any) {
    console.error("Gemini conversation error:", error);
    res.status(500).json({ reply: "I've encountered an issue processing that response, but let's continue. Tell me more about your recent achievements." });
  }
});

// API: Tailor Resume to Job (Gemini Powered)
app.post("/api/tailor/resume", async (req, res) => {
  const { originalResume, jobTitle } = req.body;
  const ai = getGeminiClient();

  // Smart local defaults
  if (!ai) {
    const tailored = {
      role: "Senior Frontend Engineer",
      company: "TechCorp Industries",
      period: "2020 - Present",
      bullets: [
        "Engineered scalable Single Page Applications (SPAs) utilizing React and Redux architecture for high-volume enterprise clients.",
        "Optimized core web vitals through modular code splitting and lazy loading, reducing Largest Contentful Paint (LCP) by 40% and significantly boosting time-to-interactive metrics.",
        "Collaborated seamlessly with cross-functional backend engineering teams to design RESTful APIs, modern webhooks, and responsive event streams.",
        "Mentored a pod of 3 junior developers, establishing strict CI/CD best practices, automated linting pipelines, and conducting rigorous peer code reviews."
      ],
      edits: [
        {
          id: "c1",
          heading: "High Impact" as const,
          text: 'Replaced passive "Developed web apps" with industry-standard terminology "Engineered SPAs".',
          originalText: "Developed web applications using React.",
          suggestedText: "Engineered scalable Single Page Applications (SPAs)",
          atsLogic: "Target JD heavily indexes for 'Single Page Applications' and 'Architecture'."
        },
        {
          id: "c2",
          heading: "Metrics Added" as const,
          text: "Quantified performance improvements on web vitals.",
          originalText: "Improved system performance and load times.",
          suggestedText: "reducing Largest Contentful Paint (LCP) by 40%",
          atsLogic: "Parsers prioritize numerical values associated with action verbs (reduced by 40%)."
        },
        {
          id: "c3",
          heading: "Leadership" as const,
          text: "Elevated management language to reflect modern agile team structures.",
          originalText: "Managed a team of 3 junior developers.",
          suggestedText: "Mentored a pod of 3 junior developers",
          atsLogic: "Senior roles require explicit demonstration of mentorship and procedural oversight (CI/CD)."
        }
      ]
    };
    return res.json(tailored);
  }

  try {
    const prompt = `You are an expert resume writer and recruiter intelligence program.
Take the following original resume experience segment and tailor the bullet points to fit a target job title: "${jobTitle}".
Original Resume Data:
${JSON.stringify(originalResume)}

Task:
1. Tailor the bullet points to sound highly impactful, metric-driven, and demonstrate active leadership.
2. Maintain the overall structure.
3. Identify exactly three critical improvements and explain the ATS logic for why they are effective.

Return an object matching this JSON schema:
{
  "role": "The tailored job title",
  "company": "The same company name",
  "period": "The same period",
  "bullets": ["The tailored list of bullet points, fully rewritten"],
  "edits": [
    {
      "id": "A unique id e.g. c1, c2",
      "heading": "Must be one of: 'High Impact', 'Metrics Added', or 'Leadership'",
      "text": "Detailed description of what you replaced and why",
      "originalText": "Sub-string matching exactly the sentence or bullet in original resume bullet",
      "suggestedText": "Sub-string matching exactly the rewritten phrase in the new bullets",
      "atsLogic": "Clear and insightful recruiter ATS parsing logic explaining why this elevates their match score"
    }
  ]
}`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          required: ["bullets", "edits"],
          properties: {
            role: { type: Type.STRING },
            company: { type: Type.STRING },
            period: { type: Type.STRING },
            bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
            edits: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                required: ["id", "heading", "text", "originalText", "suggestedText", "atsLogic"],
                properties: {
                  id: { type: Type.STRING },
                  heading: { type: Type.STRING },
                  text: { type: Type.STRING },
                  originalText: { type: Type.STRING },
                  suggestedText: { type: Type.STRING },
                  atsLogic: { type: Type.STRING }
                }
              }
            }
          }
        }
      }
    });

    const resultText = response.text || "{}";
    const parsed = JSON.parse(resultText);
    res.json(parsed);
  } catch (error) {
    console.error("Resume tailoring error:", error);
    res.status(500).json({ error: "Tailoring failed" });
  }
});

// Serve frontend assets via Vite in Dev, or Express built files in Production
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer();
