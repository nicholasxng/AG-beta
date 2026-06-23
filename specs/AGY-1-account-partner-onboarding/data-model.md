# Phase 1: Data Model

## Entities

### 1. UserProfile (LangGraph State)
- `id` (string): Unique identifier.
- `experience` (string): Extracted professional history.
- `skills` (string[]): Extracted skills.
- `intangibles` (string): Behavioral characteristics.
- `motivations` (string): Driving factors.
- `nextRole` (string): Desired future position.
- `status` ("PENDING" | "VERIFYING" | "COMPLETE"): Tracks the user's progress through the onboarding flow.

### 2. StateGraph Annotation
- `messages` (BaseMessage[]): The chat history between the user and the Account Partner.
- `profile` (UserProfile): The iteratively updated profile canvas.
- `resumeText` (string): The raw extracted text from the initial file upload.
