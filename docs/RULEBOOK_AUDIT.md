# Rulebook Audit

**Status:** Working audit based on the supplied draft and the available rulebook summary. Verify source pages and board artwork before release.

## Corrections
1. **Attachment lifecycle:** The draft incorrectly returned attachments to the available pool when their vehicle was destroyed. Correct behavior: vehicle and attached equipment are permanently removed together.
2. **Unsupported active attachment cap:** The draft's maximum of two active attachments of each type is not supported by the available source. Physical inventory counts do not prove a simultaneous active cap. Remove the cap unless a specific rulebook passage confirms it.
3. **Control Point scoring:** Only Gruntz and Captains score Control Points.
4. **HQ capture:** Only a Captain entering the enemy HQ triggers immediate victory.
5. **Map semantics:** `x` is an inaccessible cell inside the rectangular map, not an out-of-bounds coordinate.
6. **Flight paths:** the user has supplied an explicit `FLIGHT_PATHS` array with 13 paths, 10 endpoint coordinates, and per-path `intersectedGroundTiles`. This fills the missing path-geometry data in the draft. Directionality, action cost, target ordering, and Anti-Air blocking semantics still need confirmation.

## Rules that broadly align with the supplied summary
- Two players: Attacker and Defender.
- Three actions: either 1 Move + 2 Deploy or 2 Move + 1 Deploy; all Move actions before Deploy actions.
- Grunt/Captain move one adjacent ground space, orthogonal or diagonal.
- Tank moves up to two orthogonal spaces in a straight line; Truck up to three straight spaces orthogonal or diagonal.
- Ground attacks occur by moving into an eligible enemy space.
- Fighter and Bomber have different target lists.
- Anti-Air blocks enemy aircraft movement on affected paths.
- Gruntz and Captains return to Reinforcements when destroyed; vehicles and aircraft are permanently removed.

## Unresolved questions
- Captain drag: blocked paths, destination selection, and exact dragged-Grunt attack conditions.
- Aircraft: whether each path is bidirectional and costs one Move action; target ordering/interception; passing targets that cannot be attacked; and aircraft-vs-aircraft interactions.
- Anti-Air: does it block a node, edge, or path crossing?
- Aircraft cap: total deployments per game or simultaneous aircraft; whether destruction frees allowance.
- Initial setup: three starting units each and Attacker deploys first, as stated in an earlier summary, needs verification.
- Attachment compatibility: which attachment types fit which vehicles.
- Exact scoring timing and definition of “holding” a Control Point.
- Whether a turn limit or additional draw condition exists.
- Exact 9×7 board geometry; verify that the supplied 13 flight paths are complete and match the board artwork.
- Unit and attachment inventory counts.

## Implementation policy
Do not resolve open questions by guessing. Record decisions in `OPEN_QUESTIONS.md`. Temporary prototype interpretations must be labeled provisional, isolated in configuration or dedicated functions, and covered by tests that can be updated later. Add rulebook page/section or board-image references when verified.
