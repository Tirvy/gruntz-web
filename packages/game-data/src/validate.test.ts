import { describe, expect, it } from "vitest";
import { AIR_SPACES, BOARD_SPACES, TILE_MATRIX } from "./map.js";
import { FLIGHT_PATHS } from "./flightPaths.js";
import { validateMapData } from "./validate.js";

describe("map validation", () => {
  it("passes all structural checks", () => {
    expect(validateMapData()).toEqual([]);
  });

  it("has 7x9 known tiles", () => {
    expect(TILE_MATRIX).toHaveLength(7);
    expect(TILE_MATRIX.every((r) => r.length === 9)).toBe(true);
  });

  it("has two HQs and three control points", () => {
    expect(BOARD_SPACES.filter((s) => s.special === "hq")).toHaveLength(2);
    expect(BOARD_SPACES.filter((s) => s.special === "control-point")).toHaveLength(
      3,
    );
  });

  it("has 10 air nodes and 13 flight paths with valid endpoints", () => {
    expect(AIR_SPACES).toHaveLength(10);
    expect(FLIGHT_PATHS).toHaveLength(13);
    const air = new Set(AIR_SPACES.map((a) => a.id));
    for (const path of FLIGHT_PATHS) {
      expect(air.has(`${path.from.x},${path.from.y}`)).toBe(true);
      expect(air.has(`${path.to.x},${path.to.y}`)).toBe(true);
    }
  });

  it("marks only back-edge clouds as aircraft deployable", () => {
    const p1 = AIR_SPACES.filter((a) => a.deployableBy.includes("P1")).map(
      (a) => a.id,
    );
    const p2 = AIR_SPACES.filter((a) => a.deployableBy.includes("P2")).map(
      (a) => a.id,
    );
    expect(p1.sort()).toEqual(["2,0", "4,0", "6,0"]);
    expect(p2.sort()).toEqual(["2,6", "4,6", "6,6"]);
  });
});
