# 🕸️ AI-AG System Architecture

This document maps out the core topologies and ecosystem layers of the AI-AG multi-agent system.

## 1. Core Component Ecosystem

Modeled after the [LangChain Component Architecture](https://docs.langchain.com/oss/javascript/langchain/component-architecture), our stack is organized into five functional layers:

```text
 ┌─────────────────────────────────────────────────────────────────────────────┐
 │                                                                             │
 │                           5. ORCHESTRATION                                  │
 │                 (Coordinate via Agents & Memory Systems)                    │
 │                                                                             │
 │  ┌───────────────────────┐ ┌───────────────────────┐ ┌───────────────────┐  │
 │  │   Supervisor Graph    │ │ Job Application Graph │ │    HITL Gates     │  │
 │  │ (Evaluator-Optimizer) │ │  (Sequential Chain)   │ │ (interruptBefore) │  │
 │  └───────────────────────┘ └───────────────────────┘ └───────────────────┘  │
 │                                                                             │
 └──────────────────────────────────────┬──────────────────────────────────────┘
                                        │
 ┌──────────────────────────────────────▼──────────────────────────────────────┐
 │                                                                             │
 │                             4. GENERATION                                   │
 │              (AI Models to create responses and use tools)                  │
 │                                                                             │
 │  ┌───────────────────────┐ ┌───────────────────────┐ ┌───────────────────┐  │
 │  │  Primary Model Pool   │ │ Fallback Model Pool   │ │ Structured Output │  │
 │  │ (Gemini 1.5 Pro /     │ │ (Gemini 1.5 Flash /   │ │ (Zod Schemas +    │  │
 │  │  GPT-4o)              │ │  Claude Haiku)        │ │  Type.OBJECT)     │  │
 │  └───────────────────────┘ └───────────────────────┘ └───────────────────┘  │
 │                                                                             │
 └──────────────────────────────────────┬──────────────────────────────────────┘
                                        │
 ┌──────────────────────────────────────▼──────────────────────────────────────┐
 │                                                                             │
 │                              3. RETRIEVAL                                   │
 │                 (Find relevant info based on user queries)                  │
 │                                                                             │
 │  ┌───────────────────────┐ ┌───────────────────────┐ ┌───────────────────┐  │
 │  │  Context Hydration    │ │ Search Brief Matrix   │ │ Account Partner   │  │
 │  │ (Mem0 -> UserContext) │ │ (Job Matching Eval)   │ │ Graph Extraction  │  │
 │  └───────────────────────┘ └───────────────────────┘ └───────────────────┘  │
 │                                                                             │
 └──────────────────────────────────────┬──────────────────────────────────────┘
                                        │
 ┌──────────────────────────────────────▼──────────────────────────────────────┐
 │                                                                             │
 │                        2. EMBEDDING & STORAGE                               │
 │                 (Store and search vector representations)                   │
 │                                                                             │
 │  ┌───────────────────────┐ ┌───────────────────────┐ ┌───────────────────┐  │
 │  │   Mem0 SaaS Storage   │ │ Firestore (Thread)    │ │ Firebase Storage  │  │
 │  │ (Semantic LT Memory)  │ │ (Checkpointer Saver)  │ │ (Master Resumes)  │  │
 │  └───────────────────────┘ └───────────────────────┘ └───────────────────┘  │
 │                                                                             │
 └──────────────────────────────────────┬──────────────────────────────────────┘
                                        │
 ┌──────────────────────────────────────▼──────────────────────────────────────┐
 │                                                                             │
 │                          1. INPUT PROCESSING                                │
 │                (Transform raw data into structured state)                   │
 │                                                                             │
 │  ┌───────────────────────┐ ┌───────────────────────┐ ┌───────────────────┐  │
 │  │  Resume Ingestion     │ │ SSE Streaming Inputs  │ │ State Graph Store │  │
 │  │ (PDF/Text parsing)    │ │ (Human Feedback)      │ │ (Annotation.Root) │  │
 │  └───────────────────────┘ └───────────────────────┘ └───────────────────┘  │
 │                                                                             │
 └─────────────────────────────────────────────────────────────────────────────┘
```

## 2. Multi-Agent Graph Topologies

Our LangGraph implementations follow two distinct patterns with explicit Human-in-the-Loop (HITL) blocking approval gates.

### Job Application Graph (`workflow.ts`)
**Pattern**: Sequential Chain

```text
               ┌───────────────┐
  [START] ────►│  recruiter    │ (Analyzes jobs against background)
               └──────┬────────┘
                      │
            [HITL: interruptBefore] 
                      ▼
               ┌───────────────┐
               │   writer      │ (Drafts tailored resume)
               └──────┬────────┘
                      │
            [HITL: interruptBefore] 
                      ▼
               ┌───────────────┐
               │   applier     │ (Preps application mapping)
               └──────┬────────┘
                      │
                   [END]
```

### Account Partner / Supervisor Graph (`AccountPartner.ts`)
**Pattern**: Evaluator-Optimizer Loop + State Machine

```text
                             [START]
                                │
                                ▼
                         (routeFromStart)
                         /              \
         [no profile / start]        [chat mode / complete]
                /                              \
               ▼                                ▼
       ┌───────────────┐                  ┌────────────┐
       │ ingestResume  │                  │ casualChat │ ◄───────┐
       └───────┬───────┘                  └──────┬─────┘         │
               │                                 │               │
               │                      [HITL: interruptBefore]    │
               │                                 │               │
               │                       (routeAfterCasualChat)    │
               │                       /                    \    │
               │                 [needs_review]       [casualChat]
               │                      /                      │   │
               │                     ▼                       ▼   │
               │             ┌─────────────┐             [continue loop]
               │             │ HumanReview │                     │
               │             └──────┬──────┘                     │
               │                    │                            │
               │           [HITL: interruptBefore]               │
               │                    │                            │
               │                    └────────────────────────────┘
               ▼ 
    ┌────────────────────┐ 
    │  generateQuestion  │ 
    └──────────┬─────────┘ 
               │
      [HITL: interruptBefore] 
               │
               ▼ 
     ╔══════════════════╗ 
 ┌───╢   semanticGate   ╟◄───────┐
 │   ╚═════════╦════════╝        │
 │             │                 │
 │      (routeEvaluation)        │
 │   /      |       |      \     │
 │  /       |       |       \    │
 │ ▼        ▼       ▼        ▼   │
 │[genQ] [record] [clarify] [end]│
 │ │        │       │            │
 │ │        │   ┌───┴─────┐      │
 │ │        │   │ clarify ├──────┘
 │ │        │   └─────────┘
 │ │        ▼
 │ │  ┌───────────┐
 │ │  │ recordAnd │
 │ │  │  Advance  │
 │ │  └─────┬─────┘
 │ │        │
 │ │  (routeAfterRecord)
 │ │   /          \
 │ │ [genQ]   [finalizeProfile]
 │ │   │            │
 │ └───┘            ▼
 │          ┌───────────────┐
 │          │finalizeProfile│
 │          └───────┬───────┘
 │                  │
 │                  ▼
 │           [casualChat] (enters chat loop)
 │
 └──────────────► [END]
```
