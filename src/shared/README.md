# Shared Contracts (`src/shared`)

> Universal types, schemas, and utilities shared strictly across the client and server.

## Why This Exists

To maintain a single source of truth for our data models and prevent drifting API contracts. This directory ensures that a `SearchBrief` on the React frontend has the exact same structural guarantees as a `SearchBrief` in the Node.js backend.

## 🚨 The Golden Rule of Shared

**This directory MUST remain environment-agnostic.** 

- **NO** server-only imports (e.g., `fs`, `express`, `firebase-admin`).
- **NO** client-only imports (e.g., `react`, `framer-motion`, `window` object).

If you violate this rule, you will break the build for either the client or the server when they attempt to bundle these shared files.

## What Belongs Here

1. **Domain Interfaces (`types.ts`)**: E.g., `JobListing`, `ResumeData`, `UserContext`.
2. **Validation Schemas (`schemas.ts` or `zod`)**: Zod schemas used to validate API payloads and LLM structured outputs.
3. **Pure Functions (`lib/`)**: Environment-agnostic utilities (e.g., text sanitizers, date formatters) that don't depend on DOM or Node APIs.

## Import Convention

Always use the path alias `@/shared/` or relative extensionless paths when importing from this directory.
