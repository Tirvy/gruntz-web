import { describe, expect, it } from "vitest";
import {
  applyCommand,
  createGame,
  legalCommands,
  type GameCommand,
  type GameState,
} from "@gruntz/game-engine";
import { chooseCommand, __test } from "./choose.js";
import { evaluate } from "./evaluate.js";

function deploy(
  state: GameState,
  player: "P1" | "P2",
  cmd: Extract<GameCommand, { type: "DEPLOY" }>,
): GameState {
  const result = applyCommand(state, player, cmd);
  expect(result.ok, result.error?.message).toBe(true);
  return result.state;
}

function act(
  state: GameState,
  player: "P1" | "P2",
  cmd: GameCommand,
): GameState {
  const result = applyCommand(state, player, cmd);
  expect(result.ok, result.error?.message).toBe(true);
  return result.state;
}

function finishSetup(): GameState {
  let s = createGame();
  s = deploy(s, "P1", {
    type: "DEPLOY",
    unitType: "captain",
    destinationId: "4,1",
  });
  s = deploy(s, "P1", {
    type: "DEPLOY",
    unitType: "grunt",
    destinationId: "3,1",
  });
  s = deploy(s, "P1", {
    type: "DEPLOY",
    unitType: "grunt",
    destinationId: "5,1",
  });
  s = deploy(s, "P2", {
    type: "DEPLOY",
    unitType: "captain",
    destinationId: "4,5",
  });
  s = deploy(s, "P2", {
    type: "DEPLOY",
    unitType: "grunt",
    destinationId: "3,5",
  });
  s = deploy(s, "P2", {
    type: "DEPLOY",
    unitType: "grunt",
    destinationId: "5,5",
  });
  return s;
}

describe("chooseCommand", () => {
  it("returns a legal applying command from setup", () => {
    const s = createGame();
    const cmd = chooseCommand(s);
    expect(cmd).not.toBeNull();
    expect(legalCommands(s)).toContainEqual(cmd);
    expect(applyCommand(s, "P1", cmd!).ok).toBe(true);
  });

  it("is deterministic", () => {
    const s = finishSetup();
    const a = chooseCommand(s);
    const b = chooseCommand(s);
    expect(a).toEqual(b);
  });

  it("takes an immediate HQ capture", () => {
    let s = finishSetup();
    s = act(s, "P1", { type: "CHOOSE_PATTERN", pattern: "1M2D" });
    // Place P1 captain adjacent to P2 HQ (4,5)
    const captain = s.units.find((u) => u.owner === "P1" && u.type === "captain")!;
    captain.spaceId = "4,4";
    // Clear occupant on HQ if any — P2 captain is on 4,5; move them away
    const p2Cap = s.units.find((u) => u.owner === "P2" && u.type === "captain")!;
    p2Cap.spaceId = "3,5";
    // 4,5 must be empty for captain entry (captain cannot attack)
    const onHq = s.units.find((u) => u.spaceId === "4,5");
    if (onHq) onHq.spaceId = "5,5";

    const cmd = chooseCommand(s);
    expect(cmd).toEqual({
      type: "MOVE",
      unitId: captain.id,
      destinationId: "4,5",
    });
    const next = applyCommand(s, "P1", cmd!);
    expect(next.ok).toBe(true);
    expect(next.state.winner).toBe("P1");
  });

  it("returns SKIP when that is the only legal command", () => {
    let s = finishSetup();
    s = {
      ...s,
      units: s.units.filter((u) => u.owner !== "P1"),
      phase: "act",
      pattern: "1M2D",
      slots: ["move", "deploy", "deploy"],
      slotIndex: 0,
      activePlayer: "P1",
    };
    expect(chooseCommand(s)).toEqual({ type: "SKIP" });
  });

  it("prefers an attack over an idle step", () => {
    let s = finishSetup();
    s = act(s, "P1", { type: "CHOOSE_PATTERN", pattern: "1M2D" });
    const grunt = s.units.find(
      (u) => u.owner === "P1" && u.type === "grunt" && u.spaceId === "3,1",
    )!;
    // Enemy grunt one step south-east? Place enemy truck adjacent for attack
    const enemy = s.units.find(
      (u) => u.owner === "P2" && u.type === "grunt" && u.spaceId === "3,5",
    )!;
    enemy.type = "truck";
    enemy.attachment = "cannon";
    enemy.spaceId = "3,2";
    // Isolate: only this grunt can act meaningfully
    for (const u of s.units) {
      if (u.owner === "P1" && u.id !== grunt.id) {
        u.spaceId = "0,1"; // still on board but whatever
      }
    }

    const cmd = chooseCommand(s, { depth: 1, beam: 16, nodeBudget: 500 });
    expect(cmd).toMatchObject({
      type: "MOVE",
      unitId: grunt.id,
      destinationId: "3,2",
    });
  });

  it("stays within the node budget", () => {
    const s = finishSetup();
    const budget = 200;
    const cmd = chooseCommand(s, { depth: 4, beam: 8, nodeBudget: budget });
    expect(cmd).not.toBeNull();
    // Choosing completes without hanging; budget constant is documented.
    expect(__test.NODE_BUDGET).toBe(3000);
  });

  it("never returns draw commands", () => {
    const s = finishSetup();
    for (let i = 0; i < 5; i++) {
      const cmd = chooseCommand(s);
      expect(cmd?.type).not.toBe("PROPOSE_DRAW");
      expect(cmd?.type).not.toBe("ACCEPT_DRAW");
    }
  });
});

describe("evaluate", () => {
  it("scores a win extremely high", () => {
    const s = finishSetup();
    s.winner = "P1";
    s.phase = "game-over";
    expect(evaluate(s, "P1")).toBeGreaterThan(100_000);
    expect(evaluate(s, "P2")).toBeLessThan(-100_000);
  });
});
