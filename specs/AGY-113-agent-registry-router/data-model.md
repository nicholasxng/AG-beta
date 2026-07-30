# Phase 1: Data Model & State

## LangGraph State Schema (`AgentState`)

```typescript
export interface AgentState {
  // Short-term thread memory
  messages: BaseMessage[];
  
  // Long-term hydrated semantic memory
  user_context: string;
  
  // Supervisor routing target
  next_agent: string;
  
  // Current user ID for Mem0 / Firestore isolation
  user_id: string;
  
  // Loop Breaker: Tracks routing history
  routing_history: string[];
  
  // Structured Output Ledger: For inter-agent communication
  agent_outputs: Record<string, any>;
}
```

## Agent Registry Definition (`AgentConfig`)

```typescript
export interface AgentConfig {
  name: string;
  description: string;
  tools: any[];
  node: (state: AgentState) => Promise<Partial<AgentState>>;
}
```

## Mem0 Extraction Payload & Idempotency Tracking

```typescript
export interface ExtractionJob {
  userId: string;
  threadId: string;
  lastMessageId: string;
  messages: { role: string; content: string }[];
}

// Firestore Tracking Schema for Idempotency
// Location: users/{userId}/threads/{threadId}/extracted_messages/{messageId}
export interface ExtractedMessageTracking {
  extractedAt: number;
}
```

## HITL Resumption Payload

```typescript
export interface HitlResumePayload {
  threadId: string;
  action: 'approve' | 'reject' | 'modify';
  feedback?: string;
}
```
