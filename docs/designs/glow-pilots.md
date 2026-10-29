# Glow-Ring Pilots — Design Contract

**Design system:** Azure Minimalist (see `DESIGN.md`)
**Base mechanism:** Pure-CSS rotating conic-gradient ring (`.glow-ring` in `src/index.css`) — a registered `@property --angle` animated by `@keyframes rotate-angle`, clipped to a masked ring via `mask-composite: exclude`. The base class is a shared primitive; the pilots use scoped modifiers (`.glow-ring--chatbox`, `--hero`, `--gauge`). The original reference usage (WelcomeBackModal) was removed post-review.

## What the effect is

A thin, slowly rotating arc of brand color traced around the edge of a single element — a living-border "heartbeat" that signals state (streaming, high fit, elite fit) without any text, icon, or surface tinting. It is pure decoration; **content inside the glowing element must never be recolored, blurred, or obscured by the effect.**

## Governing guardrails (non-negotiable)

1. **ONE glow per screen.** The ring is a spotlight, not wallpaper. Never light two elements at once (see note on pilots 2+3 below).
2. **Decorative-only.** Glow never carries meaning on its own; it amplifies an existing state (spinner, score, interest toggle). Every glowing element must remain fully legible if the glow is stripped.
3. **Content never tinted.** The ring lives on the element's edge (pseudo-elements), outside the content box. No inner shadows, no color casts on text or icons, no opacity dips on children.
4. **Azure Minimalist restraint.** Follows DESIGN.md's "subtle interactions" principle — accent via border, not fill. If it reads as "neon", it's wrong.

## Pilot 1 — Chat composer (idle state)

**Target:** `src/client/components/ChatInterface.tsx`, the chat input container (`flex items-center gap-3 ... rounded-full px-2 py-2`, wrapping Plus/Mic/Send), `glow-ring glow-ring--chatbox` toggled via `!isStreaming`.

**Meaning:** "Atlas is listening / waiting for you" — a heartbeat around the user's own input while the composer sits idle. The ring yields while the LLM streams (deliberate inversion of the earlier "thinking" signal; per owner decision).

| Parameter | Spec |
|---|---|
| Ring thickness | **4px** (owner requested bolder than base) |
| Radius | **9999px** (matches the composer's `rounded-full` pill) |
| Arc | **~60°** of primary (`conic-gradient` 130deg→250deg) |
| Color | `var(--color-brand-primary)` (#2563eb light / #3b82f6 dark) |
| Rotation | **2s** linear infinite |
| Halo | **NO halo.** Composer can be < 300px wide at min panel width. Ring only. |
| Interaction state | Ring on idle (`!isStreaming`) only. Composer's own `padding: 8px` is preserved (`.glow-ring--chatbox` overrides base 3px) so layout never shifts. |

**Notes:** Send button stays solid black — the ring belongs to the composer, not the button. The `glow-ring--send`/`glow-ring--circle` variants were removed post-review as dead code; do not reintroduce.

## Shared rules

1. **Reduced-motion freeze.** Under `prefers-reduced-motion: reduce`, the rotation animation must be disabled — the ring renders as a **static arc** (or is removed entirely if a static partial arc looks broken at that element's size; static arc preferred). No pulsing, no speed-up, no new animations.
2. **Halo only on elements ≥ 300px.** The surviving pilot (chat composer) gets ring-only. A bloom must never be larger than the element carrying it. Rule of thumb: halo extent ≤ 10% of element size, never beyond 12px.
3. **Scale inverse.** The smaller the element, the thinner the ring and the slower the rotation — small elements read agitation at high speed. In practice: 1.5px @ 5s (40px button). If an element is smaller than 32px, no glow at all.
4. **Replace, don't stack.** Where the target currently uses `animate-pulse` / `animate-ping` / opacity fading for the state being upgraded (e.g., the disabled send button), the glow **replaces** that animation. Never render pulse + glow simultaneously. Verify no existing keyframe animates the same element.
5. **Radius modifier must match.** `border-radius` on the glow pseudo-elements = the target element's own corner radius (9999px for circles, 12px for the card). Never the base class's default 24px unless the target is 24px.
6. **Single source of animation.** One `rotate-angle` animation per glowing element; shared keyframes and `@property` live in `index.css`. Per-pilot tuning (thickness, arc, duration, halo) belongs in a scoped class or CSS variables — do not edit the shared `.glow-ring` base.
7. **No layout shift.** The ring is absolutely positioned and `pointer-events: none`. Adding/removing the glow must not change element dimensions, padding, or hit area.

## "Done when" checklist (visual review)

The reviewer verifies:

- [ ] Ring thickness, radius, arc, color, and rotation duration match the spec table exactly (measure in devtools, not by eye).
- [ ] Only the one intended element glows — no sibling, no page, no second element lit (scan the whole viewport).
- [ ] Text contrast intact: all copy inside/adjacent to the glowing element still passes 4.5:1 (WCAG AA) — no tinting, no backdrop blur over text, no opacity reduction on content.
- [ ] Content never tinted: children (Phone icon, FIT number, card body) render exactly as they do without the glow.
- [ ] Reduced-motion: with `prefers-reduced-motion: reduce` emulated, rotation stops and nothing else animates in its place.
- [ ] Existing behavior preserved: send button still disables/enables with `isStreaming`; hover/focus states unchanged.
- [ ] No layout shift, no hit-area change, no double animation (pulse/ping gone or untouched where not replaced).
- [ ] Pilot 1: idle ring is clearly visible around the composer but does not light the attachment/voice buttons; ring absent while streaming.
