## 2024-06-22 - 100% Coverage on link_checker.ts
**Learning:** `fetch` mocks require meticulous handling of different status code paths (405, 403, 404, 500) especially when fallback logic exists.
**Action:** Always check edge cases where a `fetch` rejects or returns different status codes for HEAD vs GET requests.
