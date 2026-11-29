import { describe, expect, it } from "vitest";
import { DEFAULT_TUNING_PARAMS } from "./params.js";
import {
  deriveDefenderCounters,
  playSelfPlayGame,
  runDuel,
  runMatchupMatrix,
  runOpeningReport,
  type SelfPlaySearch,
} from "./tournament.js";

const FAST: SelfPlaySearch = { depth: 1, beam: 4, nodeBudget: 150 };
const MAX_ACTIONS = 40;

describe("self-play tournament", () => {
  it("plays a legal game and stops at the action cap", () => {
    const result = playSelfPlayGame({
      p1: { params: DEFAULT_TUNING_PARAMS, opening: "blitz" },
      p2: { params: DEFAULT_TUNING_PARAMS, opening: "control" },
      search: FAST,
      maxActions: MAX_ACTIONS,
    });

    expect(result.actions).toBeGreaterThan(0);
    expect(result.actions).toBeLessThanOrEqual(MAX_ACTIONS);
    expect(["P1", "P2", "draw", "stalemate"]).toContain(result.winner);
  });

  it("runs both colors for every matchup", () => {
    const result = runDuel(DEFAULT_TUNING_PARAMS, DEFAULT_TUNING_PARAMS, {
      matchups: [
        ["blitz", "control"],
        ["armor", "air"],
      ],
      search: FAST,
      maxActions: MAX_ACTIONS,
    });

    expect(result.games).toBe(8);
    expect(
      result.aWins + result.bWins + result.draws + result.stalemates,
    ).toBe(result.games);
    expect(result.scoreA).toBeGreaterThanOrEqual(0);
    expect(result.scoreA).toBeLessThanOrEqual(1);
  });

  it("includes mirror matchups when deriving defender counters", () => {
    const matrix = runMatchupMatrix(DEFAULT_TUNING_PARAMS, {
      openings: ["blitz", "control"],
      search: FAST,
      maxActions: MAX_ACTIONS,
    });

    expect(matrix.asP2.blitz?.blitz?.games).toBe(1);
    expect(matrix.asP2.control?.control?.games).toBe(1);

    const counters = deriveDefenderCounters(matrix);
    expect(["blitz", "control", "armor", "air"]).toContain(
      counters.blitz.opening,
    );
  });

  it("reports opening performance for both sides", () => {
    const report = runOpeningReport(DEFAULT_TUNING_PARAMS, {
      openings: ["blitz", "control"],
      search: FAST,
      maxActions: MAX_ACTIONS,
    });

    expect(report.asP1.blitz.games).toBe(1);
    expect(report.asP1.control.games).toBe(1);
    expect(report.asP2.blitz.games).toBe(1);
    expect(report.asP2.control.games).toBe(1);
  });
});
