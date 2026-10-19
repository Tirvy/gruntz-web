import type {
  AirSpace,
  BoardSpace,
  PlayerId,
  SpecialSpace,
  Terrain,
  TileCode,
} from "./types.js";

/** Canonical 9×7 tile matrix. Origin (0,0) top-left. P1 = top / h, P2 = bottom / q. */
export const MAP_WIDTH = 9;
export const MAP_HEIGHT = 7;

export const TILE_MATRIX: TileCode[][] = [
  ["x", "x", "f", "x", "f", "x", "f", "x", "x"],
  ["x", "s", "s", "s", "h", "s", "s", "s", "x"],
  ["f", "o", "o", "o", "o", "o", "o", "o", "f"],
  ["x", "o", "p", "o", "p", "o", "p", "o", "x"],
  ["f", "o", "o", "o", "o", "o", "o", "o", "f"],
  ["x", "t", "t", "t", "q", "t", "t", "t", "x"],
  ["x", "x", "f", "x", "f", "x", "f", "x", "x"],
];

export const BACKLINE_AIR: Record<PlayerId, Array<{ x: number; y: number }>> = {
  P1: [
    { x: 2, y: 0 },
    { x: 4, y: 0 },
    { x: 6, y: 0 },
  ],
  P2: [
    { x: 2, y: 6 },
    { x: 4, y: 6 },
    { x: 6, y: 6 },
  ],
};

export function spaceId(x: number, y: number): string {
  return `${x},${y}`;
}

function terrainFor(code: TileCode): Terrain {
  if (code === "x") return "inaccessible";
  if (code === "f") return "air";
  return "ground";
}

function specialFor(code: TileCode): SpecialSpace {
  if (code === "h" || code === "q") return "hq";
  if (code === "p") return "control-point";
  if (code === "s" || code === "t") return "backline";
  return null;
}

function ownerFor(code: TileCode): PlayerId | null {
  if (code === "s" || code === "h") return "P1";
  if (code === "t" || code === "q") return "P2";
  return null;
}

function deployableByFor(code: TileCode): PlayerId[] {
  if (code === "s" || code === "h") return ["P1"];
  if (code === "t" || code === "q") return ["P2"];
  return [];
}

function canDeployGruntViaTransport(code: TileCode, terrain: Terrain): boolean {
  if (terrain !== "ground") return false;
  if (code === "p") return false;
  return true;
}

function buildBoardSpaces(): BoardSpace[] {
  const spaces: BoardSpace[] = [];
  for (let y = 0; y < MAP_HEIGHT; y++) {
    const row = TILE_MATRIX[y];
    if (!row) throw new Error(`Missing map row ${y}`);
    for (let x = 0; x < MAP_WIDTH; x++) {
      const tileCode = row[x];
      if (!tileCode) throw new Error(`Missing tile at ${x},${y}`);
      const terrain = terrainFor(tileCode);
      spaces.push({
        id: spaceId(x, y),
        x,
        y,
        terrain,
        special: specialFor(tileCode),
        owner: ownerFor(tileCode),
        deployableBy: deployableByFor(tileCode),
        canDeployGruntViaTransport: canDeployGruntViaTransport(tileCode, terrain),
        tileCode,
      });
    }
  }
  return spaces;
}

function isBacklineAirDeployable(
  x: number,
  y: number,
): PlayerId[] {
  for (const player of ["P1", "P2"] as PlayerId[]) {
    if (BACKLINE_AIR[player].some((c) => c.x === x && c.y === y)) {
      return [player];
    }
  }
  return [];
}

function buildAirSpaces(board: BoardSpace[]): AirSpace[] {
  return board
    .filter((s) => s.terrain === "air")
    .map((s) => ({
      id: s.id,
      x: s.x,
      y: s.y,
      deployableBy: isBacklineAirDeployable(s.x, s.y),
    }));
}

export const BOARD_SPACES: readonly BoardSpace[] = buildBoardSpaces();
export const AIR_SPACES: readonly AirSpace[] = buildAirSpaces([...BOARD_SPACES]);

export const BOARD_BY_ID: ReadonlyMap<string, BoardSpace> = new Map(
  BOARD_SPACES.map((s) => [s.id, s]),
);

export const AIR_BY_ID: ReadonlyMap<string, AirSpace> = new Map(
  AIR_SPACES.map((s) => [s.id, s]),
);

export function getSpace(x: number, y: number): BoardSpace | undefined {
  return BOARD_BY_ID.get(spaceId(x, y));
}

export function getAirSpace(x: number, y: number): AirSpace | undefined {
  return AIR_BY_ID.get(spaceId(x, y));
}

export const CONTROL_POINT_IDS: readonly string[] = BOARD_SPACES.filter(
  (s) => s.special === "control-point",
).map((s) => s.id);

export const HQ_BY_OWNER: Record<PlayerId, string> = {
  P1: BOARD_SPACES.find((s) => s.tileCode === "h")!.id,
  P2: BOARD_SPACES.find((s) => s.tileCode === "q")!.id,
};
