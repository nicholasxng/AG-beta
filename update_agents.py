import os

file_path = "AGENTS.md"
with open(file_path, "r") as f:
    content = f.read()

# 1. Insert the Self-Maintenance Protocol after the intro paragraph
intro_text = """You are an expert AI engineering assistant helping to build and maintain the "AI-AG", a full-stack web application designed to automate the job application process using a Human-in-the-Loop AI workflow.
"""

protocol_text = """
## Self-Maintenance Protocol

This file is modified by automated scripts during `/speckit-plan` and `/speckit-tasks` phases.
After any automated write, the agent MUST:

### On Every Write Pass
1. **Preserve section structure** — never delete or reorder existing `##` or `###` headers
2. **Deduplicate** — if a principle, model entry, or rule already exists, update in-place rather than appending a second copy
3. **Enforce fence boundaries** — all speckit-generated content MUST live between its designated markers (e.g., `<!-- SPECKIT START -->` / `<!-- SPECKIT END -->`); never write outside them
4. **Remove stale entries** — if a phase completes and its scaffolding is no longer needed (e.g., a temporary task hint), delete it on the next write
5. **Validate schema** — after writing, re-read the file and confirm no section header is duplicated, no marker is unclosed, and no commented-out block was accidentally uncommented

### Guarded Regions
Sections marked `<!-- PROTECTED -->` must NEVER be modified by automated scripts.
Only the human engineer (Nicholas / Antigravity) may edit protected sections.

### Lint Rule
Before closing any `/speckit-*` phase, execute:
1. `grep "^## " AGENTS.md | sort | uniq -d` (assert empty output to guarantee no duplicate headers)
2. Assert count of `<!-- PROTECTED -->` exactly matches `<!-- /PROTECTED -->`
3. Assert the `SPECKIT` block is properly closed.
If any check fails, halt and fix the file before reporting.

<!-- PROTECTED -->
"""

content = content.replace(intro_text, intro_text + protocol_text)

# 2. Add the closing PROTECTED tag before the Workflow & Communication block
workflow_block = """<!-- \n\n## Workflow & Communication - reserved for AI Studio use only"""
if workflow_block in content:
    content = content.replace(workflow_block, "<!-- /PROTECTED -->\n\n" + workflow_block)
else:
    print("Could not find workflow block!")

with open(file_path, "w") as f:
    f.write(content)

print("Updated AGENTS.md")
