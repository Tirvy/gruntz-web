# Acceptance Tests

Items involving unresolved rules are blocked until source verification or an explicitly approved provisional interpretation. No rules or product items are currently blocked; I-01–I-03 are resolved.

Covered by Vitest (`packages/game-data`, `packages/game-engine`) unless noted. Online items covered by server + Playwright where marked.

## Setup
- [x] Attacker deploys all 3 starting units, then Defender deploys all 3.
- [x] Starting deployment may include any mix of legal units, including vehicles and aircraft.
- [x] Starting units place only on unoccupied own Backline spaces (HQ included for ground; back-edge air for aircraft).
- [x] Attacker takes the first turn of the game.

## Turn structure
- [x] Exactly three actions per normal turn.
- [x] Valid sequences are 1 Move then 2 Deploy, or 2 Move then 1 Deploy.
- [x] Deploy cannot happen before all Move actions.
- [x] Two Move actions may use same or different units when legal.
- [x] A fourth action is rejected.
- [x] Immediate victory ends the game and blocks further actions.
- [x] When the current slot has no legal action of the required type, Skip action is the only allowed choice.
- [x] Skip is rejected when a legal action of the required type still exists.
- [x] Skip does not convert a Move slot into Deploy or the reverse.
- [x] After three slots (performed or skipped), Control Point scoring runs and the turn ends.

## Movement and occupancy
- [x] Grunt/Captain move one adjacent orthogonal or diagonal ground space.
- [x] Tank moves at most two orthogonal spaces in a straight line.
- [x] Truck moves at most three spaces in a straight line, orthogonal or diagonal.
- [x] Inaccessible cells cannot be entered or crossed.
- [x] Friendly units cannot be crossed or overlapped on the ground.
- [x] A ground unit cannot end on an occupied space.
- [x] Ground and air occupancy are separate.
- [x] Aircraft can use only the 13 explicit paths supplied in `FLIGHT_PATHS`; grid adjacency never creates an edge.
- [x] Every path endpoint corresponds to a defined air-space coordinate.
- [x] Every `intersectedGroundTiles` coordinate lies on the corresponding path and references a valid ground tile.
- [x] An aircraft may traverse a listed path in either direction in one Move action.

## Combat and destruction
- [x] Grunt attacks eligible Grunt, Captain, and Truck targets by entering their space; that ends the Move action.
- [x] Captain cannot attack.
- [ ] Fighter attacks Gruntz, Captains, Trucks, Fighters, and Bombers.
- [ ] Bomber attacks Tanks and Trucks, not aircraft.
- [x] Ground units cannot move through enemies they cannot attack (includes all friendly units).
- [ ] Aircraft destroy every eligible enemy ground unit on `intersectedGroundTiles` along the chosen path and still finish on the destination air space.
- [ ] Aircraft may pass through friendly ground units and enemy ground units they cannot attack.
- [x] Anti-Air blocks an entire path when its ground tile is in that path’s `intersectedGroundTiles`; the path cannot be used for movement or attack.
- [ ] Fighter destroys an enemy aircraft only by moving onto its air-space endpoint and may occupy that space.
- [ ] Bomber cannot enter an air space occupied by any aircraft.
- [x] Destroyed Gruntz/Captains return to Reinforcements.
- [x] Destroyed vehicles, their attachments, and aircraft are permanently removed.
- [x] Destroying a vehicle does not restore its attachment to inventory.
- [x] No unsupported active-attachment cap is enforced.

## Captain drag
- [x] Captain movement detects adjacent friendly Gruntz, including diagonals.
- [x] Each dragged Grunt moves one space in the same direction as the Captain when that destination is a legal Grunt move.
- [ ] Dragged Gruntz may attack by entering eligible enemy spaces.
- [x] A Grunt that cannot legally move stays put.
- [x] Drag resolution is implemented in a dedicated function.
- [x] A Captain move is illegal if a friendly Grunt remains on the Captain’s destination.
- [x] A Captain may move onto a friendly Grunt’s space when that Grunt is dragged forward; the Captain occupies the Grunt’s old space.
- [x] A Captain may move onto a friendly Grunt’s space when the dragged Grunt attacks an eligible enemy in the same direction.
- [x] A Captain cannot step onto a friendly Grunt when another friendly Grunt blocks that Grunt’s drag.
- [x] Drag cannot cause overlap onto inaccessible cells or illegal destinations.

## Deployment
- [x] Deploy places exactly one unit from available reinforcements.
- [x] Occupied spaces and Control Points reject direct deployment.
- [x] Ground units deploy on own Backline spaces including own HQ.
- [x] Aircraft deploy only on own back-edge air spaces: P1 `(2,0)/(4,0)/(6,0)`; P2 `(2,6)/(4,6)/(6,6)`.
- [x] Flank air spaces reject aircraft deployment.
- [x] Transport-based Grunt deployment is adjacent (including diagonally), friendly Transport, legal, unoccupied, and not on a Control Point; need not be Backline.
- [x] Transport-based Grunt deployment is available during initial setup, not only on the Backline spawn line.
- [x] Tank/Truck deployment requires choosing an available attachment (Cannon, Transport, or Anti-Air).
- [x] A fourth aircraft deployment in the same game is rejected even if none remain on the board.
- [x] Inventory and attachment availability use canonical data.

## Victory and map
- [x] Only Gruntz and Captains score Control Points after Deploy actions.
- [x] Two Control Points award one Victory Star; all three award two.
- [ ] Stars are cumulative and are not removed when Control Points are later vacated.
- [ ] Reaching 3 or more Stars wins immediately, including a jump from 2 to 4.
- [x] Captain entering enemy HQ wins immediately; other units do not trigger HQ-capture victory.
- [x] No turn limit is invented.
- [x] Map parser requires 7 rows of 9 known tile codes.
- [x] Exactly two HQ spaces and three Control Points.
- [x] Flight paths reference valid air nodes and have no duplicate edges.
- [x] Inaccessible cells cannot be deployed to or traversed.

## Online and hotseat
- [x] Hotseat and online modes use the same engine.
- [x] Server validates all online commands authoritatively.
- [x] Client cannot act for opponent or declare victory locally.
- [x] Invalid commands do not mutate state.
- [x] Accepted commands update server state before broadcast.
- [x] Reconnecting clients receive current authoritative state.

## Computer opponent
- [x] `legalCommands` lists only commands that `applyCommand` accepts.
- [x] Computer chooses only legal commands; never invents rules or draw agreement.
- [x] Local vs-computer: human can play Attacker; after three setup deploys, computer finishes Defender setup and pattern choice appears.
- [x] Online: empty seat can be filled by a server-controlled computer; humans cannot submit for that seat.
- [x] Four opening strategies (Captain Blitz, Control Sweep, Armored Push, Air Superiority) each deploy their planned setup and preferred first-turn pattern.
- [x] Armored Push deploys its Grunt forward through the Transport during setup instead of leaving it on the Backline.
- [x] Local lobby offers an opening selector with Adaptive as the default and Random as a variety option; online computer plans are refreshed on rematch.
- [x] Deterministic AI-vs-AI self-play games use only legal commands and never request a draw or rematch.
- [x] The AI takes immediate wins, blocks an open HQ, escapes a hanging Captain, captures a reachable enemy Captain, and contests free Control Points.
- [x] Seeded self-play duels are symmetric: identical profiles score exactly 50% across side and opening swaps.
- [x] The Defender reads the Attacker's setup and starts its self-play-derived counter-plan, persisting that plan after setup.
- [x] The seeded matchup matrix derives Control Sweep as the best or tied-best Defender plan against every Attacker opening.
- [x] The self-play arena and tuning CLI are runnable without changing engine or authority rules.
