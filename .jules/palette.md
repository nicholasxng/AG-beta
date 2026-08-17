
## 2026-08-09 - Icon-only carousel and media controls lack aria-labels
**Learning:** Icon-only buttons used for navigation (like chevron arrows in carousels) and media playback (like play buttons) frequently omit `aria-label` attributes and keyboard focus states across the app, creating a recurring accessibility pattern.
**Action:** Audit icon-only controls in new components to ensure they always include `aria-label` and `focus-visible` ring styling.
## 2026-08-16 - Logo Button ARIA Labels
**Learning:** Found that logo buttons serving as "Home" links often lack ARIA labels, which can be confusing for screen reader users. The logo typically acts as a visual shortcut to the main dashboard, but without a semantic label, its purpose is unclear.
**Action:** Always ensure logo buttons used for navigation have descriptive `aria-label`s like "Home" or "Strategic Overview" to clarify their function.
