## 2026-09-01 - Avoid scope creep with ONE candidate target
**Learning:** Selecting more than one file/candidate for test generation violates the explicit ONE candidate target scope boundaries described in `AGENTS.md` and risks introducing unnecessary artifacts.
**Action:** When acting as Coverage, pick exactly ONE candidate feature to test per run that touches a maximum of 3 files, improves coverage by at least 1-2%, and can be written in < 50 lines. Do not generate tests for multiple files across a single run.
## 2026-09-02 - profileScorer test coverage
**Learning:** Adding test coverage for multi-branch fallback logic in data extraction functions requires reading the complete function to mock property variations like empty strings, null states, and differing array sizes accurately. The default `cat` or `sed -n` outputs are often truncated at 1000 characters.
**Action:** Use `sed -n '<start>,<end>p' <file>` iteratively in 20-50 line chunks to read long, deep-nested conditional logic completely before drafting `plan.md` to avoid Groundedness Rule violations during planning. Always inject comments documenting what each test suite explicitly covers above `describe` blocks.
## 2026-09-03 - profileScorer branch coverage
**Learning:** Testing branch logic related to `Array.length` checks (like `length >= 5` vs `length >= 3` vs `length >= 1` vs `length === 0`) often requires multiple dedicated tests to ensure exhaustive branch traversal rather than a single test object.
**Action:** Always generate explicit test cases for each specific array length boundary when dealing with conditional assignment based on list count.
## 2026-09-08 - Firestore Mock Document ID Collisions
**Learning:** In this project's `firestore-mock.ts`, the `MockCollectionReference.doc()` auto-generates IDs using `Date.now()`. When rapidly adding multiple documents in tests via `.add()` (which relies on `doc()`), ID collisions can occur, overwriting previous documents and failing array length assertions.
**Action:** When mocking multiple sequential document creations in a Firestore test, bypass `.add()` and explicitly assign distinct document IDs using `.doc('unique-id').set(...)` to guarantee separation.
## $(date +%Y-%m-%d) - urlUtils edge case coverage
**Learning:** Adding test cases for edge condition branches like missing regex capture groups, empty filtering results, and edge case hostnames (like single part localhost domains) helps to easily increase missing file coverage to 100% when there is robust parsing logic present. Ensure you're appending tests inside the main `describe` block.
**Action:** In the future when encountering similar branch coverage deficits, look closely at failure conditions in matching blocks (e.g. `if (match && match[1])`), array filtering edge cases, and conditional blocks testing length.
