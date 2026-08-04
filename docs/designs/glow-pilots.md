# Glow-Ring Pilots — Design Contract

**Design system:** Azure Minimalist (see `DESIGN.md`)
**Base mechanism:** Pure-CSS rotating conic-gradient ring (`.glow-ring` in `src/index.css`) — a registered `@property --angle` animated by `@keyframes rotate-angle`, clipped to a masked ring via `mask-composite: exclude`. Reference usage: `src/components/WelcomeBackModal.tsx`.

## What the effect is

A thin, slowly rotating arc of brand color traced around the edge of a single element — a living-border "heartbeat" that signals state (streaming, high fit, elite fit) without any text, icon, or surface tinting. It is pure decoration; **content inside the glowing element must never be recolored, blurred, or obscured by the effect.**

## Governing guardrails (non-negotiable)

1. **ONE glow per screen.** The ring is a spotlight, not wallpaper. Never light two elements at once (see note on pilots 2+3 below).
2. **Decorative-only.** Glow never carries meaning on its own; it amplifies an existing state (spinner, score, interest toggle). Every glowing element must remain fully legible if the glow is stripped.
3. **Content never tinted.** The ring lives on the element's edge (pseudo-elements), outside the content box. No inner shadows, no color casts on text or icons, no opacity dips on children.
4. **Azure Minimalist restraint.** Follows DESIGN.md's "subtle interactions" principle — accent via border, not fill. If it reads as "neon", it's wrong.

## Pilot 1 — Chat send button (streaming state)

**Target:** `src/components/ChatInterface.tsx`, send button (~line 162), `w-10 h-10 rounded-full` circle, `disabled` while `isStreaming`.

**Meaning:** "Atlas is on it" — a heartbeat that replaces the current dead disabled-grey (button currently degrades to `disabled:opacity-50` black). The button must stay visible and clearly active-feeling during streaming, and snap back to solid black the moment streaming ends.

| Parameter | Spec |
|---|---|
| Ring thickness | **1.5px** |
| Radius | **9999px** (perfect circle, matches button's `rounded-full`) |
| Arc | **~45°** of primary blue (`conic-gradient` transparent stop gap, equivalent to widening the transparent window from the base 55°+55°) |
| Color | **#2563eb** (`--color-brand-primary`) |
| Rotation | **5s** linear infinite (slower than base 4s — small element, patient rhythm) |
| Halo | **NO halo.** Button is 40px — halo would bloom into the input row. Ring only. |
| Interaction state | Ring on `disabled` (streaming) only. Hover/active states unchanged when enabled. Focus ring (`focus-visible`) unaffected and takes precedence visually. |

**Notes:** Radius modifier must match the target element's corner radius — 9999px for the fully-rounded button. The ring sits on the 40px button; at 1.5px it must not visibly thicken the hit area or clip the Phone icon (icon is `size={16}` fill white — unchanged).

## Pilot 2 — Curated Match hero card

**Target:** `src/components/Recruiters.tsx`, primary match card `section` (col-span-8), `rounded-xl` (12px), currently `border border-brand-outline-variant` with a soft corner blur blob in the top-right.

**Meaning:** Quiet confidence — "this is your match." The top match gets a calm, slow seal of approval. Presence, not urgency.

| Parameter | Spec |
|---|---|
| Ring thickness | **2px** (base class default) |
| Radius | **12px** — must exactly match the card's `rounded-xl`; do not use the base class's default 24px |
| Arc | **~40°** of primary blue |
| Color | **#2563eb** (`--color-brand-primary`) |
| Rotation | **6–8s** linear infinite (slowest of the three — a large surface moves slowly) |
| Halo | **Tamed halo, allowed.** `inset: -6px`, `blur(8px)`, `opacity ≤ 0.25`. The base class halo (`-10px / 10px / 0.45`) is too hot for this surface — must be tamed. |
| Interaction state | Ring is static on the card (always on while the card is displayed). It does not react to hover; the existing button hover states carry interaction feedback. |

**Notes:** The card is `overflow-hidden` — the halo must be sized to sit *inside* the visual boundary or extend only via the wrapper approach used in WelcomeBackModal (glow wrapper outside the clipped card). If halo clipping occurs, wrap the card rather than weakening the blur. The existing `blur-3xl` decorative blob stays; the glow must not visually merge with it (keep blob opacity at its current value).

## Pilot 3 — ScoreGauge elite-fit ring

**Target:** `src/components/Recruiters.tsx`, `ScoreGauge` (memoized, ~line 31), a `w-16 h-16` (64px) circle with the SVG progress arc + FIT score label.

**Meaning:** Micro-celebration of fit — the score ring earns its glow when the fit is genuinely excellent.

| Parameter | Spec |
|---|---|
| Ring thickness | **1.5px** |
| Radius | **9999px** at 64px diameter (matches the gauge's `rounded-full`) |
| Arc | **~50°** (most generous of the three — celebration reads open) |
| Rotation | **4s** linear infinite (base speed; small circle, livelier beat) |
| Halo | **Tiny optional halo:** `inset: -4px`, `blur(6px)`, `opacity 0.3`. Max footprint — must not reach past the gauge's own 64px+8px and never overlap the adjacent title text column. |
| **COLOR RULE** | **`#0d9488` (tertiary) when the match is `isInterested`; `#2563eb` (primary) when `matchScore ≥ 90`.** Priority: interested wins over ≥90 when both are true (tertiary is the stronger signal — commitment). No glow otherwise. |
| Interaction state | Glow appears/reacts when `isInterested` toggles; secondary SVG stroke stays `--color-brand-secondary` unchanged. |

**Notes:** The gauge already has a static SVG progress ring and a `border-brand-outline-variant` circle — the glow is **added around the existing circle**, not replacing either. The center FIT number (`text-brand-on-surface`) must remain crisp; no backdrop blur behind the number. `ScoreGauge` is memoized — the glow class/condition must be a stable prop-driven expression so memoization isn't defeated (recompute only when `score`/`isInterested` change).

## Shared rules (all three pilots)

1. **Reduced-motion freeze.** Under `prefers-reduced-motion: reduce`, the rotation animation must be disabled — the ring renders as a **static arc** (or is removed entirely if a static partial arc looks broken at that element's size; static arc preferred). No pulsing, no speed-up, no new animations.
2. **Halo only on elements ≥ 300px.** Halo is permitted on Pilot 2 (card) only. Pilots 1 (40px) and 3 (64px) get ring-only or a tiny halo (Pilot 3) — never a bloom larger than the element itself. Rule of thumb: halo extent ≤ 10% of element size, never beyond 12px.
3. **Scale inverse.** The smaller the element, the thinner the ring and the slower the rotation — small elements read agitation at high speed. In practice: 1.5px @ 5s (40px button), 2px @ 6–8s (large card), 1.5px @ 4s (64px gauge — small element, but the base beat is acceptable because the arc is widest). If an element is smaller than 32px, no glow at all.
4. **Replace, don't stack.** Where the target currently uses `animate-pulse` / `animate-ping` / opacity fading for the state being upgraded (e.g., the disabled send button), the glow **replaces** that animation. Never render pulse + glow simultaneously. Verify no existing keyframe animates the same element.
5. **Radius modifier must match.** `border-radius` on the glow pseudo-elements = the target element's own corner radius (9999px for circles, 12px for the card). Never the base class's default 24px unless the target is 24px.
6. **Single source of animation.** One `rotate-angle` animation per glowing element; shared keyframes and `@property` live in `index.css`. Per-pilot tuning (thickness, arc, duration, halo) belongs in a scoped class or CSS variables — do not edit the shared `.glow-ring` base.
7. **No layout shift.** The ring is absolutely positioned and `pointer-events: none`. Adding/removing the glow must not change element dimensions, padding, or hit area.

## "Done when" checklist (visual review)

For **each** pilot, the reviewer verifies:

- [ ] Ring thickness, radius, arc, color, and rotation duration match the spec table exactly (measure in devtools, not by eye).
- [ ] Only the one intended element glows — no sibling, no page, no second element lit (scan the whole viewport).
- [ ] Text contrast intact: all copy inside/adjacent to the glowing element still passes 4.5:1 (WCAG AA) — no tinting, no backdrop blur over text, no opacity reduction on content.
- [ ] Content never tinted: children (Phone icon, FIT number, card body) render exactly as they do without the glow.
- [ ] Reduced-motion: with `prefers-reduced-motion: reduce` emulated, rotation stops and nothing else animates in its place.
- [ ] Existing behavior preserved: send button still disables/enables with `isStreaming`; ScoreGauge still animates its SVG progress on mount; hover/focus states unchanged.
- [ ] No layout shift, no hit-area change, no double animation (pulse/ping gone or untouched where not replaced).
- [ ] Pilot 1: streaming ring is clearly visible against the white input row but does not light the attachment/voice buttons.
- [ ] Pilot 2: halo is tamed (≤0.25 opacity) and doesn't merge with the corner blob or clip at the card's `overflow-hidden`.
- [ ] Pilot 3: color switches correctly — tertiary when `isInterested`, primary when `score ≥ 90`, both → tertiary; neither → no glow.

## Co-location note — Pilots 2 & 3 share the Recruiters screen

Pilots 2 (hero card) and 3 (ScoreGauge) live on the same screen and will both be visible during a demo. This is **tolerated for the demo** (two glows on one screen is a deliberate exception to the one-glow rule, reviewed at pilot time), but each glow must be **independently separable**: a single flag/class per pilot so either can be disabled without touching the other, and each must still satisfy every spec above in isolation. If both are lit, the card ring (2px, slow) and gauge ring (1.5px, 4s) must read as different rhythms — same color when both primary; if they visually collide, the gauge is the one that yields.
