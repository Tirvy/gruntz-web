# Gruntz Digital Rules Specification

**Status:** Confirmed against `docs/Gruntz_rulebook_v14.pdf` (panels cited as pg. 2–8). Skip-action when no legal action exists is an explicit digital product decision (R-12).

## Players and victory
- Two sides: Attacker (P1) and Defender (P2).
- A player wins immediately when their Captain enters the opponent's HQ.
- After Deploy actions, holding two of three Control Points with Gruntz and/or Captain earns 1 Victory Star; holding all three earns 2. Stars are cumulative and are not lost later. Reaching 3 or more Stars wins immediately (including jumping from 2 to 4).
- Only Gruntz and Captains hold Control Points for scoring. All units may occupy and move through Control Points and HQ spaces.
- Mutual draw by agreement is a digital-only feature; the rulebook has no draw rule.
- There is no turn limit. The cover “20'” is a play-time estimate, not a rules constraint.

## Board and occupancy
- Ground spaces hold at most one ground unit; air spaces hold at most one aircraft.
- Inaccessible cells cannot be entered, crossed, or used for deployment.
- Aircraft use the explicit flight-path graph in `MAP_SPEC.md`. Never infer flight paths from grid adjacency.

## Setup
1. Place the map with an HQ in front of each player. In the digital orientation, Attacker (P1) is the top / `h` side; Defender (P2) is the bottom / `q` side.
2. Place the 5 Victory Stars next to the map.
3. Each player gathers their pieces as Reinforcements.
4. Choose Attacker and Defender (randomly or by declaration).
5. Each player deploys 3 units from Reinforcements. The Attacker deploys all 3 first, then the Defender deploys all 3. Any mix is legal, including vehicles and aircraft. Placement follows the Deploy rules below, but during setup ground units must deploy on unoccupied Backline spaces (including the friendly HQ). The Transport-adjacent Grunt exception applies only during normal Deploy actions, not initial setup (R-13).
6. The Attacker takes the first turn of the game.

## Turn structure
**Setup phase** (before normal turns): Attacker deploys all 3 starting units, then Defender deploys all 3. Setup deployments do not use Move/Deploy action slots and do not award Victory Stars.

**Normal turn:** At the start of each play turn the active player chooses one of two sequences:
1. 1 Move, then 2 Deploy; or
2. 2 Move, then 1 Deploy.

That choice fixes the three action slots for the turn. All Move slots come before Deploy slots. Each Move action selects one unit; two Move actions may use the same or different units. An immediate win ends the game even if slots remain.

**Skip action (digital decision R-12):** If the player has no legal action of the type required for the current slot (Move or Deploy), their only option for that slot is **Skip action**. Skip is not available when a legal action of that type exists. Skip does not change the slot type or allow substituting Deploy for Move (or the reverse). After all three slots are resolved (performed or skipped), score Control Points, then the opponent starts the next turn.

## Ground movement and combat
These rules apply to all units except aircraft.

- **Grunt:** one adjacent ground space, orthogonal or diagonal. Attacks Gruntz, Captains, and Trucks.
- **Captain:** one adjacent ground space, orthogonal or diagonal. Cannot attack; may hold Control Points; captures enemy HQ; drags adjacent friendly Gruntz (see Captain drag).
- **Tank:** up to two spaces orthogonally in a straight line. Vulnerable only to Bombers and Cannon vehicles.
- **Truck:** up to three spaces in a straight line, orthogonal or diagonal. Vulnerable to Gruntz, Cannon vehicles, Fighters, and Bombers.
- Only one ground unit occupies each space.
- When a ground unit moves into a space with an enemy unit it can attack, destroy that enemy. Attacking ends that Move action; another Move action is required to move and attack again in the same turn.
- Ground units cannot move into or through spaces with units they cannot attack, which includes all friendly units. Exception: a Captain may move onto a friendly Grunt when the Captain drag moves that Grunt out of the destination (R-14).
- A unit cannot move into or through inaccessible cells.

## Captain drag
When a Captain moves one space, every adjacent friendly Grunt (including diagonally adjacent) must move with it if possible: each such Grunt moves one space in the **same direction** as the Captain, provided that destination is a legal Grunt move. Dragged Gruntz may attack by entering a space with an eligible enemy (Grunt, Captain, or Truck). A Grunt that cannot legally move stays put. Drag is part of the Captain’s single Move action.

**Captain stepping onto a Grunt (R-14):** The Captain may move onto a friendly Grunt’s space if that Grunt can move or attack one space in the same direction as part of the drag; the Captain then occupies the Grunt’s old space. If the Grunt cannot move or attack (for example, another friendly Grunt blocks it), the Captain move is illegal. If a friendly Grunt remains on the Captain’s destination, the move is illegal. Keep drag resolution in a dedicated rules function.

## Air movement and combat
Aircraft follow these rules instead of ground movement (pg. 8).

- Aircraft always occupy air spaces and move along flight paths connecting them. Only one aircraft occupies each air space.
- One Move action moves an aircraft along **one** listed flight path to a connected air-space endpoint. Paths are bidirectional; do not invent extra edges from grid adjacency.
- While moving along a path, an aircraft may pass through any number of friendly ground units and enemy ground units it cannot attack. Destroy **each** enemy ground unit the aircraft moves through that it can attack. The move still ends on the destination air space.
- An aircraft cannot move or attack along any flight path that passes through an enemy Anti-Air vehicle. Anti-Air blocks the entire path; it does not shoot aircraft down, and nothing on a blocked path is destroyed by the attempted flyover. Blocking is determined by the Anti-Air vehicle’s ground coordinate appearing in that path’s `intersectedGroundTiles`.
- If an aircraft moves to an air space with an enemy aircraft it can attack, destroy that enemy aircraft and occupy the space. Fighters can attack Fighters and Bombers. Bombers cannot attack aircraft and therefore cannot enter an air space occupied by any aircraft.
- Aircraft cannot move into air spaces with aircraft they cannot attack, which includes all friendly aircraft.
- **Fighter:** attacks Gruntz, Captains, Trucks, Fighters, and Bombers.
- **Bomber:** attacks Tanks and Trucks; cannot attack aircraft.

## Deploy actions
- Deploy one unit from available Reinforcements to a legal, unoccupied space. Units can never be deployed in occupied spaces or directly onto Control Points.
- Ground units deploy on friendly Backline spaces, **including the friendly HQ**.
- Gruntz may also deploy on legal, unoccupied ground spaces adjacent to a friendly Transport (including diagonally), except Control Points. That adjacent space need not be Backline. Deploying a Grunt onto the enemy HQ this way does not capture it. This exception applies only during normal Deploy actions, never during initial setup (R-13).
- Aircraft deploy only on their own Backline air spaces: the three clouds on that player’s back edge (see `MAP_SPEC.md`). Choose Fighter or Bomber at deployment.
- Each player may deploy only **3 total aircraft per game** (shared Fighter/Bomber pool). Destruction permanently removes the aircraft and does not free a deployment slot.
- When deploying a Tank or Truck, choose an available attachment from Reinforcements. Cannon, Transport, and Anti-Air may attach to either base. A vehicle cannot be deployed if no attachment remains available.
- If a player has no units of a given type left in Reinforcements, they cannot deploy that type.

## Units and removal
| Unit | Inventory | Special rules | If destroyed |
|---|---:|---|---|
| Grunt | 5 | Holds Control Points; attacks Gruntz, Captains, Trucks | Returns to Reinforcements |
| Captain | 1 | Cannot attack; holds Control Points; captures enemy HQ; drags Gruntz | Returns to Reinforcements |
| Tank | 3 | Vulnerable only to Bombers and Cannon vehicles | Permanently removed with attachment |
| Truck | 2 | Vulnerable to Gruntz, Cannon vehicles, Fighters, Bombers | Permanently removed with attachment |
| Fighter | Shared aircraft pool of 3 | Attacks Gruntz, Captains, Trucks, Fighters, Bombers | Permanently removed |
| Bomber | Shared aircraft pool of 3 | Attacks Tanks and Trucks; cannot attack aircraft | Permanently removed |

The “(3)” on Fighter and Bomber cards is the shared per-player aircraft pool, not 3 of each type.

## Attachments
- **Cannon (3):** lets its vehicle attack all enemy ground units.
- **Transport (2):** cannot attack; enables friendly Gruntz to deploy adjacent to it on legal non-Control-Point spaces (including diagonally).
- **Anti-Air (2):** cannot attack; blocks enemy aircraft movement along all flight paths that pass through its ground space.
- When a vehicle is destroyed, its attached equipment is permanently removed with it. Do not return the attachment to Reinforcements.
- There is no maximum of two active attachments of each type. Physical inventory alone limits how many can be in play.

## Digital-only features
Online rooms, hotseat mode, computer opponent (local or filling an online seat), reconnects, mutual draw by agreement, Skip action when no legal Move/Deploy exists for the current slot (R-12), UI effects, optional timers, rematches, and persistence are product features. The computer only selects legal engine commands and must not silently alter game outcomes. Aside from recorded product decisions such as R-12, they must not silently alter game outcomes.
