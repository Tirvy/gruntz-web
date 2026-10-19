# Gruntz Map Specification

**Status:** Confirmed against the board artwork and flight-path diagram in `docs/Gruntz_rulebook_v14.pdf`. Digital orientation places Attacker (P1) on the top / `h` side and Defender (P2) on the bottom / `q` side. The physical board is rotationally symmetric.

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
| `f` | Air space | Deployment only on Backline air spaces (see below) | Aircraft only; uses flight-path graph, not grid adjacency |
| `s` | P1 Backline ground | P1 ground units deploy here | Ground units |
| `h` | P1 HQ | P1; **is** P1 Backline for deployment | Ground units; P2 Captain entering wins for P2 |
| `t` | P2 Backline ground | P2 ground units deploy here | Ground units |
| `q` | P2 HQ | P2; **is** P2 Backline for deployment | Ground units; P1 Captain entering wins for P1 |
| `p` | Control Point | No direct deployment | Ground units; only Gruntz/Captains score |
| `o` | Standard ground | No direct deployment except eligible Transport-based Grunt deployment | Ground units |

### Backline air spaces
Aircraft deploy only on the three clouds on that player’s back edge:

| Player | Backline air spaces |
|---|---|
| P1 (top / `h`) | `(2,0)`, `(4,0)`, `(6,0)` |
| P2 (bottom / `q`) | `(2,6)`, `(4,6)`, `(6,6)` |

Flank air spaces `(0,2)`, `(8,2)`, `(0,4)`, and `(8,4)` are flight-path endpoints and may be occupied during play; they are **not** aircraft deployment spaces.

Do not use the single-character tile code as the entire rules model. Terrain, owner, deployment eligibility, scoring roleole, and occupancy are distinct properties.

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
  deployableBy: PlayerId[]; // empty for flank nodes; one player for back-edge nodes
}
interface FlightPath {
  id: string;
  from: { x: number; y: number };
  to: { x: number; y: number };
  type: "HORIZONTAL" | "VERTICAL" | "DIAGONAL";
  intersectedGroundTiles: Array<{ x: number; y: number }>;
}
```
If a coordinate needs both ground and air layers, model separate nodes/layers.

## Flight-path graph

The TypeScript `FLIGHT_PATHS` array is the canonical path geometry. It defines **13 paths** connecting the 10 air-space coordinates. A path is a segment between two air-space endpoints and may intersect several ground tiles. Traversing one listed path is one aircraft Move action to the opposite endpoint; it is not necessarily one grid cell of movement.

### Air-space nodes

```text
(2,0) (4,0) (6,0)          ← P1 Backline air (deployable by P1)
(0,2)             (8,2)    ← flank (not deployable)
(0,4)             (8,4)    ← flank (not deployable)
(2,6) (4,6) (6,6)          ← P2 Backline air (deployable by P2)
```

These coordinates match the `f` positions in the matrix.

### Canonical path data

Coordinates are written as `(x,y)`. Each path is **bidirectional**: an aircraft at either endpoint may traverse the path to the other endpoint in one Move action. Do not store duplicate reverse edges; treat `from`/`to` as unordered endpoints for legality.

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

Confirmed from rulebook pg. 8 and this geometry:

- Traversing one complete listed path (either direction) consumes one Move action and ends on the opposite air-space endpoint.
- Along the path, destroy every enemy ground unit on an `intersectedGroundTiles` coordinate that the aircraft can attack. Pass through other ground units without stopping.
- Enemy Anti-Air blocks a path when the Anti-Air vehicle’s ground tile appears in `intersectedGroundTiles`. The aircraft cannot use that path for movement or attack. Endpoints are air spaces, so Anti-Air is never on an endpoint.
- Aircraft-vs-aircraft combat is resolved only at the destination air-space endpoint, not via `intersectedGroundTiles`.

Do not infer additional paths from nearby nodes. Keep the array in canonical `packages/game-data` and import it from the engine and UI.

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

## Validation
- Exactly 7 rows, each exactly 9 cells.
- Reject unknown tile codes.
- Exactly two HQs, one per player; exactly three Control Points.
- Every air node has unique ID and valid coordinates.
- Every flight-path endpoint references an existing air node; no duplicate edges.
- Back-edge air spaces have `deployableBy` set to the owning player; flank air spaces have empty `deployableBy`.
- Every ground Backline / HQ deployment space has explicit ownership.
- Inaccessible cells cannot be deployed to or traversed.
- Ground and air occupancy are separate.
- Rendered board and engine use the same canonical map data.
