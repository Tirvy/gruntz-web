# Rulebook Audit

**Status:** Audited against `docs/Gruntz_rulebook_v14.pdf` (2026-10-19). Specs in `GAME_RULES.md` and `MAP_SPEC.md` are the working authority for implementation.

## Corrections from earlier draft specs
1. **Attachment lifecycle:** Vehicle and attached equipment are permanently removed together. Attachments do not return to Reinforcements.
2. **Unsupported active attachment cap:** There is no “maximum two active attachments of each type.” Inventory counts alone limit attachments in play.
3. **Control Point scoring:** Only Gruntz and Captains score. Stars are awarded after Deploy actions, are cumulative, and are not lost later.
4. **HQ capture:** Only a Captain entering the enemy HQ triggers immediate victory.
5. **Map semantics:** `x` is an inaccessible cell inside the rectangular map, not out-of-bounds. The 9×7 matrix matches the v14 artwork.
6. **Aircraft combat:** Earlier drafts incorrectly treated air attacks like ground attacks (stop at first eligible target) and left path direction, action cost, pass-through, and Anti-Air open. Confirmed: one bidirectional path per Move; destroy every eligible ground unit along `intersectedGroundTiles`; pass through non-targets; Anti-Air blocks the entire path; air-vs-air only at the destination endpoint.
7. **Aircraft pool:** Shared 3 deployments per player per game (choose Fighter or Bomber at deploy). Destruction does not free a slot. The “(3)” on both cards is that shared pool.
8. **Setup:** Attacker deploys all 3 units first, then Defender; Attacker takes the first turn. Friendly HQ is Backline for ground deployment. Setup is Backline-only; the Transport-adjacent Grunt exception applies only during normal Deploy actions (R-13).
9. **Backline air spaces:** Only the three back-edge clouds per player are deployable (product decision). Flank clouds remain flight endpoints only.
10. **Captain drag:** Adjacent friendly Gruntz move one space in the same direction if legal; they may attack; blocked Gruntz stay. A Captain may step onto a friendly Grunt when that Grunt is dragged out of the destination; if the Grunt is blocked, the move is illegal (R-14). Keep resolution in a dedicated function.

## Rules confirmed by v14
- Two players: Attacker and Defender.
- Three actions: 1 Move + 2 Deploy or 2 Move + 1 Deploy; all Moves before Deploys.
- Grunt/Captain move one adjacent ground space, orthogonal or diagonal.
- Tank moves up to two orthogonal spaces in a straight line; Truck up to three straight spaces orthogonal or diagonal.
- Ground attacks occur by moving into an eligible enemy space and end that Move action.
- Fighter and Bomber target lists as on the unit cards.
- Anti-Air blocks enemy aircraft on paths through its space.
- Gruntz and Captains return to Reinforcements when destroyed; vehicles (with attachments) and aircraft are permanently removed.
- Cannon attacks all enemy ground units; Transport enables adjacent Grunt deployment; any attachment may go on Tank or Truck.
- 13 flight paths connecting 10 air spaces; geometry in `MAP_SPEC.md` / `FLIGHT_PATHS`.

## Remaining gaps
- None for v1 rules or product scope. I-01–I-03 are resolved as digital product decisions below.

## Digital product decisions (not in the printed rulebook)
- **R-12 Skip action:** If the current Move or Deploy slot has no legal action of that type, the player may only choose Skip action. Skip is not available when a legal action exists.
- **R-13 Setup deployment:** Initial setup is Backline-only, including the friendly HQ. The Transport-adjacent Grunt exception applies only during normal Deploy actions, never before the first turn.
- **R-14 Captain step-onto Grunt:** A Captain may move onto a friendly Grunt’s space if the drag moves or attacks with that Grunt one space in the same direction; the Captain occupies the old Grunt space. A blocked Grunt makes the move illegal.
- **Turn pattern choice:** At the start of each play turn the active player chooses `1 Move + 2 Deploy` or `2 Move + 1 Deploy` before the first action slot.
- **I-01:** No spectators; reconnect with per-seat secret and state snapshot; rematch starts a new game in the same room.
- **I-02:** In-memory rooms only; server restart ends active games.
- **I-03:** No turn timer.

## Implementation policy
Do not resolve remaining open questions by guessing. Record decisions in `OPEN_QUESTIONS.md`. Temporary prototype interpretations must be labeled provisional, isolated in configuration or dedicated functions, and covered by tests that can be updated later.
