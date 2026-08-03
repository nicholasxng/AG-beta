# Multi-Agent Delegation Protocol

**Purpose**: Maximize code quality and architectural rigor while preventing subagent infinite loops and token bloat.

## Primary Driver vs. Specialists

The Primary Agent (Antigravity/User) owns the repository context, standard plumbing, and the core SpecKit loops. Do not blindly delegate standard tasks. Only invoke specialized subagents for high-risk or highly domain-specific tasks that benefit from fresh-context expertise.

## Mixture of Experts (MoE) in Specify & Plan Phases

During `/speckit-specify` and `/speckit-plan`, the Primary Agent MUST proactively evaluate the feature's domain and spawn 1–3 relevant Subject Matter Expert subagents in parallel before finalizing `spec.md` or `plan.md`.

Pass the draft document to these experts and ask them to aggressively critique it from their specific domain perspective to surface hidden assumptions and edge cases.

Use model alignment from the [Model Selection Rubric](./model-selection.md):
- Architectural reviewers → Claude Opus (Thinking)
- Adversarial security reviewers → Claude Sonnet (Thinking)
- UX researchers → Gemini 3.1 Pro (High)

## Bounded QA Division (Pre-PR Gate)

Before merging any major feature implementation, the Primary Agent MUST deploy a parallel QA Test Division. This is a **mandatory pre-PR gate**, not a post-implementation ceremony.

**QA Brief Requirements** (see [Testing Strategy](./testing-strategy.md) for full brief design):
- Must include stateful multi-turn scenarios
- Must probe read-path correctness, not just write-path
- Must include explicit boundary probes

**Strict Execution Constraints**: Subagents must NEVER communicate with each other. Give each a hyper-specific bounded constraint:
> _"Return a maximum of 3 prioritized findings and a final `CERTIFIED` or `REJECTED` verdict. Stop immediately after."_

**Synthesis**: The Primary Agent synthesizes findings into a markdown table, iterates on the code, and requests final user approval before merge.

## Subagent Guardrails

- Subagents must not run open-ended analysis — always bound the output format and force termination.
- Jules Coverage agent sweeps unit/component tests only. Jules must NOT unilaterally write mocks for core AI workflows without review.
- Subagent conversations are isolated — no cross-agent communication during QA or Planning phases.
