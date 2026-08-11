
## 2026-08-09 - Icon-only carousel and media controls lack aria-labels
**Learning:** Icon-only buttons used for navigation (like chevron arrows in carousels) and media playback (like play buttons) frequently omit `aria-label` attributes and keyboard focus states across the app, creating a recurring accessibility pattern.
**Action:** Audit icon-only controls in new components to ensure they always include `aria-label` and `focus-visible` ring styling.
