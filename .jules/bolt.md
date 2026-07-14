## 2024-05-24 - React Memoization for Streaming Chats
**Learning:** Chat applications that stream LLM responses chunk-by-chunk often trigger O(n) re-renders of the entire message history on every single chunk if the message list is not memoized.
**Action:** Memoize individual chat message components to ensure only the currently streaming message re-renders during SSE streams.

## 2024-05-24 - React Memoization for Complex Forms
**Learning:** Forms with many dynamically rendered inputs (like the SearchBriefMatrix) can suffer from input lag if every keystroke or selection re-renders the entire matrix.
**Action:** Memoize the individual repeated elements (like SignalPills) within complex matrices to isolate re-renders.
