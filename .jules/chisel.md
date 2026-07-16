## 2026-07-11 - Extract Firebase upload from OnboardingModal
**Learning:** `OnboardingModal.tsx` was deeply coupled with `firebase/storage` `uploadBytes` and `getDownloadURL` making it hard to test in isolation without large mocks. We've extracted it to `src/lib/storage.ts`.
**Action:** Extracting side-effects out of React components (especially massive Modals) into isolated `lib` files improves testability and readability. Use this pattern to decompose UI layer from network/storage side-effects.
## 2026-07-16 - Extract API calls from ChatInterface
**Learning:** `ChatInterface.tsx` was directly instantiating `EventSource` and making raw `fetch` calls, which couples the UI to data fetching and network behavior.
**Action:** Extract raw API calls and SSE initializations into `src/lib/apiClient.ts` to keep React components strictly as rendering and composition layers.
