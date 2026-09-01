## 2026-09-01 - Avoid scope creep with ONE candidate target
**Learning:** Selecting more than one file/candidate for test generation violates the explicit ONE candidate target scope boundaries described in `AGENTS.md` and risks introducing unnecessary artifacts.
**Action:** When acting as Coverage, pick exactly ONE candidate feature to test per run that touches a maximum of 3 files, improves coverage by at least 1-2%, and can be written in < 50 lines. Do not generate tests for multiple files across a single run.
## 2026-09-01 - Avoid scope creep with ONE candidate target
**Learning:** Selecting more than one file/candidate for test generation violates the explicit ONE candidate target scope boundaries described in `AGENTS.md` and risks introducing unnecessary artifacts.
**Action:** When acting as Coverage, pick exactly ONE candidate feature to test per run that touches a maximum of 3 files, improves coverage by at least 1-2%, and can be written in < 50 lines. Do not generate tests for multiple files across a single run.
