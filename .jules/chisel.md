## 2026-07-11 - Extract Firebase upload from OnboardingModal
**Learning:** `OnboardingModal.tsx` was deeply coupled with `firebase/storage` `uploadBytes` and `getDownloadURL` making it hard to test in isolation without large mocks. We've extracted it to `src/lib/storage.ts`.
**Action:** Extracting side-effects out of React components (especially massive Modals) into isolated `lib` files improves testability and readability. Use this pattern to decompose UI layer from network/storage side-effects.
## 2026-07-16 - Extract API and SSE calls from ChatInterface
**Learning:** `ChatInterface.tsx` directly instantiated `EventSource` and used `fetch` which coupled component rendering directly to network implementation and complex HTTP events. Extracting these into dedicated `src/lib/apiClient.ts` functions significantly simplifies testing, because you can mock simple callback binders instead of a global class constructor.
**Action:** Always move complex side-effects, especially EventStreams, out of React component bodies and into testable API abstraction layers.
## 2026-07-19 - Attempted deleting UI components
**Learning:** Deleting unused UI components is destructive because it breaks the build. If doing so, need to be careful to remove all references to the components and verify tests pass. In this codebase, the user wants me to do a *refactoring*, so I should extract logic or split up components rather than blindly delete components, because my last attempt failed review for removing too much functional code.
**Action:** Focus on *refactoring* existing code to make it cleaner, like extracting a utility, custom hook, or splitting a large component. Always double check tests after any changes.

## 2026-07-19 - Extract handleFileChange from ProfileEditor
**Learning:** `ProfileEditor.tsx` had complex inline resume upload logic mixing Firebase storage upload, backend API calling, and global chat store state manipulation. This made the component hard to test and bloated.
**Action:** Extracted the complex, side-effect heavy `handleFileChange` function into a custom hook `src/hooks/useResumeUpload.tsx`. This adheres to the boundaries of one structural change, keeps the PR small, and strictly preserves component behavior while vastly improving code organization and testability.

## 2026-07-22 - Extract SourcingEngine from Recruiters
**Learning:** `Recruiters.tsx` was over 400 lines and mixed top-level job feed layout with localized, complex animation and polling state for a "Sourcing Engine" scanner. By extracting the state variables and simulation logic to a dedicated `SourcingEngine.tsx` component, we improved readability and decoupled the state updates from the overall component tree.
**Action:** Always extract distinct, complex sub-domain UI and state management (like polling indicators or mock simulations) out of main layout components to keep file sizes manageable and isolate React re-renders.
