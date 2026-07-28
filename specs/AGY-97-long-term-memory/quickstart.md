# Phase 1: Quickstart & Validation Guide

This guide describes how to validate the Long-Term Memory Graph functionality end-to-end.

## Prerequisites
- Local Firebase emulators running (`npm run emulators` or `firebase emulators:start`)
- Local Express backend running (`npm run dev`)
- Authenticated user session in the frontend

## Validation Scenario 1: Async Fact Extraction

1. Open the Chat Interface.
2. Send the message: *"I am currently living in New York, but I only want fully remote roles because I refuse to go into an office."*
3. **Verify Execution**: Watch the backend console. You should see a log indicating the "Lightweight Intent Router" detected new facts, followed by the "Memory Extraction Job" running successfully.
4. **Verify Firestore**: Open the Firebase Emulator UI (`http://127.0.0.1:4000/firestore`). Navigate to `user_profiles/{your-uid}/memory`. 
   - Ensure a document exists.
   - Look under the `concepts` array for an entry labeled "Remote Work" with `value` reflecting your message and `sentiment: negative` (dealbreaker).

## Validation Scenario 2: Memory Context Injection

1. Hard refresh the page (`CMD+R`) to ensure a fresh session.
2. Send the message: *"What kind of companies should I target based on what we've discussed?"*
3. **Verify LLM Output**: Atlas MUST reply with advice that explicitly mentions fully remote roles. It should not ask you where you live or what your office preference is, as it should have hydrated this from the Memory Graph.
4. **Verify Logs**: Check the backend console to ensure the system prompt was hydrated with the Memory Graph data before calling the LLM.

## Validation Scenario 3: Fact Deduplication (Overwrite)

1. In the same chat, send: *"Actually, I've changed my mind. I'm okay with hybrid roles now if the office is cool."*
2. **Verify Firestore**: Wait ~10 seconds for the async job. Check the Firebase Emulator UI again.
   - Ensure a duplicate "Remote Work" or "Hybrid" entry was **not** created.
   - The existing entry for the location preference should be overwritten/merged to reflect "Hybrid" as the current truth.
