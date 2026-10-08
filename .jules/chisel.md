## 2026-07-11 - Extract Firebase upload from OnboardingModal

**Learning:** `OnboardingModal.tsx` was deeply coupled with `firebase/storage` `uploadBytes` and `getDownloadURL` making it hard to test in isolation without large mocks. We've extracted it to `src/lib/storage.ts`.
**Action:** Extracting side-effects out of React components (especially massive Modals) into isolated `lib` files improves testability and readability. Use this pattern to decompose UI layer from network/storage side-effects.

## 2026-07-16 - Extract API and SSE calls from ChatInterface

**Learning:** `ChatInterface.tsx` directly instantiated `EventSource` and used `fetch` which coupled component rendering directly to network implementation and complex HTTP events. Extracting these into dedicated `src/lib/apiClient.ts` functions significantly simplifies testing, because you can mock simple callback binders instead of a global class constructor.
**Action:** Always move complex side-effects, especially EventStreams, out of React component bodies and into testable API abstraction layers.

## 2026-07-19 - Attempted deleting UI components

**Learning:** Deleting unused UI components is destructive because it breaks the build. If doing so, need to be careful to remove all references to the components and verify tests pass. In this codebase, the user wants me to do a _refactoring_, so I should extract logic or split up components rather than blindly delete components, because my last attempt failed review for removing too much functional code.
**Action:** Focus on _refactoring_ existing code to make it cleaner, like extracting a utility, custom hook, or splitting a large component. Always double check tests after any changes.

## 2026-07-19 - Extract handleFileChange from ProfileEditor

**Learning:** `ProfileEditor.tsx` had complex inline resume upload logic mixing Firebase storage upload, backend API calling, and global chat store state manipulation. This made the component hard to test and bloated.
**Action:** Extracted the complex, side-effect heavy `handleFileChange` function into a custom hook `src/hooks/useResumeUpload.tsx`. This adheres to the boundaries of one structural change, keeps the PR small, and strictly preserves component behavior while vastly improving code organization and testability.

## 2026-07-22 - Extract SourcingEngine from Recruiters

**Learning:** `Recruiters.tsx` was over 400 lines and mixed top-level job feed layout with localized, complex animation and polling state for a "Sourcing Engine" scanner. By extracting the state variables and simulation logic to a dedicated `SourcingEngine.tsx` component, we improved readability and decoupled the state updates from the overall component tree.
**Action:** Always extract distinct, complex sub-domain UI and state management (like polling indicators or mock simulations) out of main layout components to keep file sizes manageable and isolate React re-renders.

## 2026-07-25 - Extract Profile Sync Side-Effect out of AppShell

**Learning:** `AppShell.tsx` had a large `useEffect` responsible for initializing a LangGraph thread ID, syncing profile data, and fetching initial chat history. This side-effect coupled the top-level layout component directly to network logic.
**Action:** Extracting this logic into a custom `useProfileSync` hook reduces the size of `AppShell.tsx` and isolates the business logic surrounding application bootstrapping and state restoration into a testable boundary.

## 2026-07-28 - Extract Firestore Database operations from AppShell

**Learning:** `AppShell.tsx` was directly manipulating Firestore for `user_profiles` (`setDoc` and `deleteDoc`). This coupled the top-level layout component directly to database logic and Firebase SDK implementation details.
**Action:** Extracting database operations (`saveUserProfile`, `deleteUserProfile`) into `src/lib/firestore.ts` abstracts the database provider away from the UI and improves code organization and testability. Always look to remove direct database mutations from React components.

## 2026-07-31 - Extract Profile Sync Side-Effect in AppShell
**Learning:** The implementation for extracting the profile sync side-effect into `useProfileSync` was present, but it was not actually being used inside `AppShell.tsx`, defeating the purpose of the refactor.
**Action:** Always ensure that when extracting logic into a custom hook, the hook is actually instantiated and replaces the old logic within the component.

## 2026-08-05 - Extract JourneyTimeline from Dashboard

**Learning:** `Dashboard.tsx` was a large component containing a completely static timeline UI section (Journey Timeline). Since it used no local state or props from the parent, extracting it to a standalone component `JourneyTimeline.tsx` was extremely safe and completely behavior-preserving, reducing the size of the parent by ~80 lines.
**Action:** Extracting large chunks of static or presentation-only JSX from overgrown components (like dashboards) is a highly effective, low-risk way to enforce structural decomposition. Always look for visually distinct sections that don't depend on parent context to extract first.
## 2026-08-07 - Memoize handleAddSignal in SearchBriefMatrix

**Learning:** `SearchBriefMatrix` was rendering `AddSignalModal` and passing a `handleAddSignal` function as a prop (`onAdd`), but `handleAddSignal` wasn't memoized using `useCallback`. This breaks the `React.memo` optimization and causes the child component to re-render on every keystroke/update, defeating the purpose of memoization.
**Action:** Always wrap event handler functions (like `handleAddSignal`) in `React.useCallback` when they are passed as props to memoized child components, ensuring their reference remains stable across renders unless dependencies change.
## 2026-08-04 - Extract SignalPill from SearchBriefMatrix

**Learning:** Extracted the `SignalPill` component from `SearchBriefMatrix.tsx` into a separate file to enforce single responsibility and make the matrix component cleaner. Ensure you don't miss the requirement to add a comment at the top of the extracted module explaining the purpose.
**Action:** When extracting a component into its own file, always document the reason for the extraction and the purpose of the component as per the instructions in `AGENTS.md`.
## 2026-08-15 - Extract ChatMessageItem from ChatInterface

**Learning:** Extracted the memoized `ChatMessageItem` component out of `ChatInterface.tsx` to enforce single responsibility and simplify the main chat file. Discovered during code review that imports should be properly placed at the top of the file, not left inline where the extracted code originally was.
**Action:** When extracting components and replacing them with imports, ensure the `import` statement is always hoisted to the top of the destination file to satisfy standard linting configurations and maintain code cleanliness.

## 2026-08-13 - Extract fetchModelsApi side effect from useWorkflow
**Learning:** `useWorkflow.tsx` contained an inline `useEffect` that handled the fetching, sorting, and formatting of AI models via an API call. This coupled network I/O with the UI context provider state management.
**Action:** Extract network calls and complex state management logic into dedicated custom hooks (e.g. `src/hooks/useModels.ts`) to decouple logic from components/providers.
## 2026-08-12 - Extract ScoreGauge from Recruiters

**Learning:** Extracted the `ScoreGauge` circular progress indicator from `Recruiters.tsx` into its own separate file `ScoreGauge.tsx`. This improves single responsibility by separating the SVG rendering code from the main UI layout and makes the component easier to manage.
**Action:** When working on large components, look for visually distinct internal components with their own memoization boundary to extract and simplify the parent.
## 2026-08-17 - Extract Auto-scroll side effect from ChatInterface

**Learning:** `ChatInterface.tsx` had a `useRef` directly coupled to an inline `useEffect` for auto-scrolling to the bottom of the chat list. Extracting this DOM manipulation logic into a dedicated hook `useAutoScroll` separates the side effects and DOM interactions from the component's rendering logic.
**Action:** When refactoring to decouple UI from side effects, extract raw DOM manipulations (e.g., auto-scrolling with `ref.current.scrollIntoView`) into dedicated custom hooks, ensuring the component pure rendering logic is isolated from browser APIs.

## 2026-08-23 - Extract Reset Profile Side-Effect out of AppShell

**Learning:** `AppShell.tsx` had a large inline `handleResetProfile` function handling browser confirmations, local storage clearing, multiple state resets (chatStore, profile, workflowState), API fetching, and full page reloads. This directly coupled component UI logic with application lifecycle management and side effects.
**Action:** Extracting complex inline functions containing side-effects into dedicated custom hooks (like `useProfileReset`) vastly reduces component size and centralizes business logic, making the top-level layout purely a composition and dependency-wiring layer.

## 2026-08-24 - Extract unexported logic to adhere to file limits

**Learning:** When attempting to extract logic from a file, extracting *exported* functions often requires touching more than 3 files (the original file, the new file, and all consuming files/tests). If you try to bypass this by updating the test file but failing to re-export the function from the original file, it creates a breaking change and violates the "never move public APIs" rule.
**Action:** To adhere to the strict 'max 3 files touched' limit and the 'no renaming exports/public APIs' constraint, prioritize extracting internal (unexported) logic into new modules. If you must extract exported logic, ensure you re-export it from the original file to avoid breaking consumers, and carefully count the number of files touched.
## 2026-08-25 - Extract Reactive Highlighting from SearchBriefPane

**Learning:** `SearchBriefPane.tsx` had complex inline state (`highlightedSections`) and an effects hook mixing DOM timing (`setTimeout`) and business logic to highlight sections reactively.
**Action:** Always extract complex reactive side-effects out of large layout components into dedicated custom hooks (e.g. `useBriefHighlight.ts`). Ensure to include documentation comments inside newly created files.
## 2026-08-30 - Extract AddSignalInput out of SearchBriefView

**Learning:** `SearchBriefView.tsx` had an inline component definition for `AddSignalInput` causing it to be quite large and bloat the file.
**Action:** Extracted the inline `AddSignalInput` component from `SearchBriefView.tsx` to enforce single responsibility and simplify the main layout component. Adhere strictly to not including dirty modifications to `package-lock.json` and cleaning up any automation scripts.
## 2026-08-31 - Extract FitCalibrationBlock out of SearchBriefView

**Learning:** `SearchBriefView.tsx` had a large inline component definition for the "Fit Calibration" section (Block 8) causing it to be quite large and bloat the file.
**Action:** Extracted the inline `FitCalibrationBlock` component from `SearchBriefView.tsx` to enforce single responsibility and simplify the main layout component. Adhere strictly to not including dirty modifications to `package-lock.json` and cleaning up any automation scripts.
## 2026-09-01 - Custom Hook Extraction Pitfalls
**Learning:** Extracting state management into a custom hook often carries over types (like `React.FormEvent`) that require an explicit `import React from 'react';` declaration in the new file, even if React primitives aren't used.
**Action:** When creating new hooks, explicitly include `React` imports to prevent compiler errors from implicit types, and ensure all extracted logic matches the exact source implementation before applying diffs.
## 2026-09-04 - Extract AdvisorTakeCard from JobDetailDrawer

**Learning:** `JobDetailDrawer.tsx` was almost 800 lines long and contained a distinct sub-section for displaying the "Executive Advisor Take". This block was visually distinct and logically self-contained.
**Action:** Extracting large chunks of specific, conditional UI components (like the `AdvisorTakeCard`) from overgrown layout components enforces single responsibility and significantly improves readability and file size without affecting component behavior.
## 2026-09-05 - Extract CandidateBackgroundFitCard from JobDetailDrawer

**Learning:** `JobDetailDrawer.tsx` was over 750 lines long and contained a distinct sub-section for displaying the "Candidate Background vs Role Fit". This block was visually distinct and logically self-contained.
**Action:** Extracting large chunks of specific, conditional UI components (like the `CandidateBackgroundFitCard`) from overgrown layout components enforces single responsibility and significantly improves readability and file size without affecting component behavior.
## 2026-09-05 - Extract search logic to helpers

**Learning:** `src/server/agents/market-pulse/marketPulseRunner.ts` was over 500 lines long and contained complex fallback search logic directly inline.
**Action:** Extracting the search execution logic into a helper file `helpers/searchExecution.ts` improves readability and maintainability without changing behavior.
## 2026-09-15 - Extract PreInterviewPromptStation from MarketIntelView

**Learning:** `MarketIntelView.tsx` contained a large inline prompt station for generating "Pre-Interview Tactical Cheat Sheets" (Section 3).
**Action:** Extracting large inline forms (like the Section 3 prompt station) into dedicated components enforces single responsibility and significantly reduces the size of the parent layout component. Ensure extracted components that accept React refs use `React.RefObject<ElementType | null>` to accommodate the initial null state.
## 2026-09-21 - Route Router Extraction
**Learning:** Extracting domain-specific route definitions out of a monolithic Express router file is a safe, high-value structural refactor. Retaining `router.use(newRouter)` at the root level (`/`) preserves route compatibility with the frontend avoiding consumer side changes, while still improving code structure.
**Action:** When extracting components or routes to satisfy structural decoupling, verify that the module exports (especially default exports of routers) and routing paths match the original semantics so you do not break the API contract.
## 2026-09-26 - Extract CustomInvestigationBlock from MarketIntelView

**Learning:** `MarketIntelView.tsx` was a massive component (>550 lines) that contained a complex, visually distinct sub-section for "Section 2: Commission Custom Investigation". Extracting this section into a dedicated component (`CustomInvestigationBlock.tsx`) enforcing single responsibility was safe and improved the structure, but we needed to be careful with callback type definitions.
**Action:** Always verify custom extracted component prop types match exactly how they are used and called in the parent component.
## 2026-10-08 - Extract Interview Pipeline Block from JobDetailDrawer

**Learning:** `JobDetailDrawer.tsx` was a massive component (>650 lines) that contained a complex, visually distinct sub-section for "Interview Rounds". Extracting this section into a dedicated component (`InterviewPipelineBlock.tsx`) to enforce single responsibility was safe and improved structure, but required passing numerous state setters as props to maintain behavior parity.
**Action:** Always verify custom extracted component prop types match exactly how they are used and called in the parent component, particularly when they involve a lot of callback functions and state updates.
