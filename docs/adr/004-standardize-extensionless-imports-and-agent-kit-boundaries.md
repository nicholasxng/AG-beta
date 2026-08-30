# ADR 004: Standardize Extensionless Imports and Agent Kit Dependency Boundaries

**Status:** Accepted  
**Date:** 2026-08-29  
**Deciders:** Software Architect, Core Engineering Team  

---

## Context and Problem Statement

Following the rapid sprint delivering the background job-discovery agent (AGY-132), Artemis job tracker (AGY-158), and multi-candidate sweeps (AGY-184), the repository developed two architectural inconsistencies:

1. **Three Divergent Module Import Conventions**:
   - Node ESM `.js` import suffixes in `src/server/agents/job-finder/` and `src/server/agents/_agent-kit/`.
   - Explicit `.ts` import suffixes in `server.ts`, `src/server/api/`, `src/server/lib/`, and barrel files.
   - Standard extensionless imports in `src/client/` and `src/server/agents/account-partner/`.
   This divergence confused developers and AI coding agents, caused test mock targeting discrepancies, and degraded consistency.

2. **Inverted Dependency in Agent Infrastructure**:
   - `src/server/agents/_agent-kit` was conceived as a reusable multi-agent framework providing distributed lease locks (`leaseLock.ts`), context hydration (`ContextSource`), and execution tracking (`executionRecordWriter.ts`).
   - However, `_agent-kit` imported its generic types (`LeaseLock`, `ExecutionRecord`, `ExecutionAttempt`) downstream from a specific domain agent (`job-finder/types.ts`), inverting the dependency hierarchy.

---

## Decision Drivers

- **Simplicity & Uniformity:** Standardize on a single, idiomatic TypeScript import convention across both client and server codebases.
- **Architectural Layer Purity:** Ensure generic infrastructure packages (`_agent-kit`) never depend on downstream domain implementations (`job-finder`).
- **Tooling Compatibility:** Maintain seamless interoperability across Vite, `tsx`, Vitest, and `esbuild` bundling.

---

## Decision Outcome

### 1. Invert Dependency Hierarchy for Agent Infrastructure
- Moved generic agent lifecycle types (`LeaseLock`, `ExecutionRecord`, `ExecutionAttempt`) into `src/server/agents/_agent-kit/types.ts`.
- `job-finder/types.ts` imports and re-exports these types marked with `@deprecated` JSDoc to guide callers to the canonical location.

### 2. Standardize on Extensionless Imports
- All internal relative imports across `src/server/` and `server.ts` MUST use extensionless specifiers (e.g. `import { foo } from './foo';`).
- Shared domain contracts MUST be imported using the path alias `@/shared/types` (or relative path without extension).
- No relative imports may contain explicit `.js` or `.ts` extensions.

---

## Consequences

### Positive
- **Automated Verification**: Enforced via CI grep check:
  ```bash
  rg "from ['\"].*\.(js|ts)['\"]" src/server/ server.ts
  ```
- **Zero Ambiguity**: AI agents and engineers have a single consistent pattern to follow.
- **Clean Reusability**: Future autonomous agents (`recruiter-outreach`, `resume-tailor`) can directly consume `_agent-kit` without referencing `job-finder`.

### Negative / Trade-offs
- One-time refactoring diff touching server files (mitigated by isolated branch and green test verification).
