import { AIR_SPACES, BOARD_SPACES, MAP_HEIGHT, MAP_WIDTH, TILE_MATRIX } from "./map.js";
import { FLIGHT_PATHS } from "./flightPaths.js";
import type { TileCode } from "./types.js";

const KNOWN_CODES = new Set<TileCode>(["x", "f", "s", "h", "t", "q", "p", "o"]);

export interface ValidationIssue {
  code: string;
  message: string;
}

export function validateMapData(): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (TILE_MATRIX.length !== MAP_HEIGHT) {
    issues.push({
      code: "MAP_HEIGHT",
      message: `Expected ${MAP_HEIGHT} rows, got ${TILE_MATRIX.length}`,
    });
  }

  for (let y = 0; y < TILE_MATRIX.length; y++) {
    const row = TILE_MATRIX[y];
    if (!row || row.length !== MAP_WIDTH) {
      issues.push({
        code: "MAP_WIDTH",
        message: `Row ${y} must have ${MAP_WIDTH} cells`,
      });
      continue;
    }
    for (let x = 0; x < row.length; x++) {
      const code = row[x];
      if (!code || !KNOWN_CODES.has(code)) {
        issues.push({
          code: "UNKNOWN_TILE",
          message: `Unknown tile code at ${x},${y}: ${String(code)}`,
        });
      }
    }
  }

  const hqs = BOARD_SPACES.filter((s) => s.special === "hq");
  if (hqs.length !== 2) {
    issues.push({
      code: "HQ_COUNT",
      message: `Expected 2 HQ spaces, got ${hqs.length}`,
    });
  }

  const cps = BOARD_SPACES.filter((s) => s.special === "control-point");
  if (cps.length !== 3) {
    issues.push({
      code: "CP_COUNT",
      message: `Expected 3 Control Points, got ${cps.length}`,
    });
  }

  const airIds = new Set(AIR_SPACES.map((a) => a.id));
  if (airIds.size !== AIR_SPACES.length) {
    issues.push({ code: "AIR_ID_DUP", message: "Duplicate air space IDs" });
  }

  if (AIR_SPACES.length !== 10) {
    issues.push({
      code: "AIR_COUNT",
      message: `Expected 10 air spaces, got ${AIR_SPACES.length}`,
    });
  }

  const p1DeployAir = AIR_SPACES.filter((a) => a.deployableBy.includes("P1"));
  const p2DeployAir = AIR_SPACES.filter((a) => a.deployableBy.includes("P2"));
  if (p1DeployAir.length !== 3 || p2DeployAir.length !== 3) {
    issues.push({
      code: "BACKLINE_AIR",
      message: `Expected 3 backline air spaces per player (P1=${p1DeployAir.length}, P2=${p2DeployAir.length})`,
    });
  }

  if (FLIGHT_PATHS.length !== 13) {
    issues.push({
      code: "PATH_COUNT",
      message: `Expected 13 flight paths, got ${FLIGHT_PATHS.length}`,
    });
  }

  const edgeKeys = new Set<string>();
  for (const path of FLIGHT_PATHS) {
    const fromId = `${path.from.x},${path.from.y}`;
    const toId = `${path.to.x},${path.to.y}`;
    if (!airIds.has(fromId) || !airIds.has(toId)) {
      issues.push({
        code: "PATH_ENDPOINT",
        message: `Path ${path.id} references missing air node`,
      });
    }

    const key = [fromId, toId].sort().join("|");
    if (edgeKeys.has(key)) {
      issues.push({
        code: "PATH_DUP",
        message: `Duplicate flight path edge ${key}`,
      });
    }
    edgeKeys.add(key);

    for (const tile of path.intersectedGroundTiles) {
      const space = BOARD_SPACES.find((s) => s.x === tile.x && s.y === tile.y);
      if (!space || space.terrain !== "ground") {
        issues.push({
          code: "PATH_INTERSECT",
          message: `Path ${path.id} intersects non-ground ${tile.x},${tile.y}`,
        });
      }
    }
  }

  return issues;
}

export function assertValidMapData(): void {
  const issues = validateMapData();
  if (issues.length > 0) {
    throw new Error(
      `Map data invalid:\n${issues.map((i) => `- ${i.code}: ${i.message}`).join("\n")}`,
    );
  }
}
