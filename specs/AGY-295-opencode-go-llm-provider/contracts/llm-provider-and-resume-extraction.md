# Phase 1 Contracts: AGY-295 — LLM Provider & Resume Extraction Interfaces

**Branch**: `015-opencode-go-llm-provider` | **Date**: 2026-10-26 | **Spec**: [spec.md](./spec.md)

---

## 1. Environment Configuration Contract (`.env` & Cloud Run)

```ini
# Primary LLM Provider Selection ('opencode' | 'gemini')
LLM_PROVIDER="opencode"

# OpenCode Go Subscription Provider Configuration
OPENCODE_API_KEY="opencode_..."
OPENCODE_BASE_URL="https://opencode.ai/inference/go/openai/v1"
OPENCODE_PRIMARY_MODEL="<configured-primary-model>"
OPENCODE_FALLBACK_MODEL="<configured-fallback-model>"
OPENCODE_USER_AGENT="atlas-agent/1.2.0"

# Local PDF Extraction Threshold before Multimodal OCR Fallback
RESUME_OCR_MIN_CHARS="150"

# Google Gemini Configuration (Retained for Search Grounding, Scanned PDF OCR & Backup Failover)
GEMINI_API_KEY="AIza..."
GEMINI_PRIMARY_MODEL="gemini-3.8-flash"
GEMINI_FALLBACK_MODEL="gemini-3.7-flash"
GEMINI_GROUNDING_API_KEY="AIza..."
GEMINI_GROUNDING_MODEL="gemini-3.8-flash"
```

---

## 2. Outbound OpenCode Go Wire Contract

### Endpoint
`POST ${OPENCODE_BASE_URL}/chat/completions`

### Required Request Headers
```http
Authorization: Bearer <OPENCODE_API_KEY>
Content-Type: application/json
User-Agent: atlas-agent/1.2.0
x-opencode-session: ses_<threadId_or_runId>
```

### Routing Boundary Rules
| Workload | Target Provider | Model Source | Protocol |
|---|---|---|---|
| Onboarding & coaching chat (`AccountPartner.ts`) | OpenCode Go (fallback: Gemini) | `OPENCODE_PRIMARY_MODEL` → `OPENCODE_FALLBACK_MODEL` → `GEMINI_PRIMARY_MODEL` | OpenAI `/chat/completions` (streaming & tool-calling) |
| Structured extraction (`ingestResumeNode`, `semanticGateNode`, `synthesizeProfileUpdates`, `finalizeProfileNode`, `performSmartMerge`) | OpenCode Go (fallback: Gemini) | `OPENCODE_PRIMARY_MODEL` → `OPENCODE_FALLBACK_MODEL` → `GEMINI_PRIMARY_MODEL` | OpenAI `functionCalling` + content JSON fallback |
| Job scoring (`scoringEngine.ts`), Tailoring (`tailoringAgent.ts`, `/api/tailor/resume`), Simulator (`workflow.ts`), Market Pulse synthesis (`marketPulseRunner.ts`, `distillationService.ts`, `missionWorker.ts`) | OpenCode Go (fallback: Gemini) | `OPENCODE_PRIMARY_MODEL` → `OPENCODE_FALLBACK_MODEL` → `GEMINI_PRIMARY_MODEL` | `callLLM` / `callLLMWithResponse` |
| Live Google Search Grounding (`googleSearchClient.ts`, `googleSearchProvider.ts`) | Google Gemini | `GEMINI_GROUNDING_MODEL` | `@google/genai` (`tools: [{ googleSearch: {} }]`) |
| Scanned PDF Multimodal OCR Fallback (`extractResumeWithGemini` in `resume.ts`) | Google Gemini | `GEMINI_PRIMARY_MODEL` → `GEMINI_FALLBACK_MODEL` (`thinkingLevel: 'MINIMAL'`) | `@google/genai` (`inlineData: application/pdf`) |

---

## 3. Resume Upload HTTP API Contract (`POST /api/onboarding/upload` & `POST /api/onboarding/replace-resume`)

### Request Body
```json
{
  "resumeStorageUrl": "https://firebasestorage.googleapis.com/v0/b/.../o/resumes%2F...",
  "mimeType": "application/pdf",
  "intent": "Evaluate my fit for specific roles",
  "threadId": "user-uid-123"
}
```

### Supported `mimeType` Values
- `application/pdf` (Primary user-facing format)
- `text/plain` (Internal test fixture support)
- Any other MIME type (including `application/vnd.openxmlformats-officedocument.wordprocessingml.document`) returns **`400 Bad Request`**: `{"error": "Unsupported file type"}`.

### Response Outcomes
- **200 OK (Digital PDF or Scanned PDF via OCR)**:
  ```json
  {
    "thread_id": "user-uid-123",
    "profile": {
      "name": "Candidate Name",
      "experience": [...],
      "skills": [...],
      "status": "VERIFYING"
    }
  }
  ```
- **200 OK (Unreadable/Empty PDF Graceful Degradation — `FR-004` / US2 Scenario 3)**:
  ```json
  {
    "thread_id": null,
    "profile": { "status": "PENDING" },
    "extraction_warning": "Document appears to contain no readable text."
  }
  ```
