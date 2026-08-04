# SpecKit Self-Maintenance Protocol

This protocol governs how automated scripts modify the root `AGENTS.md` file during any `/speckit-*` command.
After any automated write to root `AGENTS.md`, the agent MUST follow these rules:

## On Every Write Pass

1. **Preserve section structure** — never delete or reorder existing `##` or `###` headers.
2. **Deduplicate** — if a principle, model entry, or rule already exists, update in-place rather than appending a second copy.
3. **Enforce fence boundaries** — all speckit-generated content MUST live between its designated markers (`<!-- SPECKIT START` / `SPECKIT END -->`); never write outside them.
4. **Remove stale entries** — if a phase completes and its scaffolding is no longer needed, delete it on the next write.
5. **Validate schema** — after writing, re-read the file and confirm no section header is duplicated, no marker is unclosed, and no commented-out block was accidentally uncommented.
6. **Merge conflict guard** — if any `<<<<<<<`, `=======`, or `>>>>>>>` markers are detected anywhere in the file after writing, halt immediately and surface the conflict to the human engineer before proceeding.

## Guarded Regions

Sections enclosed within `<!-- PROTECTED -->` and `<!-- /PROTECTED -->` HTML comments in root `AGENTS.md` must NEVER be modified by automated scripts.
Only the human engineer (Nicholas / Antigravity) may edit protected sections.

## SPECKIT Block

The `<!-- SPECKIT START -->` / `<!-- SPECKIT END -->` block in root `AGENTS.md` must be kept current.
When a feature spec is active, populate it with a pointer to the current `plan.md`. Clear it when the phase is complete.
