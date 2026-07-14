## 2026-07-11 - Extract Firebase upload from OnboardingModal
**Learning:** `OnboardingModal.tsx` was deeply coupled with `firebase/storage` `uploadBytes` and `getDownloadURL` making it hard to test in isolation without large mocks. We've extracted it to `src/lib/storage.ts`.
**Action:** Extracting side-effects out of React components (especially massive Modals) into isolated `lib` files improves testability and readability. Use this pattern to decompose UI layer from network/storage side-effects.
