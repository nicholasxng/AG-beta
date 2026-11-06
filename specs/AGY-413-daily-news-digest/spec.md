# Feature Specification: Conversational Daily News Digest

**Feature Branch**: `AGY-413-daily-news-digest`

**Jira**: [AGY-413](https://nicholas-ng.atlassian.net/browse/AGY-413) (Epic) · Stories: [AGY-418](https://nicholas-ng.atlassian.net/browse/AGY-418) (`US1`), [AGY-419](https://nicholas-ng.atlassian.net/browse/AGY-419) (`US2`), [AGY-420](https://nicholas-ng.atlassian.net/browse/AGY-420) (`US3`) · Bugs: [AGY-416](https://nicholas-ng.atlassian.net/browse/AGY-416), [AGY-417](https://nicholas-ng.atlassian.net/browse/AGY-417)

**Created**: 2026-10-31

**Status**: Draft

**Input**: User description: "I want a daily news digest powered by my conversations with Atlas. The Account Manager should infer my evolving interests from our chats—plus my profile as a baseline—to surface both direct matches and adjacent articles that are actionable or interesting for my career and job search. Show the real source articles with a brief note on why the Account Manager picked each one, let me discuss any article with Atlas in chat, and avoid rigid signal categories or synthetic numeric scores (per ADR 009)."

## Clarifications

### Session 2026-10-31

- Q: Where should the Daily News Digest live in the Atlas UI? → A: Dedicated read-only sidebar destination using `Digest` as the working label (not named "Radar"; final display label can be workshopped later), while trimming the legacy digest promise from the `Inbox` placeholder copy.
- Q: How should direct matches vs. adjacent articles be presented in the digest? → A: Single unified stream with no section dividers or badges; the Account Manager's note conveys the direct or adjacent rationale.
- Q: How should the daily digest be triggered and refreshed? → A: On-demand daily load on first visit of the calendar day + chat-only refresh via Atlas (no background cron job and no refresh button on the read-only digest surface).
- Q: Should the digest view show only today's edition, or let you browse past daily editions? → A: Append-only feed showing the last 72 hours of unduplicated content above the fold, with a "See more" action at the bottom that paginates older archived unduplicated items (or reveals remaining unduplicated overflow items from the current pool on Day 1).
- Q: When you click "Discuss with Atlas" on a digest article, how should the chat handoff start? → A: Immediate 1-click split-screen handoff that keeps the `Digest` view visible alongside the center chat column and immediately starts the turn with the article context.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Read a Personalized Daily News Digest with Account Manager Pick Notes (Priority: P1)

As a candidate using Atlas, I want a daily news digest curated by my Account Manager based on my baseline profile and our ongoing chat conversations—showing real source articles alongside a brief note explaining why the Account Manager picked each one—so I can stay informed on both direct career targets and adjacent opportunities without configuring search filters or decoding synthetic scores.

**Why this priority**: This is the foundational value of the feature. It delivers the daily digest experience grounded in the Account Manager model (ADR 009 as amended), connecting the candidate's evolving context to real source journalism and industry reporting with transparent human-readable curation provenance.

**Independent Test**: Seed a candidate with a baseline profile and a multi-turn chat conversation expressing an evolving career interest, generate the daily digest, and verify that the resulting digest contains both direct-match and adjacent real source articles in a single unified stream, each displaying its original headline, publication/source, date, source link, excerpt, and a grounded Account Manager pick note—with zero category badges or numeric relevance scores.

**Acceptance Scenarios**:

1. **Given** a candidate with a completed profile and recent chat history with Atlas, **When** they open the dedicated `Digest` sidebar destination in the right-hand workspace panel, **Then** they see a read-only unified stream of current source articles containing both direct matches (aligned with their stated role, domain, or active target questions) and adjacent picks (related industries, macro shifts, or transferable angles relevant to their career search).
2. **Given** any article in the daily digest, **When** rendered to the candidate, **Then** it displays the original article headline, source publication name, publication date, a direct link to the original source, a faithful excerpt from the source, and a brief plain-language note from the Account Manager explaining why it was selected for this candidate.
3. **Given** any article or view within the daily digest, **When** inspected by the candidate, **Then** no rigid signal category tags (such as "Funding", "Layoffs", "Leadership", or "Macro"), no direct/adjacent badges, and no synthetic numeric or percentage match scores are displayed anywhere.
4. **Given** a candidate who has already had their daily digest generated for the current day, **When** they return to the `Digest` tab later that same day, **Then** the existing stream loads immediately showing the recent 72-hour window of unduplicated articles without redundant regeneration, with a "See more" action at the bottom to reveal older archived or overflow unduplicated items.

---

### User Story 2 - Evolving Interest Inference from Atlas Conversations (Priority: P1)

As a candidate talking with Atlas over time, I want the Account Manager to automatically adapt my news digest based on the shifting topics, curiosities, skepticism, and career directions I bring up in chat—using my profile as a baseline when chat history is new—so that my digest stays aligned with what I actually care about without me having to manage a separate dashboard of keywords or settings.

**Why this priority**: The core differentiator of the Account Manager model is that Atlas is the single front door. If the digest only reflects a static profile or requires manual filter management, it fails the user's goal of a conversation-powered digest.

**Independent Test**: Start with a candidate who has only a baseline profile and verify the initial digest reflects their profile baseline. Then conduct a chat conversation where the candidate explores a new industry, expresses skepticism about a market trend, or pivots toward an adjacent role; trigger a conversational digest refresh and verify that new unduplicated picks are prepended to the top of the feed reflecting the conversation while retaining relevant baseline context.

**Acceptance Scenarios**:

1. **Given** a candidate with a completed profile but no substantive market or career shift in chat yet, **When** the Account Manager prepares the daily digest, **Then** the Account Manager infers the initial digest focus from the candidate's baseline profile and produces relevant direct and adjacent picks.
2. **Given** a candidate who discusses a new career direction, target sector, specific company cohort, or macro question in chat with Atlas, **When** the next digest is prepared (or a refresh is requested in chat), **Then** the Account Manager incorporates those conversational themes into the new picks prepended to the top of the digest and references that verifiable conversational context in the "Why I picked this" notes where applicable.
3. **Given** a candidate whose profile and conversation history are both too sparse or underspecified to infer a meaningful career or market focus, **When** they ask for a digest or view the empty digest state, **Then** Atlas prompts them conversationally in chat with a clarifying question to learn what kind of work, domain, or topics they want to follow rather than inventing a persona or displaying generic filler news.
4. **Given** a candidate whose stated role or interest contains an ambiguous term or acronym with multiple plausible readings, **When** the Account Manager infers their interests, **Then** the Account Manager resolves the primary reading from context and notes plausible alternative readings in the natural-language brief (or asks the candidate if the ambiguity materially changes the domain) rather than silently colliding on an unrelated domain.

---

### User Story 3 - Discuss Any Digest Article with Atlas in Chat (Priority: P2)

As a candidate reading my daily digest, I want to click on any article to discuss it with Atlas in chat, so that I can unpack what the article means for my job search, ask follow-up questions, or tell the Account Manager to find more (or fewer) articles like it.

**Why this priority**: Reading the digest is passive; acting on it happens in conversation with the Account Manager. Connecting each article back into chat closes the loop between daily discovery and ongoing interest refinement.

**Independent Test**: Click the "Discuss with Atlas" action on a digest article, verify that the right panel un-maximizes (if maximized) so the `Digest` view stays visible alongside the center chat column and a chat turn is immediately initiated with the article's context (headline, source URL, excerpt/content, and the Account Manager's pick note), and confirm that Atlas responds with full awareness of the specific article and why it was originally picked.

**Acceptance Scenarios**:

1. **Given** a candidate viewing an article in their daily digest, **When** they click "Discuss with Atlas" on that article, **Then** the right panel docks into the standard split-screen layout alongside the center chat column and a chat turn is immediately initiated with that article's reference and context so Atlas opens the conversation without requiring the candidate to type a starter prompt first.
2. **Given** an article discussion started from the digest, **When** Atlas responds in chat, **Then** Atlas has access to the article's source details, raw text/excerpt, and the original pick note, and responds conversationally without forcing a canned "interview tactical takeaways" template.
3. **Given** a candidate who tells Atlas during an article discussion that they want to explore that angle further (or are no longer interested in that topic), **When** subsequent digests are generated, **Then** the Account Manager reflects that conversational feedback in future article selections.

---

### Edge Cases

- **No profile and no meaningful chat history**: When a brand-new user has neither completed a profile nor shared career interests in chat, the `Digest` view presents a clear, calm empty state that invites the user to tell Atlas what roles, industries, or questions they are exploring, rather than showing generic headline news.
- **Sparse source availability / corpus exhaustion for niche topics**: When a candidate's direct target is highly niche and yields few recent articles (or exhausts fresh direct matches within the 7-day deduplication window), the Account Manager leans on adjacent industry or discipline coverage with transparent pick notes explaining the adjacency, or returns a smaller edition of genuine matches (fewer than 5 items) rather than repeating recently surfaced URLs or padding the digest with unrelated noise.
- **Duplicate articles across editions and mid-day refreshes**: When the same source URL continues to rank for a standing interest across consecutive days or after a mid-day chat refresh, the digest deduplicates against all URLs (`articles` and `overflowArticles`) surfaced within the last 7 days so the candidate is never shown the same article twice; mid-day chat refreshes prepend only newly discovered unduplicated picks to the top of the feed while keeping earlier items from the same day readable below.
- **Day-1 or exhausted "See more" archive**: When the candidate is on their first edition (or has already paged through all archived items), the "See more" action either reveals any remaining unduplicated candidate articles held back from the current retrieval pool or clearly indicates the candidate has reached the end of their feed.
- **Social profile or non-article noise in search results**: When upstream web retrieval returns person profile pages, generic directory homepages, or job-board search indexes instead of readable articles/reports, those non-article results are filtered out before composing the digest.
- **External news retrieval failure or timeout**: If upstream source retrieval fails when preparing a new digest, the candidate can still view their existing feed of previously generated editions alongside a clear notice that today's update could not be completed.
- **Unavailable or paywalled full text during chat discussion**: When a candidate initiates a chat discussion on an article whose full text cannot be fetched live within the turn's retrieval budget, Atlas gracefully falls back to the stored headline, publication metadata, excerpt, and pick note, and informs the candidate clearly if a deeper read of the full page was unavailable.

## Requirements _(mandatory)_

### Functional Requirements

**Interest Inference & Brief Formation**

- **FR-001**: The system MUST infer the candidate's current digest interest brief by combining their baseline career profile with their recent human-authored and assistant-authored chat conversation turns with Atlas (excluding system-injected context blocks such as job-card handoff payloads), giving priority to explicit shifts, questions, and curiosities expressed in recent chats while preserving baseline profile context.
- **FR-002**: The inferred interest brief MUST remain a revisable, natural-language representation of the candidate's direct targets and adjacent exploration angles; the system MUST NOT rely on hardcoded keyword lists, static industry taxonomies, or regex intent classifiers.
- **FR-003**: When both the candidate's baseline profile and chat history lack sufficient information to determine a coherent career or industry focus, the Account Manager MUST ask a clarifying question in chat rather than fabricating interests or serving unpersonalized news.
- **FR-004**: When a term or acronym in the candidate's profile or chat has plausible alternative meanings, the Account Manager MUST record the alternative readings as free-text alternate readings within the natural-language brief so retrieval covers them, and ask the candidate when the ambiguity materially changes the target domain.

**Digest Curation, Provenance & Trust**

- **FR-005**: Each daily digest edition MUST curate a mix of **direct matches** (articles directly addressing the candidate's target roles, companies, sectors, or active chat questions) and **adjacent articles** (neighboring trends, transferable domains, counter-perspectives, or macro developments relevant to their career and job search), rendered in a **single unified stream** without section dividers. Balancing direct vs. adjacent picks MAY use transient curation state during generation, but that classification MUST NEVER be persisted or rendered as a category or badge.
- **FR-006**: Every digest item MUST represent a real, verifiable web source and display its original headline, source publication/domain name, publication date (when available), a direct link to the source URL, and a faithful raw excerpt/snippet from the source.
- **FR-007**: Every digest item MUST include a brief, plain-language **curation provenance note** written from the Account Manager's perspective (1–2 sentences) explaining *why* the article was picked for this candidate. Every claim in the note referencing the candidate MUST trace to an actual profile attribute or a verifiable chat turn; when no specific chat turn applies, the note MUST frame the pick around the topic or adjacent career angle and MUST NEVER fabricate prior conversation history (e.g., never claiming "because you mentioned X" if the candidate did not). The note MUST state why the article was selected, not rewrite the article into coaching advice or interview takeaways.
- **FR-008**: The system MUST NOT assign, persist, or display rigid signal category labels (e.g., funding, layoffs, product launch, macro), direct/adjacent badges, or synthetic numeric/percentage relevance scores on any digest article.
- **FR-009**: The system MUST filter out non-article noise (such as individual social media/professional profile pages) and deduplicate articles by canonical URL both within a single edition and across a rolling 7-day window of all previously surfaced articles (both primary `articles` and `overflowArticles`) for that candidate.

**Feed Lifecycle & Navigation Surface**

- **FR-010**: The system MUST present the daily news digest in a dedicated, read-only sidebar navigation destination using `Digest` as the working label (and update the `Inbox` placeholder copy so it no longer claims digest alerts live in `Inbox`). The `Digest` view MUST operate as an append-only feed (newest first) that displays the last 72 hours of unduplicated primary articles above the fold, with a "See more" action at the bottom that paginates older archived unduplicated items down the stream (or reveals remaining unduplicated overflow items from the current retrieval pool on Day 1). Today's edition MUST be generated on-demand on the candidate's first visit of the calendar day (using a client-supplied `YYYY-MM-DD` `localDate` manually formatted from local calendar components and clamped on the server to within ±1 day of server UTC, with at most one `daily_initial` edition per `calendarDate`) with a clear loading state while the Account Manager curates the edition.
- **FR-011**: All mid-day digest refreshes or focus shifts MUST be triggered conversationally through Atlas in chat (subject to a reasonable per-day refresh cap to bound search/model usage); a mid-day refresh MUST prepend newly discovered unduplicated articles to the top of the feed rather than overwriting or hiding articles the candidate was already reading. The `Digest` view itself MUST remain strictly read-only with no manual refresh buttons, filter controls, or background scheduled cron jobs.
- **FR-012**: If generating a new digest edition fails due to an upstream retrieval or model error, the system MUST surface a clear, honest error message to the candidate and preserve read access to all previously generated items in the feed.

**Chat Integration ("Discuss with Atlas") & Untrusted Content Safety**

- **FR-013**: Every article in the daily digest MUST provide a direct 1-click interaction ("Discuss with Atlas") that ensures the right panel is docked in the standard split-screen layout alongside the center chat column and immediately starts a conversation turn with that specific article attached as context.
- **FR-014**: When a candidate initiates an article discussion in chat, the system MUST supply Atlas with the article's headline, source URL, publication metadata, available raw content/excerpt, and the Account Manager's original pick note so Atlas can engage in an informed, natural conversation without applying a rigid coaching synthesis template.
- **FR-015**: Insights, preferences, or follow-up directions expressed by the candidate while discussing an article in chat MUST become part of the conversation history used to infer future digest editions.
- **FR-016**: All external web content (article headlines, snippets, and fetched page text) passed into prompt contexts during digest curation or chat discussion MUST be isolated inside explicit untrusted-content delimiters so external article text cannot override system or Account Manager instructions.

### Key Entities

- **DailyDigestEdition**: An append-only batch of curated articles prepared for a candidate (either the primary daily edition or a chat-triggered refresh edition). Contains the generation timestamp, a brief natural-language summary of the inferred focus the Account Manager used for that batch, and the ordered list of newly surfaced digest articles.
- **DigestArticleItem**: A single curated source article within the digest feed. Contains the original headline, canonical URL, source publication name, publication date, raw source excerpt/snippet, and the Account Manager's brief "Why I picked this" provenance note. Carries no category tag, direct/adjacent badge, or numeric score.
- **InferredInterestContext**: The Account Manager's evolving understanding of the candidate's current focus, derived from their baseline profile and recent user/assistant chat turns. Captures primary roles/domains, active questions or skepticism from chat, adjacent exploration angles, and free-text alternate readings for ambiguous terms.
- **ArticleChatContext**: The contextual payload passed into an Atlas chat turn when a candidate clicks "Discuss with Atlas" on a digest article, linking the source metadata, untrusted-delimited raw text/excerpt, and the Account Manager's pick note to the conversation thread.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: **100%** of generated daily digest editions for candidates with a baseline profile and chat history contain both direct-match articles and adjacent-angle articles (unless direct matches are exhausted for a highly niche brief, in which case the edition leans on transparently noted adjacent picks or returns fewer items rather than noise), with every article linked to a live, verifiable source URL (validated by Exa index retrieval + `https?://` URL format validation; live HTTP `link_checker` scraping is reserved for ATS job postings only) and accompanied by a grounded Account Manager pick note that never fabricates chat history.
- **SC-002**: **Zero** rigid signal category labels, direct/adjacent badges, or synthetic numeric/percentage scores appear anywhere in the digest user interface or persisted article payloads, maintaining full compliance with ADR 009 (as amended).
- **SC-003**: Across a held-out evaluation suite of at least 5 varied candidate profile + multi-turn chat fixtures paired with frozen Exa candidate source fixtures (covering explicit topic shifts, skeptical macro questions, and ambiguous role acronyms), at least **80%** of inferred digest briefs and resulting article selections pass the explicit per-fixture pass/fail criteria for relevance, adjacency, provenance-grounding, and zero-silent-collision.
- **SC-004**: When a candidate clicks "Discuss with Atlas" on any digest article, the UI docks into split-screen mode and primes the chat handoff in **under 2 seconds**, and Atlas begins streaming an article-aware response within standard completion latency (falling back cleanly to the stored excerpt within the same budget if live full-text retrieval is slow or paywalled).
- **SC-005**: **Zero** duplicate canonical article URLs appear within the same digest edition or across any editions (including both primary `articles` and `overflowArticles`) generated within a rolling 7-day window for the same candidate (preferring a shorter edition or wider adjacency over repeating a URL when a niche topic's corpus is small).

## Assumptions

- **Single Front Door**: Consistent with ADR 009, the candidate steers their interests exclusively through natural conversation with Atlas and their existing career profile; no standalone filter builder, keyword chip manager, or category selector is introduced.
- **Digest Volume & Budgets**: A primary daily digest edition targets **5–6 primary picks** (`articles`), with up to **4 overflow picks** (`overflowArticles`) counted separately for Day-1 / tail "See more" pagination (or fewer when a niche topic has limited fresh sources), under a bounded Exa-only search query and token budget per edition.
- **Generation Trigger**: For a single-user personal deployment, the daily digest is generated on-demand on the candidate's first visit of the calendar day (if not already generated for that day) and refreshed only through conversation with Atlas in chat, avoiding both background cron jobs and manual refresh controls on the digest surface.
- **Deduplication & Feed Window**: The feed displays the last 72 hours of primary picks above the fold with "See more" pagination through older archived and overflow items, and deduplicates canonical URLs across a 7-day rolling lookback window covering both `articles` and `overflowArticles`.
- **Raw Source Fidelity**: Discussing an article with Atlas uses the article's raw text or excerpt rather than pre-digesting it through an automated "interview takeaways" coaching template.

## Out of Scope

- Per-article curation actions or state tracking (no read/unread status, no dismiss/hide buttons, no "Save to prep" action, no bookmark folders).
- Push notifications, email digests, or background scheduled cron sweeps.
- Cross-outlet story clustering (deduplication is strictly by canonical URL; two different publications covering the same industry event are treated as distinct sources).
- Any revival of the retired `AGY-204` signal lifecycle (`market_signals`, `market_telemetry`, confidence ratings, or pre-interview prompt stations).
