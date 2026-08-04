## Review: PR 20 (Revert)

### Context

- [x] I understand what this change does and why

### Correctness

- [ ] Change matches spec/task requirements
- [ ] Edge cases handled
- [ ] Error paths handled
- [ ] Tests cover the change adequately

**Critical:** This PR actively breaks the test suite. By reverting `useSettings.test.tsx` to expect `'gemini-3.5-flash'`, the tests now fail because the component currently defaults to `''`.
**Critical:** This PR reverts the logo `img src` references back to `/atlas-logo.jpg` without the `import logo from '../assets/atlas-logo.jpg'` imports. Since there is no `atlas-logo.jpg` in the `public/` folder, this will result in broken images across the LoginScreen, Sidebar, and MobileNav.

### Architecture

- [x] Follows existing patterns
- [ ] No unnecessary coupling or dependencies

**Optional:** Deleting `test-gemini.js` and `test-workflow.ts` is a good cleanup of scratch files, but this should be separated from a revert that breaks functionality.

### Verdict

- [ ] **Approve** — Ready to merge
- [x] **Request changes** — Issues must be addressed

_(Note: Left as a comment since GitHub doesn't allow requesting changes on your own PR. Recommend closing this PR.)_
