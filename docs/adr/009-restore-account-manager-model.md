# ADR 009: Restore the Account-Manager Model & Make the Market Feed a Back-Office Output

**Status:** Accepted
**Date:** 2026-10-30
**Supersedes:** [ADR 008 — Relocate Market Intelligence to Dedicated Navigation View](./008-relocate-market-intel-to-dedicated-view.md)

---

## Context and Problem Statement

The original spec (`specs/workflow.md`, the project's first artifact) defined an
account-manager model: *"the **account manager** endeavors to understand me… the
**account manager will tell me their match score and why**… I want a button to
invoke **the AM**… the **sourcer/AM** think it's a possible pitch."* You talk to
the manager; the agency works behind the scenes; you never dial the specialist.

This was ratified in ADR 01 of the Pheme research doc: *"Atlas acts as the
conversational interface through which the candidate accesses market
intelligence"* and *"Pheme operates as a back-office specialist."*

The drift, traced through git:

- The naming eroded: `CareerAgent` (Jun 10) → `Account Partner` + **`Amber Agency`**
  (Jun 24, `8f4dfa6`) → **`Atlas Collective`** (Jul 5, `1737fb8`) → `Atlas`.
  Each rename dropped more of the agency concept.
- **`650039f` (Aug 11, "refactor(agents): extract Account Partner graph and
  remove supervisor & researcher stubs (#98)")** deleted the supervisor (router)
  and researcher (market analyst) and flattened everything into a single
  `AccountPartner.ts`. The agency was dismantled rather than completed.
- The specialists were later rebuilt as standalone products with their own front
  doors — Artemis (`Jobs`), Pheme (`Market Intel`) — each with inputs, sections,
  and onboarding. A second and third "account manager" the user has to drive.
- The Pheme spec was then amended *after* implementation (`fdd347d`) to write the
  drift into US1 ("briefing card" became "briefing in a dedicated navigation
  workspace").

## Decision Drivers

- The user's stated intent, unchanged from the first artifact: one front door
  (Atlas), market research as a delegated back-office task, output as a feed of
  raw sources the user distills themselves.
- Cognitive overload from a 3-tier dashboard with duplicated research surfaces.
- "Unplumb on our end": Exa is the data/retrieval layer; our side is
  orchestration + memory + taste.
- A held-out spike (see Evidence) confirmed Exa retrieval and LLM interpretation
  both hold, so the "should we build it" question is answered.

## Decision Outcome

1. **Atlas is the only front door.** The user feeds intent in chat; Atlas
   delegates to Pheme; Pheme runs Exa; a read-only feed of **raw sources**
   (headline, source, date, text, entities) is the output. No synthesis.
2. **ADR 008 is superseded.** The dedicated `MarketIntelView` with its own
   inputs/sections was the wrong shape and is deleted, together with the
   signals lifecycle that fed it.
3. **No hardwired examples.** Intent is a revisable sentence, never a category,
   chip, or keyword classifier. Regex intent classifiers are not an acceptable
   substitute for the model reading the conversation.
4. **Job/role scoring stays with Jev** (TypeSafe AI "System 1", structured,
   non-generative). The orphaned LLM `scoringEngine.ts` is deleted.
5. **In-chat URL synthesis is deleted.** `distillationService` produced
   "tactical takeaways for interview positioning" — the career-coaching shape,
   not the radar shape. Fetching a source's raw content returns in the radar
   feature with no synthesis step.

### Execution

The removal is split into two PRs, in order:

1. `refactor/delete-legacy-pheme-frontend` — pure deletion (this decision's
   mechanics). Recorded in
   [`docs/audits/2026-10-30-unplug-legacy-pheme.md`](../audits/2026-10-30-unplug-legacy-pheme.md).
2. `feat/atlas-market-radar` — the feed itself, built under SpecKit against the
   spike's findings.

## Consequences

### Positive

- Removes ~5,300 lines of wrong-product client code and its tests (view, cards,
  hooks, API client, E2E), and ~4,900 lines of server lifecycle, prompts, and
  tests (sweep, signals, telemetry, distillation, orphaned scorer).
- Restores the architecture the first artifact specified.
- The feed is a passive artifact, so it can be read without learning a tool.

### Negative / Trade-offs

- Loses the standalone dashboard some workflows may have gotten used to.
- Feed adaptivity (memory-driven anticipation) is a later slice; v1 is correct
  but not anticipatory.
- In-chat link distillation disappears until the radar feature ships its
  unsynthesized read path. The dossier/mission read endpoints are kept so that
  path has a contract to build on.

## Evidence

- Spike writeup: [`docs/designs/spike-atlas-market-radar.md`](../designs/spike-atlas-market-radar.md)
  (5/5 held-out primary inputs passed; the under-specified case correctly asked
  rather than bucketing; corroborated on a second model, `glm-5.3-flash`, frozen
  code).
- Raw runs lived in `scratch/spike-atlas-radar/` (gitignored, not committed).
  The spike's code was throwaway and was **not** merged; only the writeup was
  ported to `main`.
