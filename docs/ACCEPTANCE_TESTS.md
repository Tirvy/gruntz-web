# Acceptance Tests

Items involving unresolved rules are blocked until source verification or an explicitly approved provisional interpretation. No rules items are currently blocked; product questions I-01–I-03 remain open.

## Setup
- [ ] Attacker deploys all 3 starting units, then Defender deploys all 3.
- [ ] Starting deployment may include any mix of legal units, including vehicles and aircraft.
- [ ] Starting units place only on unoccupied own Backline spaces (HQ included for ground; back-edge air for aircraft).
- [ ] Attacker takes the first turn of the game.

## Turn structure
- [ ] Exactly three actions per normal turn.
- [ ] Valid sequences are 1 Move then 2 Deploy, or 2 Move then 1 Deploy.
- [ ] Deploy cannot happen before all Move actions.
- [ ] Two Move actions may use same or different units when legal.
- [ ] A fourth action is rejected.
- [ ] Immediate victory ends the game and blocks further actions.
- [ ] When the current slot has no legal action of the required type, Skip action is the only allowed choice.
- [ ] Skip is rejected when a legal action of the required type still exists.
- [ ] Skip does not convert a Move slot into Deploy or the reverse.
- [ ] After three slots (performed or skipped), Control Point scoring runs and the turn ends.

## Movement and occupancy
- [ ] Grunt/Captain move one adjacent orthogonal or diagonal ground space.
- [ ] Tank moves at most two orthogonal spaces in a straight line.
- [ ] Truck moves at most three spaces in a straight line, orthogonal or diagonal.
- [ ] Inaccessible cells cannot be entered or crossed.
- [ ] Friendly units cannot be crossed or overlapped on the ground.
- [ ] A ground unit cannot end on an occupied space.
- [ ] Ground and air occupancy are separate.
- [ ] Aircraft can use only the 13 explicit paths supplied in `FLIGHT_PATHS`; grid adjacency never creates an edge.
- [ ] Every path endpoint corresponds to a defined air-space coordinate.
- [ ] Every `intersectedGroundTiles` coordinate lies on the corresponding path and references a valid ground tile.
- [ ] An aircraft may traverse a listed path in either direction in one Move action.

## Combat and destruction
- [ ] Grunt attacks eligible Grunt, Captain, and Truck targets by entering their space; that ends the Move action.
- [ ] Captain cannot attack.
- [ ] Fighter attacks Gruntz, Captains, Trucks, Fighters, and Bombers.
- [ ] Bomber attacks Tanks and Trucks, not aircraft.
- [ ] Ground units cannot move through enemies they cannot attack (includes all friendly units).
- [ ] Aircraft destroy every eligible enemy ground unit on `intersectedGroundTiles` along the chosen path and still finish on the destination air space.
- [ ] Aircraft may pass through friendly ground units and enemy ground units they cannot attack.
- [ ] Anti-Air blocks an entire path when its ground tile is in that path’s `intersectedGroundTiles`; the path cannot be used for movement or attack.
- [ ] Fighter destroys an enemy aircraft only by moving onto its air-space endpoint and may occupy that space.
- [ ] Bomber cannot enter an air space occupied by any aircraft.
- [ ] Destroyed Gruntz/Captains return to Reinforcements.
- [ ] Destroyed vehicles, their attachments, and aircraft are permanently removed.
- [ ] Destroying a vehicle does not restore its attachment to inventory.
- [ ] No unsupported active-attachment cap is enforced.

## Captain drag
- [ ] Captain movement detects adjacent friendly Gruntz, including diagonals.
- [ ] Each dragged Grunt moves one space in the same direction as the Captain when that destination is a legal Grunt move.
- [ ] Dragged Gruntz may attack by entering eligible enemy spaces.
- [ ] A Grunt that cannot legally move stays put.
- [ ] Drag resolution is implemented in a dedicated function.
- [ ] A Captain move is illegal if a friendly Grunt remains on the Captain’s destination.
- [ ] Drag cannot cause overlap onto inaccessible cells or illegal destinations.

## Deployment
- [ ] Deploy places exactly one unit from available reinforcements.
- [ ] Occupied spaces and Control Points reject direct deployment.
- [ ] Ground units deploy on own Backline spaces including own HQ.
- [ ] Aircraft deploy only on own back-edge air spaces: P1 `(2,0)/(4,0)/(6,0)`; P2 `(2,6)/(4,6)/(6,6)`.
- [ ] Flank air spaces reject aircraft deployment.
- [ ] Transport-based Grunt deployment is adjacent (including diagonally), friendly Transport, legal, unoccupied, and not on a Control Point; need not be Backline.
- [ ] Tank/Truck deployment requires choosing an available attachment (Cannon, Transport, or Anti-Air).
- [ ] A fourth aircraft deployment in the same game is rejected even if none remain on the board.
- [ ] Inventory and attachment availability use canonical data.

## Victory and map
- [ ] Only Gruntz and Captains score Control Points after Deploy actions.
- [ ] Two Control Points award one Victory Star; all three award two.
- [ ] Stars are cumulative and are not removed when Control Points are later vacated.
- [ ] Reaching 3 or more Stars wins immediately, including a jump from 2 to 4.
- [ ] Captain entering enemy HQ wins immediately; other units do not trigger HQ-capture victory.
- [ ] No turn limit is invented.
- [ ] Map parser requires 7 rows of 9 known tile codes.
- [ ] Exactly two HQ spaces and three Control Points.
- [ ] Flight paths reference valid air nodes and have no duplicate edges.
- [ ] Inaccessible cells cannot be deployed to or traversed.

## Online and hotseat
- [ ] Hotseat and online modes use the same engine.
- [ ] Server validates all online commands authoritatively.
- [ ] Client cannot act for opponent or declare victory locally.
- [ ] Invalid commands do not mutate state.
- [ ] Accepted commands update server state before broadcast.
- [ ] Reconnecting clients receive current authoritative state.
