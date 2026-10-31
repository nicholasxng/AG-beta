# ADR 008: Relocate Market Intelligence to Dedicated Navigation View & Decouple from Job Pipeline

> **Superseded.** This decision replaced the original conversational-first
> delivery model with a dedicated `MarketIntelView` and is being reversed.
> Market research is once again a back-office task behind Atlas, and the
> dedicated view plus its signals lifecycle are deleted. See
> [ADR 009](./009-restore-account-manager-model.md).

**Status:** Superseded by [ADR 009](./009-restore-account-manager-model.md)  
**Date:** 2026-09-05  
**Context:** Pheme Autonomous Market Intelligence & Research Analyst Agent (`AGY-204`, `AGY-215`, `AGY-228`, `AGY-230`)  

---

## 1. Problem Statement

During initial User Acceptance Testing (UAT) of the Pheme Market Intelligence agent, mounting the ambient briefing card (`MarketBriefingCard`) directly above the 5-stage Kanban board in `JobsView.tsx` introduced severe extraneous cognitive load and viewport competition.

1. **Cognitive Mode Collision**: The Job Pipeline is an operational triage workspace (searching, filtering, moving applications across stages). Forcing 200–450px of macro market trends (*"Stripe reorganizing payments infrastructure"*, *"FinOps tooling shifts"*) directly above the board forced candidates to context-switch between fast operational triage and deep strategic reflection.
2. **Viewport Compression**: Within `AppShell`'s default split-panel layout, vertical screen real estate for Kanban stage columns was compressed, causing excessive vertical scrolling and hiding queued applications below the fold.
3. **Delivery Discordance**: Research Playbooks were initially sequestered inside a slide-out drawer (`DossierDrawer`), creating an inconsistent delivery model where macro signals were inline cards while commissioned tactical playbooks were off-canvas drawer overlays.

---

## 2. Decision Outcome

We relocated Market Intelligence into a dedicated, first-class top-level navigation view (`MarketIntelView.tsx`) and decoupled `MarketBriefingCard` completely from `JobsView.tsx`.

### 2.1 Technical Architecture
1. **Dedicated View & Sidebar Navigation**:
   - Registered `intel` (`Market Intel`, icon: `Sparkles`) as a top-level `NavItem` in `src/client/components/AppShell.tsx`.
   - Built `MarketIntelView.tsx` as a full-featured "Executive War Room" with Focus Mode (`Maximize2` / `Minimize2`) support, collapsing the Atlas chat drawer to provide full-width reading space.
2. **Three In-Place Autonomous Tiers**:
   - **Section 1 (Ambient Signals)**: Renders verified market signals in a responsive 3-column card grid (`layout="grid"` / `variant="flat"`) with in-canvas pulsing sweep progress.
   - **Section 2 (Custom Investigation)**: Hosts the on-demand investigation search bar, archetype pill triggers, in-canvas synthesis progress card, and renders completed dossiers directly in-place (`section2-investigation-result`).
   - **Section 3 (Pre-Interview Tactical Cheat Sheets)**: Houses candidate cheat sheets, featuring an inline prompt station ("Who is your next call with?") with company target pills.
3. **Pure Kanban Pipeline Restoration**:
   - Excised `MarketBriefingCard` and `DossierDrawer` triggers from `JobsView.tsx`, restoring 100% vertical height to the application Kanban board.
4. **Prompt Purity on Atlas Handoff**:
   - Omitted synthetic mock job entities on "Discuss with Atlas" signal handoffs, allowing Atlas to ingest pure strategic signal text without hallucinating fictitious employers.

---

## 3. Consequences

### Positive
- Restores 100% of vertical viewport real estate to the Job Pipeline Kanban board.
- Eliminates cognitive mode collisions between operational triage and strategic reflection.
- Unifies all three intelligence tiers on a single canvas with identical Azure Minimalist tokens, in-place sectional locality, and mutual concurrency locks.
- Standardizes Focus Mode across both `JobsView` and `MarketIntelView`.

### Trade-offs
- Adds a 4th top-level navigation item to `AppShell.tsx` (`Jobs`, `Partner`, `Market Intel`, `Profile`).
- Requires maintaining state locality routing (`missionOriginsRef`) to ensure parallel background missions render strictly in their originating sections.
