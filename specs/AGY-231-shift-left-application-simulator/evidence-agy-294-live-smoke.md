# Live Jev Verification Evidence (AGY-294 / T052)

**Date**: 2026-10-24T20:46:34-07:00 (2026-10-25T03:46:34Z)  
**Executed by**: Antigravity pairing session  
**Target Endpoint**: `https://api.typesafe.ai/v1/systemone`  
**Authentication**: `JEV_API_KEY` (verified from `.env`)  
**SDK Version**: `@typesafe-ai/sdk@^0.6.0`  

---

## 1. Live Smoke Output (`npm run smoke:jev`)

```text
> atlas@1.2.0 smoke:jev
> tsx scripts/smoke-jev.ts

====================================================
⚡ JEV SYSTEM 1 LIVE SMOKE TEST (@typesafe-ai/sdk)
====================================================

🔑 Key Source:      JEV_API_KEY (verified)
🌐 Target Endpoint: https://api.typesafe.ai/v1/systemone
🤖 Model Requested: jev-latest
⏱️  Smoke Timeout:   10000ms

🧪 [1/2] Executing cold createTypeSafeClient().evaluate() call...
✅ [1/2] Cold call succeeded in 237ms
   • Model Returned: jev-1.14.0
   • Token Usage:    {"input_tokens":1694,"output_tokens":206}
   • Defensibility:  defensible_adjacent_hire (conf: 0.6)
   • Depth Score:    3 (conf: 0.7)
   • ATS Noul:       0.41
   • Bridgeable Gap: domain_or_context_adaptation (conf: 0.87)

🧪 [2/2] Executing warm runSystem1Screening(..., { strictLiveJev: true })...
✅ [2/2] Warm runSystem1Screening succeeded in 115ms
   • Evaluation Mode:    full_jev
   • Needs Resimulation: false
   • Substantive Score:  73/100
   • Verdict:            adjacent_match

🎉 LIVE JEV SYSTEM 1 SMOKE TEST PASSED!
```

---

## 2. Test Suite Output (`npm test`)

```text
> atlas@1.2.0 test
> vitest run

 Test Files  117 passed (117)
      Tests  1212 passed | 1 skipped (1213)
   Start at  20:27:05
   Duration  36.38s (transform 8.41s, setup 19.65s, import 45.64s, tests 36.18s, environment 122.91s)
```

---

## 3. Static Analysis & Build (`npm run lint && npm run build`)

```text
> atlas@1.2.0 lint
> tsc --noEmit
(clean exit, 0 errors)

> atlas@1.2.0 build
> vite build && esbuild server.ts --bundle --platform=node --format=cjs --packages=external --sourcemap --outfile=dist/server.cjs
✓ built in 2.26s
  dist/server.cjs      481.1kb
  dist/server.cjs.map  875.5kb
```

---

## 4. GCP Secret Manager Pre-Flight Check

```text
$ gcloud secrets versions list JEV_API_KEY --project=ai-career-agency-dev-2026 --filter="state=ENABLED"
NAME  STATE    CREATED              DESTROYED
1     enabled  2026-09-25T16:57:56  -
```
Version 1 is enabled; Cloud Run secret mount `--set-secrets=...,JEV_API_KEY=JEV_API_KEY:latest` will resolve at deployment time.
