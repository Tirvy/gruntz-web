# Gruntz Digital Rules Specification

**Status:** Working draft. Items marked **Needs confirmation** must not be silently treated as official rules.

## Players and victory
- Two sides: Attacker (P1) and Defender (P2).
- A player wins immediately when their Captain enters the opponent's HQ.
- At the end of a turn, holding two of three Control Points earns 1 Victory Star; holding all three earns 2. Reaching 3 Stars wins.
- Only Gruntz and Captains hold Control Points for scoring.
- Mutual draw by agreement is a digital feature unless verified in the rulebook.
- No turn limit is established by the current materials. Do not invent one.

## Board and occupancy
- Ground spaces hold at most one ground unit; air spaces hold at most one aircraft.
- Inaccessible cells cannot be entered, crossed, or used for deployment.
- Aircraft use explicit flight-path connectivity. Never infer flight paths from grid adjacency.

## Turn structure
A normal turn has exactly three actions in one of two sequences:
1. 1 Move, then 2 Deploy; or
2. 2 Move, then 1 Deploy.
All Move actions must happen before Deploy actions. Each Move action selects one unit; two Move actions may use the same or different units. An immediate win ends the game even if actions remain.

## Movement and combat
- **Grunt:** one adjacent ground space, orthogonal or diagonal. Attacks Gruntz, Captains, and Trucks.
- **Captain:** one adjacent ground space, orthogonal or diagonal. Cannot attack; may hold Control Points; captures enemy HQ; moves adjacent friendly Gruntz with it when possible.
- **Tank:** up to two spaces orthogonally in a straight line.
- **Truck:** up to three spaces in a straight line, orthogonal or diagonal.
- Ground combat occurs by moving into an eligible enemy's space. An eligible target is destroyed and that Move action ends.
- A unit cannot move into/through friendly units, inaccessible cells, or enemies it cannot attack, except where an explicit rule states otherwise.
- **Fighter:** attacks Gruntz, Captains, Trucks, Fighters, and Bombers.
- **Bomber:** attacks Tanks and Trucks; cannot attack aircraft.
- Aircraft use the explicit `FLIGHT_PATHS` graph documented in `MAP_SPEC.md`. A path connects two air-space endpoints and may intersect multiple ground tiles; traversing one listed path is therefore not necessarily movement by one grid cell.
- Aircraft attack eligible ground targets by flying through their space along a path. The supplied path data lists `intersectedGroundTiles`, which provides the candidate ground tiles along each path.
- Enemy Anti-Air blocks aircraft movement along affected flight paths. The exact blocking rule should be based on the attachment's ground coordinate and the path's intersection data, subject to confirmation of any endpoint or special cases.
- The supplied path list defines 13 paths and 10 air-space endpoint coordinates. Do not infer extra connections from grid adjacency.

**Still Needs confirmation:** whether paths are bidirectional; whether traversing a complete listed path consumes one Move action; how to order multiple targets along a path; whether aircraft can pass through targets they cannot attack; exact Anti-Air blocking semantics; and how aircraft-vs-aircraft encounters interact with path geometry.

## Captain drag
When a Captain moves, adjacent friendly Gruntz, including diagonally adjacent Gruntz, must move with it if possible. The supplied summary says dragged Gruntz may attack, but exact conditions and blocked-path resolution are **Needs confirmation**. Keep this logic isolated in a dedicated rules function. Do not encode guessed edge cases as authoritative.

## Deploy actions
- Deploy one unit from available reinforcements to a legal, unoccupied space.
- No direct deployment onto Control Points.
- Ground units deploy on their own Backline or own HQ (HQ-as-Backline needs source verification).
- Gruntz may also deploy on legal, non-Control-Point ground spaces adjacent to a friendly Transport.
- Aircraft deploy only on their own Backline Air Spaces.
- The supplied draft states at most three aircraft deployments per player per game. Whether this means deployments or simultaneous aircraft, and whether destruction frees allowance, is **Needs confirmation**.
- Tank/Truck deployments require an attachment choice, but legal vehicle/attachment combinations must be verified before encoding.

## Units and removal
| Unit | Draft inventory | Special rules | If destroyed |
|---|---:|---|---|
| Grunt | 5 | Holds Control Points; attacks Gruntz, Captains, Trucks | Returns to Reinforcements |
| Captain | 1 | Cannot attack; holds Control Points; captures enemy HQ; drags Gruntz | Returns to Reinforcements |
| Tank | 3 | Vulnerable only to Bombers and Cannon vehicles, per supplied draft | Permanently removed with attachment |
| Truck | 2 | Vulnerable to Gruntz, Cannon vehicles, Fighters, Bombers, per supplied draft | Permanently removed with attachment |
| Fighter | Shared aircraft pool of 3 | Attacks Gruntz, Captains, Trucks, Fighters, Bombers | Permanently removed |
| Bomber | Shared aircraft pool of 3 | Attacks Tanks and Trucks; cannot attack aircraft | Permanently removed |

The aircraft pool is shared between Fighter and Bomber types in the supplied draft. Verify whether the limit is a per-game deployment allowance.

## Attachments
- **Cannon:** lets its vehicle attack enemy ground units; exact target/vulnerability interactions follow the source rulebook.
- **Transport:** cannot attack; enables friendly Gruntz to deploy adjacent to it on legal spaces.
- **Anti-Air:** cannot attack; blocks enemy aircraft movement as defined by the confirmed flight-path model.
- Supplied inventory: 3 Cannons, 2 Anti-Air, 2 Transport per player.
- **Correction:** when a vehicle is destroyed, its attached equipment is permanently removed with it. Do not return the attachment to the available pool.
- **Correction:** remove the unsupported “maximum two active attachments of each type” rule unless an authoritative source confirms it.

## Initial setup
A prior summary states each player initially deploys three units and Attacker deploys first. Verify this against the original rulebook before hard-coding. Keep setup configurable until confirmed.

## Digital-only features
Online rooms, hotseat mode, reconnects, mutual draw by agreement (unless rulebook-confirmed), UI effects, optional timers, rematches, and persistence are product features. They must not silently alter game outcomes.
