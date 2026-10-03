# Multi-Agent Orchestration (`src/server/agents`)

> The cognitive engine of Atlas, housing our LangGraph state machines, domain experts, and memory checkpoints.

## Why This Exists

This directory contains the core intelligence of the application. Instead of massive, monolithic LLM prompts, we use a multi-agent system (MAS) to break down complex tasks (like job hunting and resume tailoring) into specialized, observable graphs.

## Core Architecture

Our agents are divided into four distinct patterns:

1. **Supervisor Graphs (`account-partner/`)**: Evaluator-optimizer loops that route user input, extract profile data, and govern long-term conversation state.
2. **Sequential Workflows (`workflow.ts`)**: Linear pipelines (e.g., `recruiter` -> `writer` -> `applier`) for executing a job application. Uses explicit Human-in-the-Loop (HITL) gates.
3. **Autonomous Discovery & Underwriting (`job-finder/` - Artemis)**: Cron-triggered and on-demand discovery agent scouring ATS boards (Exa / Direct ATS). Features a **Recruiter-First Dual-System Underwriting Engine (ADR-009)**:
   - **System 1 (TypeSafe AI Jev Engine)**: High-speed ($<150\text{ ms}$) probabilistic role defensibility gate evaluating candidate background fit against core role criteria.
   - **System 2 (Google Gemini)**: Qualitative recruiter evaluation extracting market category, funding context, and synthesizing a 3-bullet executive `advisorTake`.
   - **50/50 Composite Blending**: Blends System 1 and System 2 into a defensible composite match score with automatic failover to Gemini on missing credentials or timeouts.
4. **Autonomous Market Intelligence (`market-pulse/` - Pheme)**: Autonomous back-office intelligence specialist monitoring target company signals, funding rounds, and macro hiring momentum, plus on-demand deep-dive research missions and in-chat article distillation.

## Infrastructure (`_agent-kit/`)

All background agents MUST build upon the `_agent-kit` infrastructure for:
- Distributed lease locking (preventing race conditions).
- Execution record writing (observability and yield tracking).
See [`_agent-kit/README.md`](./_agent-kit/README.md) for usage.

## State & Memory

- **Short-term Memory**: LangGraph `StateGraph` combined with `FirestoreSaver` (`firestoreSaver.ts`) persists thread state and handles `interruptBefore` pauses.
- **Long-term Memory**: Semantic memories are extracted and pushed to Mem0 SaaS for cross-session recall.
