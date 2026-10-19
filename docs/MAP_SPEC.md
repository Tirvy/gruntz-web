# Gruntz Map Specification

**Status:** Provisional. The 9×7 matrix is retained from the supplied draft but has not been verified against the original board artwork.

## Coordinates and matrix
- Width 9 (`x=0..8`), height 7 (`y=0..6`), 63 cells.
- Origin `(0,0)` is top-left.
- `x` means an inaccessible cell *inside* the rectangular grid, not out-of-bounds.

```text
    0 1 2 3 4 5 6 7 8  (x)
0   x x f x f x f x x
1   x s s s h s s s x
2   f o o o o o o o f
3   x o p o p o p o x
4   f o o o o o o o f
5   x t t t q t t t x
6   x x f x f x f x x
(y)
```

## Tile legend
| Code | Meaning | Ownership / deployment | Occupancy and rules |
|---|---|---|---|
| `x` | Inaccessible cell | None; never deployable | Cannot be entered or crossed |
| `f` | Air space | Deployment ownership must be explicit per node | Aircraft only; uses flight-path graph, not grid adjacency |
| `s` | P1 Backline ground | P1 ground units deploy here | Ground units |
| `h` | P1 HQ | P1; draft treats it as P1 Backline | Ground units; P2 Captain entering wins for P2 |
| `t` | P2 Backline ground | P2 ground units deploy here | Ground units |
| `q` | P2 HQ | P2; draft treats it as P2 Backline | Ground units; P1 Captain entering wins for P1 |
| `p` | Control Point | No direct deployment | Ground units; Gruntz/Captains can score |
| `o` | Standard ground | No direct deployment except eligible Transport-based Grunt deployment | Ground units |

Do not use the single-character tile code as the entire rules model. Terrain, owner, deployment eligibility, scoring role, and occupancy are distinct properties.

## Recommended data model
```ts
type PlayerId = "P1" | "P2";
type Terrain = "ground" | "air" | "inaccessible";
type SpecialSpace = "hq" | "control-point" | "backline" | null;

interface BoardSpace {
  id: string;
  x: number;
  y: number;
  terrain: Terrain;
  special: SpecialSpace;
  owner: PlayerId | null;
  deployableBy: PlayerId[];
  canDeployGruntViaTransport: boolean;
}
interface AirSpace {
  id: string;
  x: number;
  y: number;
  deployableBy: PlayerId[];
}
interface FlightPath {
  id: string;
  from: string;
  to: string;
}
```
This is a proposed representation, not verified map data. If a coordinate needs both ground and air layers, model separate nodes/layers.

## Flight-path graph

The supplied TypeScript `FLIGHT_PATHS` array is now the working source for the flight-path graph. It defines **13 paths** connecting the 10 air-space coordinates in the map. A path is a segment between two air-space endpoints and may intersect several ground tiles along the way. Therefore, “one flight path” does not necessarily mean one grid cell of movement.

### Air-space nodes

The endpoints used by the supplied paths are:

```text
(2,0) (4,0) (6,0)
(0,2)             (8,2)
(0,4)             (8,4)
(2,6) (4,6) (6,6)
```

These coordinates match the `f` positions in the provisional matrix.

### Canonical path data

Coordinates are written as `(x,y)`. Unless the source rules say otherwise, do not assume a path is one-way merely because its `from` and `to` properties have an order. Directionality remains to be confirmed.

| ID | Type | From | To | Intersected ground tiles |
|---|---|---|---|---|
| `path-0,2-8,2` | HORIZONTAL | (0,2) | (8,2) | (1,2), (2,2), (3,2), (4,2), (5,2), (6,2), (7,2) |
| `path-0,4-8,4` | HORIZONTAL | (0,4) | (8,4) | (1,4), (2,4), (3,4), (4,4), (5,4), (6,4), (7,4) |
| `path-2,0-2,6` | VERTICAL | (2,0) | (2,6) | (2,1), (2,2), (2,3), (2,4), (2,5) |
| `path-4,0-4,6` | VERTICAL | (4,0) | (4,6) | (4,1), (4,2), (4,3), (4,4), (4,5) |
| `path-6,0-6,6` | VERTICAL | (6,0) | (6,6) | (6,1), (6,2), (6,3), (6,4), (6,5) |
| `path-2,0-0,2` | DIAGONAL | (2,0) | (0,2) | (1,1) |
| `path-6,0-8,2` | DIAGONAL | (6,0) | (8,2) | (7,1) |
| `path-0,4-2,6` | DIAGONAL | (0,4) | (2,6) | (1,5) |
| `path-8,4-6,6` | DIAGONAL | (8,4) | (6,6) | (7,5) |
| `path-0,2-4,6` | DIAGONAL | (0,2) | (4,6) | (1,3), (2,4), (3,5) |
| `path-8,2-4,6` | DIAGONAL | (8,2) | (4,6) | (7,3), (6,4), (5,5) |
| `path-0,4-4,0` | DIAGONAL | (0,4) | (4,0) | (1,3), (2,2), (3,1) |
| `path-8,4-4,0` | DIAGONAL | (8,4) | (4,0) | (7,3), (6,2), (5,1) |

### Movement and interception semantics

The provided data establishes the path geometry and lists the ground tiles intersected by each path. It does **not by itself** fully establish all gameplay semantics. Before finalizing the engine, confirm:

- Whether each path is traversable in both directions.
- Whether an aircraft chooses a path between its current air-space node and a connected endpoint, and whether traversing that whole path consumes one Move action.
- How to resolve multiple eligible targets along the same path: the supplied rules summary says an attack ends the Move action when an eligible target is encountered, but exact ordering should follow the rulebook/path geometry.
- Whether an aircraft may pass over a ground unit it cannot attack, or must stop/is blocked.
- Whether Anti-Air blocks a path whenever its attachment's ground tile appears in `intersectedGroundTiles`, and whether endpoint/other geometric cases need separate handling.
- How aircraft-vs-aircraft encounters are represented, since `intersectedGroundTiles` contains ground coordinates while aircraft occupy air-space endpoints.

Do not infer additional paths from nearby nodes. Use the supplied array as canonical path data, and keep any unconfirmed traversal or combat policy isolated in rules-engine functions.

### Suggested TypeScript representation

```ts
export interface FlightPath {
  id: string;
  from: { x: number; y: number };
  to: { x: number; y: number };
  type: "HORIZONTAL" | "VERTICAL" | "DIAGONAL";
  intersectedGroundTiles: Array<{ x: number; y: number }>;
}
```

The supplied `FLIGHT_PATHS` array should live in canonical `packages/game-data` and be imported by both the engine and UI. Avoid duplicating it in rendering code.

## Validation
- Exactly 7 rows, each exactly 9 cells.
- Reject unknown tile codes.
- Exactly two HQs, one per player; exactly three Control Points.
- Every air node has unique ID and valid coordinates.
- Every flight-path endpoint references an existing air node; no duplicate edges.
- Every deployment space has explicit ownership.
- Inaccessible cells cannot be deployed to or traversed.
- Ground and air occupancy are separate.
- Rendered board and engine use the same canonical map data.

## Verify before release
Compare all 63 cells with the original board; confirm which `f` spaces are each player's Backline Air Spaces; record all flight-path edges and directionality; verify aircraft/ground spatial interactions; confirm HQ deployment eligibility and board orientation.
