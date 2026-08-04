# Phase 1: Data Model

## Entities

### 1. UserProfile (LangGraph State)

- `id` (string): Unique identifier.
- `experience` (Array<{role: string, company: string, startDate: string, endDate: string, summary: string}>): Extracted professional history.
- `skills` (string[]): Extracted skills.
- `intangibles` (string): Behavioral characteristics.
- `motivations` (string): Driving factors.
- `searchBrief` (Object): The categorized fit matrix.
  - Categories: `location`, `compensation`, `companyCulture`, `role`
  - Within each category, fit levels: `excellentFit`, `goodFit`, `borderline`, `notAFit` (Array of string signals)
- `resumeStorageUrl` (string): Firebase Storage URL referencing the securely stored raw `.pdf` or `.docx` resume file.
- `status` ("PENDING" | "VERIFYING" | "COMPLETE"): Tracks the user's progress through the onboarding flow.

_Note: The `UserProfile` schema MUST be formally defined using `zod` in the application code to ensure strict JSON extraction and validation from the LLM._

### 2. StateGraph Annotation

- `messages` (BaseMessage[]): The chat history between the user and the Account Partner.
- `profile` (UserProfile): The iteratively updated profile canvas.
- `resumeText` (string): The raw extracted text from the initial file upload.
