# Developer Smoke Testing Scripts

This directory contains standalone, fully-typed TypeScript CLI utilities for manual developer debugging and live environment smoke testing.

## Available Utilities

| Command                   | Script File                  | Description                                                                                                          |
| :------------------------ | :--------------------------- | :------------------------------------------------------------------------------------------------------------------- |
| `npm run smoke:gemini`    | `scripts/smoke-gemini.ts`    | Verifies `GEMINI_API_KEY` validity and tests direct invocation with Gemini models.                                   |
| `npm run smoke:sse`       | `scripts/smoke-sse.ts`       | Connects to a running local Express server (`localhost:3000`), measures time-to-first-chunk, and streams SSE events. |
| `npm run smoke:workflow`  | `scripts/smoke-workflow.ts`  | Runs a CLI-side LangGraph workflow session, testing initial invocation, streaming, and state update interrupts.      |
| `npm run smoke:fallbacks` | `scripts/smoke-fallbacks.ts` | Verifies live LLM fallback model routing when streaming responses.                                                   |

## Usage

Ensure you have set up your `.env` file prior to running tests that require live API keys or backend connections.
