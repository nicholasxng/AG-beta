## 2026-07-11 - Extract Firebase upload from OnboardingModal
**Learning:** `OnboardingModal.tsx` was deeply coupled with `firebase/storage` `uploadBytes` and `getDownloadURL` making it hard to test in isolation without large mocks. We've extracted it to `src/lib/storage.ts`.
**Action:** Extracting side-effects out of React components (especially massive Modals) into isolated `lib` files improves testability and readability. Use this pattern to decompose UI layer from network/storage side-effects.
## 2026-07-16 - Extract API and SSE calls from ChatInterface
**Learning:** `ChatInterface.tsx` directly instantiated `EventSource` and used `fetch` which coupled component rendering directly to network implementation and complex HTTP events. Extracting these into dedicated `src/lib/apiClient.ts` functions significantly simplifies testing, because you can mock simple callback binders instead of a global class constructor.
**Action:** Always move complex side-effects, especially EventStreams, out of React component bodies and into testable API abstraction layers.
