---
name: token-budgeting
description: Estimates, tracks, and optimizes LLM token consumption by converting character counts, file sizes, and conversational transcripts into token units. Use when budgeting context window usage, managing large file loads, or trimming historical transcripts.
---

# Token Budgeting & Estimation

This skill outlines formulas, rules of thumb, and context management protocols to calculate and optimize LLM token consumption.

## 1. Core Conversion Formulas

Since LLMs do not read characters directly but process text in chunks called "tokens," use the following multipliers to estimate token counts:

### Estimating by Character Count
For standard English text and typical source code (HTML, CSS, JS, TS, Python):
\[ \text{Tokens} \approx \frac{\text{Characters}}{4} \]
- **Standard Text**: 1 token $\approx$ 4 characters (approx. 0.75 words).
- **Dense Code / JSON**: 1 token $\approx$ 3.2 characters (due to formatting spaces, punctuation, brackets, and syntax symbols).

### Estimating by File Size
For plain-text files (UTF-8 encoded), 1 byte $\approx$ 1 character:
- **1 KB** $\approx$ 250 - 300 tokens
- **10 KB** $\approx$ 2,500 - 3,000 tokens
- **100 KB** $\approx$ 25,000 - 30,000 tokens
- **1 MB** $\approx$ 250,000 - 300,000 tokens

---

## 2. Conversational Transcript Audit

When auditing a long conversation's history (e.g., `transcript.jsonl` or `transcript_full.jsonl` files):

1. **Calculate the Raw Size**:
   Identify the byte size of your transcript file. E.g., `transcript_full.jsonl` is $742,000\text{ bytes} \approx 742,000\text{ characters}$.
2. **Apply the Code/JSON Multiplier**:
   Transcripts are structured JSON lines containing code snippets, diff blocks, and prompt structures. Use the dense multiplier ($3.5$ characters per token):
   \[ \text{Historical Tokens} \approx \frac{742,000}{3.5} \approx 212,000 \text{ tokens} \]
3. **Account for Active Context (Per Turn Overhead)**:
   In agentic pipelines, the current turn does not just load the history; it also appends active context (system prompts, rule sets, directory structures, and tools). Add an overhead of $15,000 - 25,000\text{ tokens}$ per turn.

---

## 3. Token Budget Optimization Protocol

When token counts exceed optimal limits or approach rate-limit ceilings, apply the following reduction strategies:

### A. Surgical Context Trimming
- **Truncate Transcripts**: Avoid loading full untruncated files. Use `transcript.jsonl` (which truncates large files/outputs) rather than `transcript_full.jsonl`.
- **Targeted File Views**: Never view whole files if you only need a specific section. Use `view_file` with explicit `StartLine` and `EndLine` parameters rather than loading the full file.
- **Decompose Component View Monoliths**: Decomposing large files into smaller modules (as done in AGY-59/60) reduces the context window overhead when you only need to read a single file.

### B. Output Compression
- **Avoid Verbosity**: Keep responses concise and focused. Do not re-summarize files or outputs that the user has access to.
- **Use Minified Schemas**: When passing structured data between agents, use stripped Zod schemas and compact JSON keys to reduce structural token overhead.
