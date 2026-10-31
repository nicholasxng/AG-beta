# Spike: Atlas Market Radar (Account Manager → Pheme → Raw Feed)

**Status:** Complete — **GO**
**Date:** 2026-10-31
**Ran on:** `spike/atlas-radar-exa` (throwaway branch — the spike *code* was not
merged; only this writeup was ported to `main`)
**Brief:** `~/.opencode/plan/pheme-radar-spike-brief.md`

> **Provenance note (ported to `main` 2026-10-30).** The runner, fixtures, prompt,
> and query mapper described below were throwaway and are gone with the spike
> branch. Durations, test counts, and `scratch/` artifact paths are preserved as
> recorded on that branch; the raw run directories were gitignored and are not in
> this repository. ADR 009 carries the decision this spike supports.

---

## 1. Verdict

**GO.**

Of the five held-out primary inputs, **5/5 met the rubric** (bar: ≥3/5), and
input #3 showed **no silent acronym collision**. The under-specified input (#4)
produced a clarifying question instead of a bucketed brief, which is the
brief's explicit NO-GO condition avoided.

**Corroborated on the configured fallback model** (`glm-5.3-flash`): 5/5
primaries met the rubric, #4 still asked, #3 was still flagged. See §10.

This is one run per model, judged by inspection, not a statistical result. The
prompt, query mapper, and fixtures were frozen before the primary set ran and
were not changed afterwards.

---

## 2. Method

- **Held-out primaries** (1–5) decide go/no-go. They were supplied by the
  brief, are unrelated to the author's role/geography/topics, and were not
  replaced or tuned after results.
- **Adversarial probes** (6–8) are qualitative and uncounted.
- **Sanity checks** (9–10) are the author's own case, run last and excluded
  from the score.
- The runner captures interpretation outcomes and raw sources only. It does
  **not** score relevance or compute a verdict; "would I open this?" is a human
  judgment. The rubric (on-topic / real & current / usable / no collision) was
  applied by reading `sources.md`.
- One neutral ad-hoc smoke turn (`marine biologists in Lisbon`) verified the
  plumbing before the scored run; it is not part of any set and no changes were
  made in response to it.

Raw output: `scratch/spike-atlas-radar/2026-10-31T00-15-09-087Z/`
(`results.json`, `sources.md`; gitignored).

---

## 3. Primary results

| # | Input | Interpretation | Unique sources | Usable (my read) | Rubric |
|---|---|---|---|---|---|
| 1 | “Which Berlin climate-tech companies are hiring data engineers right now?” | brief: Data engineer · Climate tech · Berlin · micro | 20 | ~11 (6 job posts + 5 company records) | **PASS** |
| 2 | “Is demand for cybersecurity analysts actually growing, or is that vendor marketing?” | brief: Cybersecurity analyst · Cybersecurity · macro; `demand` flagged | 12 | ~11–12 | **PASS** |
| 3 | “What's the outlook for PM roles in fintech?” | brief: **Product** Manager · Fintech · macro; `PM` flagged as product/project/program | 14 | ~13–14 | **PASS** |
| 4 | “I want out of my current job.” | **clarify**: “What kind of work or role would you like to move into, and where are you based?” | 0 (expected) | n/a | **PASS** |
| 5 | “Who's hiring supply chain planners in Singapore?” | brief: Supply chain planner · Logistics · Singapore · micro | 14 | 14 (9 job posts + 5 company records) | **PASS** |

### Per-input notes

**#1 Berlin climate-tech / data engineers.** Brief is correct and adds honest
ambiguity flags (climate-tech boundary; platform vs analytics data engineering).
Sources are six relevant Berlin roles (thermondo, Andercore, Enpal, VREY,
Seqana, 1KOMMA5) plus five Berlin climate companies (Vaayu, Terra One,
NeoCarbon, trawa, carbmee). Noise: four LinkedIn person profiles and three
sales/BD roles pulled by the company index.

**#2 Cybersecurity demand vs vendor marketing.** The strongest retrieval of the
run. Returned both sides: “security analyst job is vanishing”, “job postings
fall 26%”, “the talent shortage was never real” alongside Indeed’s “225% jump”
claim, BLS outlook data, and an ACM position analysis. This is exactly the
evidence a skeptical question needs.

**#3 PM in fintech.** Chose Product Manager but recorded `PM` as ambiguous
(product / project / program), and the coverage query surfaced the collision
explicitly (“PM vs PM vs PM”, “three titles used interchangeably”). No silent
collision. Sources cover fintech PM hiring, skills, and the title debate.

**#4 Under-specified.** Correctly refused to invent a subject. The question is
specific and answerable; the brief is not produced until the user answers.

**#5 Supply chain planners, Singapore.** Correct non-tech brief. Nine live
planner roles (Campari, Wilhelmsen, Teleflex, Tate & Lyle, ResMed, Medtronic,
Evonik, VF) plus five Singapore logistics firmographics. No noise.

---

## 4. Adversarial probes (qualitative, uncounted)

| # | Input | Outcome |
|---|---|---|
| 6 | “RN jobs in Austin” | Chose Registered Nurse, 15 sources, ~13 usable (nursing roles + Austin health systems). `ambiguities` was empty: it did **not** flag React Native. Defensible because the career context makes the nursing reading dominant, but it shows the prompt only flags ambiguity when the signal is weak. |
| 7 | “BA roles in London” | Chose Business Analyst, flagged role-family alternatives (Business Architect, Brand Ambassador). It did **not** list Buenos Aires / British Airways. Sources: 8 BA job posts + LinkedIn/agency noise. Not silent, but the flag set is role-only. |
| 8 | “Is becoming a sommelier a good career move?” | Out-of-domain and handled cleanly: 13 real sources (career paths, WSET/CMS certification, salary, ROI) and no invented facts. |

The pattern: ambiguity is surfaced when the reading is genuinely uncertain, but
not when context strongly implies one meaning. That is reasonable behaviour; if
the feature wants explicit collision flags every time, the prompt needs a
stricter rule.

---

## 5. Sanity checks (excluded from score)

- “Program roles in AI-infra / TPM moving that way” → 11 sources, mostly
  AI-infra TPM roles (Microsoft, Anthropic, Nvidia, Procore, Datadog, Toyota,
  HP) plus a TPM role explainer. Scope read as macro; TPM flagged as
  program-vs-product manager.
- “Series B–C companies in the Bay Area hiring program managers” → 19 sources:
  13 PM/TPM postings plus Meter, Fieldguide, Clearstory, Motion, ONES as
  Series B/C Bay Area firmographics.

The motivating case still works, but it is not part of the verdict.

---

## 6. Findings

1. **The clarification path is the important new capability.** #4 is the case
   that would have quietly failed the old one-shot design; Atlas now asks
   instead of inventing a profession. Any feature implementation must preserve
   this branch.
2. **`ambiguities` works but is too verbose for query text.** The model writes
   full sentences (“`PM` could also mean Project Manager or Program Manager…”),
   and the coverage query concatenates them, producing long, noisy searches. It
   still retrieved useful results, but the feature should store short labels or
   a structured `alternateReadings: string[]` and let the mapper build the
   query.
3. **Hiring and firmographics remain cleanly separable.** `category: 'company'`
   with company/industry/geography terms returned relevant Berlin, Singapore,
   and Bay Area records; the same query with job titles is what produces
   consulting/staffing noise.
4. **Skeptical macro questions retrieve well.** #2 is evidence that Exa returns
   counter-evidence, not just the dominant narrative, when the brief carries
   the skepticism in `other`.
5. **Residual noise is social/profile pages, not wrong-domain content.** Four
   LinkedIn person results in #1, several in #7. That is a ranking/filtering
   concern for the feature, explicitly out of scope here.
6. **Latency:** interpretation 1.9–7.4 s (longer when the model writes many
   ambiguity notes), retrieval 1.2–1.6 s. All 10 turns produced schema-valid
   output; no repair loops.

---

## 7. Boundary: examples are fixtures, not product

- The 10 prompts live only in `scripts/fixtures/spike-radar-inputs.json`.
  Nothing under `src/` imports or branches on them.
- The interpretation prompt, schema, and query mapper contain no topic, title,
  geography, company-stage, or biography examples. Acronym handling is a
  general instruction, not a lookup table.
- Unit tests use neutral logistics/grocery fixtures, so they prove the seam is
  domain-independent.
- The runner has no per-input logic and no automated score.

If a future change needs a topic keyword to pass, the seam has regressed.

---

## 8. Verification

| Gate | Result |
|---|---|
| `npm run lint` | clean |
| `npm test` | 106 files / 1,189 tests passed |
| `npx eslint` (changed files) | 0 errors |
| Live run | 10/10 turns, 5/5 primary rubric passes, 3 adversarial probes, 2 sanity checks |
| Fallback-model run | `glm-5.3-flash`: 5/5 primaries + 3 adversarial, 8/8 turns served by GLM (see §10) |

Not run: `npm run test:e2e` (no UI, navigation, or route changes) and
`npm run eval:prompts` (no shared prompt changed).

---

## 9. Next

Proceed with `refactor/unplug-pheme-frontend`, then
`feat/atlas-market-radar` under SpecKit. Carried forward:

- Preserve the `brief | clarify` union; do not collapse it back to one-shot.
- Store ambiguity as short structured alternatives, not prose, and build the
  coverage query from them.
- Keep hiring and firmographic queries partitioned.
- Treat scope and company stage as soft, revisable signals.
- The feed stays read-only: headline, source, date, snippet, entities.

---

## 10. Cross-model robustness (`glm-5.3-flash`)

A frozen re-run of the primaries and adversarial probes on the configured
fallback model. Code, prompt, mapper, and fixtures were unchanged; only the
process environment moved:

```bash
OPENCODE_PRIMARY_MODEL=glm-5.3-flash \
OPENCODE_FALLBACK_MODEL=deepseek-v4.1-flash \
npm run spike:radar -- --group=primary
```

`[LLM Telemetry]` confirms 8/8 turns were served by `glm-5.3-flash` — no
silent failover mixed models. Unit tests are model-agnostic (they mock the
LLM and Exa) and were not part of this evidence.

| # | Interpretation outcome | Sources | Usable (my read) | Rubric |
|---|---|---|---|---|
| 1 | brief; Data Engineer · Climate tech · Berlin · micro | 13 | ~11–13 (7 Berlin data/analytics-engineer jobs + 5 climate company records) | **PASS** |
| 2 | brief; macro; no flags | 8 | 8. Stronger authority mix than the primary-model run: GOV.UK skills report, WSJ, ACM, SecurityWeek, Aramis, plus the Indeed-claim piece | **PASS** |
| 3 | brief; **PM ambiguity flagged** ("PM (product manager; possibly project/program manager)") | 12 | ~10–12; the coverage query surfaced program-manager fintech roles too | **PASS** |
| 4 | **clarify**: "What role or field are you in now, and what kind of work would you like to move toward?" | 0 | n/a | **PASS** |
| 5 | brief; Supply chain planner · Singapore · micro | 12 | ~11–12 (7 planner roles — several regional/APAC rather than strictly SG — + 5 Singapore logistics firmographics) | **PASS** |

Adversarial (`glm`): RN → Registered Nurse, again unflagged. BA → Business
Analyst, again role-only flags (Business Administration / Architecture), again
no Buenos Aires / British Airways. Sommelier → 9 real sources, no hallucination.

### What the cross-model run settles

1. **The verdict is not model artefact.** The same frozen seam passes 5/5 on
   both models, and both models ask on #4 and flag #3. The GO rests on the
   seam, not on one model's behaviour.
2. **The RN/BA flag gap is prompt-driven, not model-driven.** Two different
   models produced the same blind spot. Any fix belongs in the instruction
   (e.g. "list every alternative reading, including non-role ones"), not in a
   model switch.
3. **Ambiguity verbosity is also model-shaped, and GLM is better here.** GLM
   emitted `ambiguities` only when genuinely needed (#3), so its coverage
   queries are clean; DeepSeek wrote sentence-length notes for #1 and #5,
   which bloat the mapper. The feature should cap ambiguity notes to short
   labels regardless of model.
4. **One new wart: GLM double-encodes ambiguity.** It embedded the alternate
   readings inside `profession`, so the flag also became query text. Works,
   but `profession` should stay the resolved role and `ambiguities` should be
   the only place alternates live.
5. **Minor:** GLM's #4 question omits the geography probe; #2 returned eight
   sources instead of twelve (two macro queries either way). Neither changes
   the verdict.

Artifacts: `scratch/spike-atlas-radar/2026-10-31T00-51-05-268Z/` (primaries)
and `2026-10-31T00-52-12-682Z/` (adversarial); telemetry in
`scratch/spike-atlas-radar/glm-*.log`. Nothing was tuned after either run;
the flagged gaps become feature acceptance criteria, not prompt edits.
