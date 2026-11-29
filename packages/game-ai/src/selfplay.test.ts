import { describe, expect, it } from "vitest";
import { applyCommand, createGame, type GameState } from "@gruntz/game-engine";
import { chooseCommand } from "./choose.js";
import type { OpeningId } from "./openings.js";

interface SelfPlayResult {
  state: GameState;
  actions: number;
}

function play(
  openingP1: OpeningId,
  openingP2: OpeningId,
  cap: number,
): SelfPlayResult {
  let state = createGame();
  let actions = 0;

  while (state.phase !== "game-over" && actions < cap) {
    const player = state.activePlayer;
    const cmd = chooseCommand(state, {
      opening: player === "P1" ? openingP1 : openingP2,
      depth: 2,
      beam: 6,
      nodeBudget: 600,
    });

    expect(cmd, `no command at action ${actions}`).not.toBeNull();
    expect(cmd?.type).not.toBe("PROPOSE_DRAW");
    expect(cmd?.type).not.toBe("ACCEPT_DRAW");
    expect(cmd?.type).not.toBe("REMATCH");

    const result = applyCommand(state, player, cmd!);
    expect(result.ok, result.error?.message).toBe(true);
    state = result.state;
    actions += 1;
  }

  return { state, actions };
}

describe("self play", () => {
  it("plays out a Captain Blitz vs Control Sweep game with only legal commands", () => {
    const { state, actions } = play("blitz", "control", 120);
    expect(actions).toBeGreaterThan(20);
    expect(state.phase === "game-over" || actions === 120).toBe(true);
    expect(state.winner).not.toBe("draw");
  });

  it("plays out an Armored Push vs Air Superiority game with only legal commands", () => {
    const { state, actions } = play("armor", "air", 120);
    expect(actions).toBeGreaterThan(20);
    expect(state.phase === "game-over" || actions === 120).toBe(true);
    expect(state.winner).not.toBe("draw");
  });
});
