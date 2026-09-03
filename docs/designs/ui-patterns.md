# Application UI & UX Patterns — Design Contract

**Design System:** Azure Minimalist (see [DESIGN.md](../../DESIGN.md))  
**Audience:** Frontend engineers, agent builders, and UI reviewers.

---

## 1. Chat Ergonomics & Typographic Rhythm

The chat interface serves as the primary conversational interaction channel with AI career coaches, career strategy planners, and automated discovery agents.

### 1.1 Reading Measure (Line Length)
* **Container Constraint:** `max-w-4xl` (~896px / `56rem`) ceiling with `mx-auto`.
* **Rationale:** A narrow width (`600px`) forces multi-pillar strategic roadmaps and bulleted takeaways into vertical towers, causing high scroll fatigue. Conversely, unrestricted full-width layouts stretch reading lines past the optimal eye-tracking range (45–75 characters). `max-w-4xl` provides a comfortable reading measure that matches modern AI standards.
* **Fluid Contraction:** `max-w-4xl` is an upper bound ceiling. The parent container enforces `min-w-[300px]` and fluid sizing, so in split-pane mode or on mobile screens, the chat container smoothly shrinks to 100% of available space without clipping or horizontal scrolling.

### 1.2 Markdown Vertical Rhythm (`.markdown-body`)
Tailwind preflight resets default HTML margins and list styles to zero. To ensure long-form markdown responses remain legible without dense text walls, all message bubbles wrap rendered markdown in `.markdown-body` with the following rules:
* **Line Height:** `leading-[1.7]` across body text.
* **Paragraph Spacing:** `margin-bottom: 0.85rem` between `<p>` blocks.
* **Lists & Bullets:** `list-disc pl-5` for unordered lists, `list-decimal pl-5` for ordered lists, with `margin-bottom: 0.35rem` between `<li>` items and `margin-bottom: 0.85rem` after the list container.
* **Headings:** Distinct top margin (`1.25rem`) and bottom margin (`0.5rem`) for `h1`–`h4` headers to establish clear visual hierarchy.
* **Dividers & Quotes:** Explicit margins and border styling for `<hr>` and `<blockquote>`.

---

## 2. Split-Panel Responsive Containment

When viewing candidate profiles, job details, or search criteria alongside the chat interface, the screen splits into a primary chat view and a contextual side drawer (~400px–600px wide).

### 2.1 Fit Calibration & High-Density Chips
* **Pattern:** Full-width stacked category rows (`flex flex-col gap-4`) rather than multi-column grids.
* **Rationale:** Multi-column grids (e.g., `grid-cols-4`) allocate only ~100px per column in split-view mode. Real-world candidate signals (e.g., `"Senior Fullstack Engineer ($180k+ NZD)"`, `"Must have SOC2 compliance experience"`) blow out of narrow column boxes, overlapping adjacent cards or truncating critical text.
* **Wrapping Rules:** Every signal chip container must use `flex flex-wrap gap-1.5 max-w-full`, and individual chips must apply `max-w-full break-words truncate` so text remains fully contained inside parent card borders.

---

## 3. Progressive Disclosure (Profile Strength Popover)

Rather than cluttering the profile header with complex multi-axis rating meters, profile completion is communicated through a lightweight primary badge with interactive progressive disclosure.

### 3.1 Badge & Popover Interaction
* **Trigger:** Clickable Profile Strength Pill (`Building`, `Good`, `Strong`, `Exceptional`).
* **Dropdown Popover:** Discloses a 6-axis dimensional breakdown (Bio, Core Skills, Target Roles, Experience Milestones, Location, Compensation).
* **Dimensional Feedback:** Each dimension displays an earned point score, progress bar, and actionable pro-tip guiding the candidate on how to raise their score.
* **Anchored Positioning:** Popovers must anchor to the header container (`right-0 top-full mt-2 w-80 sm:w-84 max-w-[calc(100%-1rem)]`) to prevent horizontal clipping regardless of drawer resize state.

---

## 4. Synthetic String Sanitization & Bio Fallbacks

* **Placeholder Filtration:** Internal AI extraction placeholders (such as `"Extracted Experience"`, `"Analyzed from Resume"`, or `"DEFAULT_BIO_PLACEHOLDER"`) must never be rendered directly to user-facing profile summaries.
* **Bio Fallback Cascade:** 
  1. Candidate's verified bio summary (`extractedSummary`).
  2. Synthesized narrative overview from search brief (`searchBrief.overview.text`).
  3. Clean, neutral placeholder prompting the user to add a brief overview.
* **Avatar Fallbacks:** Candidate profile images must always provide an `onError` fallback rendering the candidate's initial in high-contrast brand typography.

---

## 5. Job Pipeline & Application Tracker Patterns (Artemis)

The Artemis Job Pipeline presents multi-channel discovered jobs in an interactive 5-column Kanban board with deep-dive analysis drawers.

### 5.1 Connecting Hydration Gate & Double-Click Prevention
* **The Problem:** When loading the Job Pipeline, background data fetching (`GET /api/jobs`) requires 1–2 seconds. If scan buttons are enabled before hydration completes, users perceive inactivity and double-click, triggering unintended parallel discovery runs.
* **The Pattern:**
  * **Unified Disabled State:** The "Run Artemis Scan" button is strictly disabled when `isDiscovering || isLoading`.
  * **Visual State Label:** The button text transitions from `"Run Artemis Scan"` $\rightarrow$ `"Connecting..."` with an active SVG spinner while `isLoading` is true.
  * **Defensive Early Return:** Click handlers execute an early return (`if (isDiscovering || isLoading) return;`) to eliminate race conditions.
  * **Canvas Loading Pulse:** A subtle `.pipeline-connecting-indicator` pulse animation informs the user that backend connection is actively in progress.
  * **Unblocked Viewport Controls:** Purely visual viewport toggles (such as **Focus Mode**) remain unblocked and instantly responsive during data hydration.

### 5.2 Market Category & Funding Badges (`KanbanCard`)
* **Visual Representation:** Jobs discovered via Exa or direct ATS feeds enrich each card with structured `companyMarketContext`.
* **Badge Styling Contract:**
  * **Category Badge:** `bg-blue-50 text-blue-700 border-blue-200` — Communicates domain sector (e.g., `DevTools / Cloud IDEs`, `Aviation Autonomy`, `AI Cybersecurity`).
  * **Funding Stage Badge:** `bg-amber-50 text-amber-700 border-amber-200` — Communicates capitalization context (e.g., `Series A`, `Series B ($116M+)`, `Late-Stage Unicorn`, `Public (NYSE)`).
  * **Containment Rule:** Badges must employ `text-xs px-2 py-0.5 rounded-md max-w-full truncate` to prevent column wrapping distortion on narrow Kanban viewports.

### 5.3 Executive Advisor Take (`JobDetailDrawer` & Card Preview)
* **Kanban Card Preview:** When `advisorTake` is present, the card renders the lead bullet as an italicized blockquote preview (`italic text-xs text-neutral-600 line-clamp-2 pl-2 border-l-2 border-primary-300`).
* **Drawer Deep Fit Inspection:** Inside `JobDetailDrawer`, the **Artemis Fit** tab features a dedicated **Executive Advisor Take** card:
  * Branded container with an advisor badge icon.
  * 3 strategic, actionable bullet points comparing candidate background, technical sabbatical learnings, and career memories against the posting.
  * Preserves full backward compatibility: if market intelligence is absent, the card cleanly collapses with zero layout artifacts.

