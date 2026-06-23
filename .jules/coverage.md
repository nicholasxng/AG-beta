## 2024-05-18 - E2E tests in coverage reporting
**Learning:** E2E files under e2e/ shouldn't be included in normal unit test run or coverage since they run using playwright and use test functions causing exceptions if run with vitest.
**Action:** Exclude `**/e2e/**` in vite.config.ts test.exclude property to avoid trying to run playwright tests via vitest.
