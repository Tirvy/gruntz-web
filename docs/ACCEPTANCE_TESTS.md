# Acceptance Tests

Items involving unresolved rules are blocked until source verification or an explicitly approved provisional interpretation.

## Turn structure
- [ ] Exactly three actions per normal turn.
- [ ] Valid sequences are 1 Move then 2 Deploy, or 2 Move then 1 Deploy.
- [ ] Deploy cannot happen before all Move actions.
- [ ] Two Move actions may use same or different units when legal.
- [ ] A fourth action is rejected.
- [ ] Immediate victory ends the game and blocks further actions.

## Movement and occupancy
- [ ] Grunt/Captain move one adjacent orthogonal or diagonal ground space.
- [ ] Tank moves at most two orthogonal spaces in a straight line.
- [ ] Truck moves at most three spaces in a straight line, orthogonal or diagonal.
- [ ] Inaccessible cells cannot be entered or crossed.
- [ ] Friendly units cannot be crossed or overlapped.
- [ ] A unit cannot end on an occupied space.
- [ ] Ground and air occupancy are separate.
- [ ] Aircraft can use only the 13 explicit paths supplied in `FLIGHT_PATHS`; grid adjacency never creates an edge.
- [ ] Every path endpoint corresponds to a defined air-space coordinate.
- [ ] Every `intersectedGroundTiles` coordinate lies on the corresponding path and references a valid ground tile.
- [ ] Reversing a path is allowed only if bidirectionality is confirmed in the rules.

## Combat and destruction
- [ ] Grunt attacks eligible Grunt, Captain, and Truck targets.
- [ ] Captain cannot attack.
- [ ] Fighter attacks only its confirmed target list.
- [ ] Bomber attacks Tanks and Trucks, not aircraft.
- [ ] Encountering an eligible target destroys it and ends the Move action as defined by the confirmed rules.
- [ ] Units cannot move through enemies they cannot attack.
- [ ] Anti-Air blocks paths according to the confirmed interpretation of `intersectedGroundTiles` and any confirmed endpoint exceptions.
- [ ] Destroyed Gruntz/Captains return to Reinforcements.
- [ ] Destroyed vehicles, their attachments, and aircraft are permanently removed.
- [ ] Destroying a vehicle does not restore its attachment to inventory.
- [ ] No unsupported active-attachment cap is enforced.

## Captain drag
- [ ] Captain movement detects adjacent friendly Gruntz, including diagonals.
- [ ] Drag resolution is implemented in a dedicated function.
- [ ] Blocked-path and drag-attack tests remain pending until confirmed.
- [ ] Drag cannot cause overlap or movement onto inaccessible cells.

## Deployment
- [ ] Deploy places exactly one unit from available reinforcements.
- [ ] Occupied spaces and Control Points reject direct deployment.
- [ ] Ground units deploy only on confirmed own Backline/HQ spaces.
- [ ] Aircraft deploy only on their own confirmed Backline Air Spaces.
- [ ] Transport-based Grunt deployment is adjacent, friendly, legal, and not on a Control Point.
- [ ] Tank/Truck deployment requires a source-confirmed attachment choice.
- [ ] Inventory and attachment compatibility use canonical data.
- [ ] Aircraft deployment allowance is separate from on-board count until clarified.

## Victory and map
- [ ] Only Gruntz and Captains score Control Points.
- [ ] Two Control Points award one Victory Star; all three award two at end of turn.
- [ ] Three Victory Stars wins.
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
