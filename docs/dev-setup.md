# Local Developer & Agent Skills Setup

Atlas keeps project-specific rules (`AGENTS.md` and `docs/agent-guidelines/`) committed in Git so every machine and remote/cloud agent shares the same invariants. Machine-local agent skills and external skill packs are installed outside the repo and synced per machine (macOS / Windows).

## External Skill Packs & Local Tooling

### 1. `agency-agents`
- **Antigravity:** `agency-*` roles load natively in Antigravity.
- **OpenCode:** Installed into `.opencode/agents/` via the upstream installer (not a local script in this repo):
  ```bash
  agency-agents/scripts/install.sh --tool opencode
  ```
  In OpenCode, invoke agents without the `agency-` prefix (e.g. `@backend-architect`, `@reality-checker`).

### 2. SpecKit (`/speckit-*`)
- `/speckit-*` workflows live in `.agents/skills/` and `.opencode/commands/` when installed locally.
- Reference docs: [Agentic SDD](https://github.github.com/spec-kit/reference/agentic-sdd.html) and [Spec Persistence](https://github.github.com/spec-kit/concepts/spec-persistence.html).
- Note: The upstream `agentic-bugfix` extension is not installed in this repo.

### 3. `*-driven-development` (`test-driven-development`, `doubt-driven-development`)
- Loaded in Antigravity; not committed to this repository (neither `.agents/skills/` nor `.opencode/skills/`).
- When running in OpenCode or an environment without these skills, follow the manual procedures in [`docs/agent-guidelines/testing-strategy.md`](./agent-guidelines/testing-strategy.md).

## Syncing Across macOS and Windows

- **Repo rules (`AGENTS.md`, `docs/agent-guidelines/`):** Stay committed in Git and sync automatically via `git pull`.
- **Machine-specific overrides (optional):** Put local-only notes or paths in a gitignored `AGENTS.local.md` rather than gitignoring `AGENTS.md`.
- **Personal/global skills:** Sync across machines using either:
  1. A separate private `agent-dotfiles` repo with OS-appropriate links (symlinks on macOS, `Copy-Item` or `New-Item -ItemType Junction` on Windows), or
  2. A small setup script that re-runs the upstream installers (`agency-agents`, SpecKit, `npx skills add ...`) on each machine.
