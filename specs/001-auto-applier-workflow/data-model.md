# Data Model

### `ProfileState` (LangGraph State)
- `name`: string
- `extractedSummary`: string
- `skills`: string[]
- `experience`: Array of Experience objects
- `readinessScore`: number (0-100)
- `messages`: BaseMessage[] (Conversation History)

### `JobMatch`
- `id`: string
- `title`: string
- `company`: string
- `url`: string
- `matchScore`: number (0-100)
- `matchReasoning`: string
- `status`: 'pending' | 'good_fit' | 'borderline' | 'rejected'

### `AgentFollowUp`
- `jobId`: string
- `questions`: string[]
- `userAnswers`: string[]
- `isResolved`: boolean
