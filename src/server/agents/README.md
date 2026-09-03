# Multi-Agent Orchestration (`src/server/agents`)

> The cognitive engine of AI-AG, housing our LangGraph state machines, domain experts, and memory checkpoints.

## Why This Exists

This directory contains the core intelligence of the application. Instead of massive, monolithic LLM prompts, we use a multi-agent system (MAS) to break down complex tasks (like job hunting and resume tailoring) into specialized, observable graphs.

## Core Architecture

Our agents are divided into three distinct patterns:

1. **Supervisor Graphs (`account-partner/`)**: Evaluator-optimizer loops that route user input, extract profile data, and govern long-term conversation state.
2. **Sequential Workflows (`workflow.ts`)**: Linear pipelines (e.g., `recruiter` -> `writer` -> `applier`) for executing a job application. Uses explicit Human-in-the-Loop (HITL) gates.
3. **Autonomous Background Workers (`job-finder/`)**: Cron-triggered, locked agents that scour the web for jobs while the user is offline.

## Infrastructure (`_agent-kit/`)

All background agents MUST build upon the `_agent-kit` infrastructure for:
- Distributed lease locking (preventing race conditions).
- Execution record writing (observability and yield tracking).
See [`_agent-kit/README.md`](./_agent-kit/README.md) for usage.

## State & Memory

- **Short-term Memory**: LangGraph `StateGraph` combined with `FirestoreSaver` (`firestoreSaver.ts`) persists thread state and handles `interruptBefore` pauses.
- **Long-term Memory**: Semantic memories are extracted and pushed to Mem0 SaaS for cross-session recall.
