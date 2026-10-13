## 2024-05-24 - React Memoization for Streaming Chats

**Learning:** Chat applications that stream LLM responses chunk-by-chunk often trigger O(n) re-renders of the entire message history on every single chunk if the message list is not memoized.
**Action:** Memoize individual chat message components to ensure only the currently streaming message re-renders during SSE streams.

## 2024-05-24 - React Memoization for Complex Forms

**Learning:** Forms with many dynamically rendered inputs (like the SearchBriefMatrix) can suffer from input lag if every keystroke or selection re-renders the entire matrix.
**Action:** Memoize the individual repeated elements (like SignalPills) within complex matrices to isolate re-renders.

## 2024-05-24 - React Memoization for Unnecessary Component Renders

**Learning:** Passing unmemoized, inline-defined callback functions to heavy components can cause those components to re-render needlessly when an unrelated piece of state in the parent changes (e.g., changing tabs).
**Action:** When a parent passes down functions (like `onUpdateProfile`, `onViewJobs`, or `onSaveProfile`) to a heavy component (like a chat interface or `ProfileView`), wrap the functions in `useCallback` and the heavy component in `React.memo` to skip re-rendering the component on unrelated parent state changes.

## 2026-07-25 - React Memoization for Virtualized Lists

**Learning:** List items that are dynamically rendered in unbounded scrolling or kanban views (e.g. Inbox lists or Kanban columns) can trigger severe rendering overhead when parent container state changes, even if the list item props remain identical.
**Action:** Always wrap list item components (like `JobListItem` or `KanbanCard`) in `React.memo()` to ensure they skip rendering during unrelated parent updates.
## 2026-07-30 - Prevent O(n) re-renders in chat lists
**Learning:** Passing a global, frequently toggling state like `isStreaming` to every memoized item in a long chat history list causes O(n) re-renders because the prop reference changes for all items, invalidating `React.memo()`.
**Action:** Derive a targeted boolean prop (like `showLoading={isStreaming && isLast}`) at the parent level before mapping so only the specific item that needs the state (the last one) receives a prop change. Update the `React.memo` equality function to check this derived prop.
## 2026-08-07 - Lockfile Pollution During Performance Optimization\n**Learning:** Running `npm install` or `pnpm install` to resolve missing dependencies for static analysis tools (like `vitest` or `tsc`) automatically generates or modifies lockfiles (`pnpm-lock.yaml`). If committed, these massive files violate the < 50 lines performance optimization constraint and drastically pollute the PR.\n**Action:** Always ensure lockfiles generated or modified strictly for satisfying local linting/testing requirements are completely removed from the Git index (using `git rm -f pnpm-lock.yaml` or `git restore package-lock.json`) before submitting a PR, keeping the commit strictly limited to the intended source code changes.
## 2026-08-21 - React Memoization for Complex Forms with callbacks
**Learning:** When memoizing individual components in a list mapped from a large parent state, passing an inline arrow function (like `onRemove={() => handleRemove(idx)}`) defeats `React.memo` by creating a new function reference every time the parent re-renders. Conversely, skipping the `onRemove` prop in the custom equality function creates a stale closure bug where the function operates on outdated state.
**Action:** Extract the repeated elements (e.g. `SignalPill`) into a `React.memo` component that accepts stable callback functions and identifying parameters (e.g. `index`). In the parent, wrap the handler in `useCallback`, and if it depends on frequently changing state, use a `useRef` (e.g. `latestState.current`) to store the state inside the callback to avoid stale closures while keeping the callback reference stable.
## 2026-08-29 - Extract repeated inline inputs in SearchBriefView

**Learning:** Forms containing repeatedly instantiated inline inputs, each holding their own local state or depending on a parent state updated by keystrokes, can significantly bottleneck rendering performance (O(n) renders on every keystroke) in massive list-based or deeply nested components.
**Action:** Extract repeated inline text inputs into their own small, `React.memo()`-wrapped components (`AddSignalInput`). Push local `value` state down into these child components, passing up only stable `onSave`/`onCancel` functions (via `useCallback`).

## 2026-08-27 - Dashboard React.memo
**Learning:** `Dashboard.tsx` is a top-level feature view rendered inside `AppShell` with expensive inner components. When the global UI or navigation state inside `AppShell` changes, `Dashboard` re-renders completely, even when its `matches` or `profile` props haven't changed.
**Action:** Always wrap large composed root components (like `Dashboard`) in `React.memo` to act as a barrier against rendering cascades from high-level orchestrators.
## 2026-09-02 - React Memoization for AppShell Top-Level Views
**Learning:** Top-level view components (like `JobsView`, `DocumentsView`, `InboxView`, `PartnerView`) inside an orchestrator like `AppShell` will re-render unnecessarily when `AppShell` state changes, even if their props remain unchanged.
**Action:** Always wrap top-level view components in `React.memo` to isolate them from parent rendering cascades and improve performance.
## 2026-09-05 - Breaking React.memo with inline callbacks
**Learning:** Wrapping a component in `React.memo` is entirely defeated if parent components pass inline arrow functions (e.g., `onArchive={(j) => setArchive(j)}`) as props. This forces the child to re-render on every parent state change anyway.
**Action:** Always wrap event handlers in `useCallback` when passing them down to `React.memo` child components, especially in heavy list/grid views like Kanban boards.
## 2026-09-09 - React Memoization Anti-pattern with inline helper functions
**Learning:** Pure helper functions (e.g., formatters, label generators, or simple condition checks) defined inside a React component body will break `React.memo` on child components if passed as props because they are recreated on every render.
**Action:** Extract these functions completely outside the component's module scope to guarantee stable references without the overhead of `useCallback`.
## 2026-09-10 - O(3N) array filtering in JobsView
**Learning:** React components calculating multiple derived counts by repeatedly calling `Array.prototype.filter()` on the same large array (e.g., `jobs.filter(...).length`) perform unnecessary O(M*N) traversals on every render, severely impacting performance for long lists.
**Action:** Replace multiple `.filter()` passes with a single `useMemo` block that uses a `for` loop to calculate all derived counts in one pass, reducing time complexity from O(M*N) to O(N) and preventing recalculation across renders.
## 2026-09-11 - React Memoization Strategy: Loop Invariant Hoisting
**Learning:** Calling `.toLowerCase()` (or other deterministic conversions) on static variables inside an array iteration method (like `.filter()`) inside `useMemo` causes redundant string conversions for every element on every render (O(N) operations), which degrades search performance for long lists.
**Action:** Extract and cache these invariant calculations into local variables *before* the loop but *inside* the `useMemo` hook to reduce time complexity to O(1) for the invariant part.
## 2026-09-17 - React Search Filter Short-circuit Optimization
**Learning:** In React components rendering large lists (like `JobsView.tsx`), executing `.toLowerCase()` and `.includes()` inside `.filter()` on every render is computationally expensive. When the search query is empty (the default state), these string operations are still executed for every item in the list, creating redundant string allocations and unnecessary O(N) overhead.
**Action:** Always short-circuit search filter conditions by checking if the search query is empty first (e.g., `!searchQuery || item.toLowerCase().includes(searchQuery)`). This avoids O(N) string operations when the user hasn't entered a query.
## 2026-09-21 - Replace expensive Date parsing in sorts with ISO string lexicographical comparison
**Learning:** Using `new Date(string).getTime()` inside an `Array.prototype.sort()` comparator causes heavy O(N log N) performance overhead from redundant date instantiations and parsing.
**Action:** Since ISO 8601 string dates sort lexicographically perfectly, use basic string comparison operators (e.g. `a < b`) in the sort comparator to completely avoid `Date` object allocation and parsing.
## 2026-09-25 - Replace expensive Date parsing in sort with lexicographical string comparison
**Learning:** Using `new Date(string).getTime()` inside an `Array.prototype.sort()` comparator causes heavy O(N log N) performance overhead from redundant date instantiations and parsing. This issue appeared again in background job queues (`missionWorker.ts`), not just frontend list views.
**Action:** Since ISO 8601 string dates sort lexicographically perfectly, use basic string comparison operators (e.g. `a < b`) in the sort comparator to completely avoid `Date` object allocation and parsing. For missing values, use empty strings (`""`) to ensure they sort first when ascending.
## $(date +%Y-%m-%d) - Memoize handleSweepClick in MarketBriefingCard

**Learning:** `MarketBriefingCard` was rendering a button that used `handleSweepClick` as an `onClick` prop. The `handleSweepClick` function was a simple inline async arrow function, so it was recreated on every render, defeating `React.memo` optimization on child components that might accept it, and generally causing unnecessary re-renders.
**Action:** When a function is passed as a prop, ensure you wrap event handler functions in `React.useCallback` (or `useCallback`) to keep their references stable across renders unless dependencies change.
## 2026-10-13 - Redundant Array Traversals in Agent Scheduling
**Learning:** Found an architectural pattern in `marketPulseRunner.ts` where large arrays (like `existingSignals`) were being iterated multiple times sequentially using `.filter().length` simply to count records by their status.
**Action:** Always combine sequential full-array traversals into a single O(N) loop when computing multiple distinct aggregated values simultaneously, preventing O(k * N) scaling regressions.
