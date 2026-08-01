## 2026-07-04 - [Accessibility] Added aria-labels and focus states to Navigation

**Learning:** Found multiple icon-only buttons in Header.tsx and MobileNav.tsx that lacked ARIA labels and clear focus states, making them difficult for screen reader users to identify and keyboard users to navigate.
**Action:** Always verify that icon-only interactive elements contain `aria-label`s and visible focus states (e.g., `focus-visible:ring-2`) consistently across layout components.
