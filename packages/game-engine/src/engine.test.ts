import { describe, expect, it } from "vitest";
import {
  BOARD_BY_ID,
  FLIGHT_PATHS,
  spaceId,
} from "@gruntz/game-data";
import { applyCommand } from "./applyCommand.js";
import { createGame } from "./createGame.js";
import { legalDeployDestinations } from "./deploy.js";
import {
  canSkip,
  legalCommands,
  legalMoveDestinations,
} from "./legal.js";
import type { GameCommand, GameState } from "./types.js";
import { resolveCaptainDrag } from "./captainDrag.js";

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

/** Minimal setup: each side places Captain + 2 Gruntz on backline. */
function finishSetup(): GameState {
  let s = createGame();
  s = deploy(s, "P1", {
    type: "DEPLOY",
    unitType: "captain",
    destinationId: "4,1", // HQ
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
  expect(s.phase).toBe("choose-pattern");
  expect(s.activePlayer).toBe("P1");
  return s;
}

describe("setup", () => {
  it("Attacker deploys 3 then Defender 3; Attacker takes first turn", () => {
    const s = finishSetup();
    expect(s.phase).toBe("choose-pattern");
    expect(s.activePlayer).toBe("P1");
    expect(s.units).toHaveLength(6);
  });

  it("rejects deploy onto Control Point", () => {
    let s = createGame();
    const result = applyCommand(s, "P1", {
      type: "DEPLOY",
      unitType: "grunt",
      destinationId: "2,3",
    });
    expect(result.ok).toBe(false);
    expect(result.state).toBe(s);
  });

  it("allows aircraft on back-edge only", () => {
    let s = createGame();
    s = deploy(s, "P1", {
      type: "DEPLOY",
      unitType: "fighter",
      destinationId: "2,0",
    });
    const flank = applyCommand(s, "P1", {
      type: "DEPLOY",
      unitType: "fighter",
      destinationId: "0,2",
    });
    expect(flank.ok).toBe(false);
  });

  it("rejects a Grunt deploying off Backline during setup even with a Transport", () => {
    let s = createGame();
    s = deploy(s, "P1", {
      type: "DEPLOY",
      unitType: "truck",
      destinationId: "4,1",
      attachment: "transport",
    });
    expect(legalDeployDestinations(s, "P1", "grunt")).not.toContain("3,2");

    const result = applyCommand(s, "P1", {
      type: "DEPLOY",
      unitType: "grunt",
      destinationId: "3,2",
    });
    expect(result.ok).toBe(false);
    expect(result.error?.message).toContain("Backline");
    expect(result.state).toBe(s);
  });

  it("requires attachment for vehicles", () => {
    const s = createGame();
    const result = applyCommand(s, "P1", {
      type: "DEPLOY",
      unitType: "tank",
      destinationId: "3,1",
    });
    expect(result.ok).toBe(false);
  });
});

describe("turn structure", () => {
  it("supports 1M2D and rejects Deploy before Moves", () => {
    let s = finishSetup();
    s = act(s, "P1", { type: "CHOOSE_PATTERN", pattern: "1M2D" });
    expect(s.slots).toEqual(["move", "deploy", "deploy"]);
    const earlyDeploy = applyCommand(s, "P1", {
      type: "DEPLOY",
      unitType: "grunt",
      destinationId: "2,1",
    });
    expect(earlyDeploy.ok).toBe(false);
  });

  it("supports 2M1D and rejects a fourth action", () => {
    let s = finishSetup();
    s = act(s, "P1", { type: "CHOOSE_PATTERN", pattern: "2M1D" });
    const captain = s.units.find((u) => u.owner === "P1" && u.type === "captain")!;
    s = act(s, "P1", {
      type: "MOVE",
      unitId: captain.id,
      destinationId: "4,2",
    });
    // After first move captain is at 4,2; move again toward center
    s = act(s, "P1", {
      type: "MOVE",
      unitId: captain.id,
      destinationId: "4,3",
    });
    s = act(s, "P1", {
      type: "DEPLOY",
      unitType: "grunt",
      destinationId: "2,1",
    });
    expect(s.phase).toBe("choose-pattern");
    expect(s.activePlayer).toBe("P2");
  });

  it("allows Skip only when no legal action of the slot type exists", () => {
    let s = finishSetup();
    s = act(s, "P1", { type: "CHOOSE_PATTERN", pattern: "1M2D" });
    const skipWhileMoves = applyCommand(s, "P1", { type: "SKIP" });
    expect(skipWhileMoves.ok).toBe(false);

    // Exhaust inventory of deployable units after draining moves somehow:
    // Build a state with no deployables: spend all reinforcements conceptually
    // by deploying everything possible is heavy; instead empty inventory manually.
    const draft = structuredClone(s) as GameState;
    draft.inventories.P1 = {
      grunt: 0,
      captain: 0,
      tank: 0,
      truck: 0,
      aircraft: 0,
      cannon: 0,
      transport: 0,
      antiAir: 0,
    };
    // Move first
    const captain = draft.units.find(
      (u) => u.owner === "P1" && u.type === "captain",
    )!;
    let next = act(draft, "P1", {
      type: "MOVE",
      unitId: captain.id,
      destinationId: "4,2",
    });
    expect(canSkip(next, "P1")).toBe(true);
    next = act(next, "P1", { type: "SKIP" });
    expect(canSkip(next, "P1")).toBe(true);
    next = act(next, "P1", { type: "SKIP" });
    expect(next.phase).toBe("choose-pattern");
  });
});

describe("movement", () => {
  it("Grunt moves one adjacent space", () => {
    let s = finishSetup();
    s = act(s, "P1", { type: "CHOOSE_PATTERN", pattern: "1M2D" });
    const grunt = s.units.find((u) => u.owner === "P1" && u.type === "grunt")!;
    const dests = legalMoveDestinations(s, grunt.id).map((d) => d.spaceId);
    expect(dests).toContain("3,2");
    s = act(s, "P1", {
      type: "MOVE",
      unitId: grunt.id,
      destinationId: "3,2",
    });
    expect(s.units.find((u) => u.id === grunt.id)?.spaceId).toBe("3,2");
  });

  it("Tank moves up to two orthogonal spaces", () => {
    let s = createGame();
    s = deploy(s, "P1", {
      type: "DEPLOY",
      unitType: "tank",
      destinationId: "4,1",
      attachment: "cannon",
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
    s = act(s, "P1", { type: "CHOOSE_PATTERN", pattern: "1M2D" });
    const tank = s.units.find((u) => u.type === "tank")!;
    const dests = legalMoveDestinations(s, tank.id).map((d) => d.spaceId);
    expect(dests).toContain("4,2");
    expect(dests).toContain("4,3");
    expect(dests).not.toContain("4,4");
  });

  it("does not invent aircraft edges from grid adjacency", () => {
    expect(FLIGHT_PATHS).toHaveLength(13);
    let s = createGame();
    s = deploy(s, "P1", {
      type: "DEPLOY",
      unitType: "fighter",
      destinationId: "2,0",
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
    s = act(s, "P1", { type: "CHOOSE_PATTERN", pattern: "1M2D" });
    const fighter = s.units.find((u) => u.type === "fighter")!;
    const dests = legalMoveDestinations(s, fighter.id).map((d) => d.spaceId);
    // From (2,0): connected to (2,6) and (0,2)
    expect(dests.sort()).toEqual(["0,2", "2,6"]);
  });
});

describe("combat and destruction", () => {
  it("Grunt destroys Truck by entering; vehicle permanently removed with attachment", () => {
    let s = createGame();
    s = deploy(s, "P1", {
      type: "DEPLOY",
      unitType: "grunt",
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
      unitType: "truck",
      destinationId: "4,5",
      attachment: "transport",
    });
    s = deploy(s, "P2", {
      type: "DEPLOY",
      unitType: "captain",
      destinationId: "3,5",
    });
    s = deploy(s, "P2", {
      type: "DEPLOY",
      unitType: "grunt",
      destinationId: "5,5",
    });

    // Manually place units adjacent for combat
    const grunt = s.units.find((u) => u.owner === "P1" && u.spaceId === "4,1")!;
    const truck = s.units.find((u) => u.type === "truck")!;
    grunt.spaceId = "4,4";
    truck.spaceId = "4,3";

    s = act(s, "P1", { type: "CHOOSE_PATTERN", pattern: "1M2D" });
    const beforeTransport = s.inventories.P2.transport;
    s = act(s, "P1", {
      type: "MOVE",
      unitId: grunt.id,
      destinationId: "4,3",
    });
    expect(s.units.find((u) => u.id === truck.id)).toBeUndefined();
    expect(s.inventories.P2.transport).toBe(beforeTransport);
  });

  it("returns destroyed Grunt to reinforcements", () => {
    let s = finishSetup();
    const p1Grunt = s.units.find((u) => u.owner === "P1" && u.type === "grunt")!;
    const p2Grunt = s.units.find((u) => u.owner === "P2" && u.type === "grunt")!;
    p1Grunt.spaceId = "3,3";
    p2Grunt.spaceId = "3,4";
    s = act(s, "P1", { type: "CHOOSE_PATTERN", pattern: "1M2D" });
    const before = s.inventories.P2.grunt;
    s = act(s, "P1", {
      type: "MOVE",
      unitId: p1Grunt.id,
      destinationId: "3,4",
    });
    expect(s.inventories.P2.grunt).toBe(before + 1);
  });

  it("enforces aircraft deployment cap of 3", () => {
    let s = createGame();
    s = deploy(s, "P1", {
      type: "DEPLOY",
      unitType: "fighter",
      destinationId: "2,0",
    });
    s = deploy(s, "P1", {
      type: "DEPLOY",
      unitType: "bomber",
      destinationId: "4,0",
    });
    s = deploy(s, "P1", {
      type: "DEPLOY",
      unitType: "fighter",
      destinationId: "6,0",
    });
    // Finish P2 setup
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
    s = act(s, "P1", { type: "CHOOSE_PATTERN", pattern: "1M2D" });
    // Move fighter away so space free, then try 4th aircraft after moves
    const fighter = s.units.find((u) => u.type === "fighter" && u.spaceId === "2,0")!;
    s = act(s, "P1", {
      type: "MOVE",
      unitId: fighter.id,
      destinationId: "2,6",
    });
    // Destroy the moved fighter so board is empty at 2,0 — still cannot redeploy
    s.units = s.units.filter((u) => u.id !== fighter.id);
    const fourth = applyCommand(s, "P1", {
      type: "DEPLOY",
      unitType: "fighter",
      destinationId: "2,0",
    });
    expect(fourth.ok).toBe(false);
  });
});

describe("Anti-Air and aircraft combat", () => {
  it("blocks a path when Anti-Air sits on intersected ground", () => {
    let s = createGame();
    s = deploy(s, "P1", {
      type: "DEPLOY",
      unitType: "fighter",
      destinationId: "2,0",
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
      unitType: "tank",
      destinationId: "4,5",
      attachment: "anti-air",
    });
    s = deploy(s, "P2", {
      type: "DEPLOY",
      unitType: "captain",
      destinationId: "3,5",
    });
    s = deploy(s, "P2", {
      type: "DEPLOY",
      unitType: "grunt",
      destinationId: "5,5",
    });
    // Place AA on vertical path intersection (2,3)
    const aa = s.units.find((u) => u.attachment === "anti-air")!;
    aa.spaceId = "2,3";
    s = act(s, "P1", { type: "CHOOSE_PATTERN", pattern: "1M2D" });
    const fighter = s.units.find((u) => u.type === "fighter")!;
    const dests = legalMoveDestinations(s, fighter.id).map((d) => d.spaceId);
    expect(dests).not.toContain("2,6");
    expect(dests).toContain("0,2");
  });
});

describe("Captain drag", () => {
  it("drags adjacent friendly Gruntz in the same direction", () => {
    let s = finishSetup();
    const captain = s.units.find((u) => u.owner === "P1" && u.type === "captain")!;
    const grunt = s.units.find((u) => u.owner === "P1" && u.spaceId === "3,1")!;
    // Captain at 4,1, grunt at 3,1 — move captain to 4,2 (down)
    const events: Parameters<typeof resolveCaptainDrag>[4] = [];
    const draft = structuredClone(s) as GameState;
    const cap = draft.units.find((u) => u.id === captain.id)!;
    const result = resolveCaptainDrag(draft, cap, "4,1", "4,2", events);
    expect(result.ok).toBe(true);
    const dragged = draft.units.find((u) => u.id === grunt.id)!;
    expect(dragged.spaceId).toBe("3,2");
  });

  it("lets a Captain step onto a friendly Grunt that is dragged forward", () => {
    let s = finishSetup();
    s = act(s, "P1", { type: "CHOOSE_PATTERN", pattern: "1M2D" });
    const captain = s.units.find(
      (u) => u.owner === "P1" && u.type === "captain",
    )!;
    const grunt = s.units.find((u) => u.owner === "P1" && u.type === "grunt")!;
    captain.spaceId = "2,1";
    grunt.spaceId = "3,1";
    s.units = s.units.filter(
      (u) => u.id === captain.id || u.id === grunt.id,
    );

    const result = applyCommand(s, "P1", {
      type: "MOVE",
      unitId: captain.id,
      destinationId: "3,1",
    });
    expect(result.ok, result.error?.message).toBe(true);
    expect(
      result.state.units.find((u) => u.id === captain.id)!.spaceId,
    ).toBe("3,1");
    expect(result.state.units.find((u) => u.id === grunt.id)!.spaceId).toBe(
      "4,1",
    );
  });

  it("refuses a Captain step-onto when another friendly Grunt blocks the drag", () => {
    let s = finishSetup();
    s = act(s, "P1", { type: "CHOOSE_PATTERN", pattern: "1M2D" });
    const captain = s.units.find(
      (u) => u.owner === "P1" && u.type === "captain",
    )!;
    const grunt = s.units.find(
      (u) => u.owner === "P1" && u.type === "grunt" && u.spaceId === "3,1",
    )!;
    const blocker = s.units.find(
      (u) => u.owner === "P1" && u.type === "grunt" && u.id !== grunt.id,
    )!;
    captain.spaceId = "2,1";
    grunt.spaceId = "3,1";
    blocker.spaceId = "4,1";
    s.units = s.units.filter(
      (u) =>
        u.id === captain.id || u.id === grunt.id || u.id === blocker.id,
    );

    const result = applyCommand(s, "P1", {
      type: "MOVE",
      unitId: captain.id,
      destinationId: "3,1",
    });
    expect(result.ok).toBe(false);
    expect(result.state).toBe(s);
  });

  it("lets a Captain step onto a Grunt that attacks in the drag direction", () => {
    let s = finishSetup();
    s = act(s, "P1", { type: "CHOOSE_PATTERN", pattern: "1M2D" });
    const captain = s.units.find(
      (u) => u.owner === "P1" && u.type === "captain",
    )!;
    const grunt = s.units.find((u) => u.owner === "P1" && u.type === "grunt")!;
    const enemy = s.units.find(
      (u) => u.owner === "P2" && u.type === "grunt",
    )!;
    captain.spaceId = "2,1";
    grunt.spaceId = "3,1";
    enemy.spaceId = "4,1";
    s.units = s.units.filter(
      (u) => u.id === captain.id || u.id === grunt.id || u.id === enemy.id,
    );

    const result = applyCommand(s, "P1", {
      type: "MOVE",
      unitId: captain.id,
      destinationId: "3,1",
    });
    expect(result.ok, result.error?.message).toBe(true);
    expect(
      result.state.units.find((u) => u.id === captain.id)!.spaceId,
    ).toBe("3,1");
    expect(result.state.units.find((u) => u.id === grunt.id)!.spaceId).toBe(
      "4,1",
    );
    expect(result.state.units.some((u) => u.id === enemy.id)).toBe(false);
  });

  it("lets a Captain win by stepping onto a friendly Grunt on the enemy HQ", () => {
    let s = finishSetup();
    s = act(s, "P1", { type: "CHOOSE_PATTERN", pattern: "1M2D" });
    const captain = s.units.find(
      (u) => u.owner === "P1" && u.type === "captain",
    )!;
    const grunt = s.units.find((u) => u.owner === "P1" && u.type === "grunt")!;
    captain.spaceId = "5,5";
    grunt.spaceId = "4,5"; // P2 HQ
    s.units = s.units.filter(
      (u) => u.id === captain.id || u.id === grunt.id,
    );

    const result = applyCommand(s, "P1", {
      type: "MOVE",
      unitId: captain.id,
      destinationId: "4,5",
    });
    expect(result.ok, result.error?.message).toBe(true);
    expect(result.state.winner).toBe("P1");
    expect(result.state.units.find((u) => u.id === grunt.id)!.spaceId).toBe(
      "3,5",
    );
  });

  it("makes Captain move illegal if friendly Grunt remains on destination", () => {
    let s = finishSetup();
    s = act(s, "P1", { type: "CHOOSE_PATTERN", pattern: "1M2D" });
    const captain = s.units.find((u) => u.owner === "P1" && u.type === "captain")!;
    // Place a friendly grunt on 4,2 that cannot leave (blocked)
    const other = s.units.find((u) => u.owner === "P1" && u.spaceId === "5,1")!;
    other.spaceId = "4,2";
    // Adjacent grunt at 3,1 would try to go to 3,2 — fine
    // Grunt on destination 4,2: drag direction is (0,1) so it would try 4,3
    // Make 4,3 inaccessible by putting a friendly tank there that blocks...
    // Simpler: put grunt ON destination and give it nowhere — if destination is
    // captain's destination and grunt is THERE already, drag moves it to 4,3.
    // To leave it on destination, put an enemy it cannot attack at 4,3? Captain's
    // grunt can attack trucks/grunts/captains. Put a tank without being attackable.
    // Place P2 tank at 4,3 so dragged grunt from 4,2 cannot enter (grunt cannot attack tank).
    s.units.push({
      id: "tank-block",
      owner: "P2",
      type: "tank",
      spaceId: "4,3",
      attachment: "transport",
    });
    const result = applyCommand(s, "P1", {
      type: "MOVE",
      unitId: captain.id,
      destinationId: "4,2",
    });
    expect(result.ok).toBe(false);
  });
});

describe("victory", () => {
  it("Captain entering enemy HQ wins immediately", () => {
    let s = finishSetup();
    const captain = s.units.find((u) => u.owner === "P1" && u.type === "captain")!;
    const enemyCaptain = s.units.find(
      (u) => u.owner === "P2" && u.type === "captain",
    )!;
    captain.spaceId = "4,4";
    enemyCaptain.spaceId = "3,5"; // vacate HQ
    s = act(s, "P1", { type: "CHOOSE_PATTERN", pattern: "1M2D" });
    s = act(s, "P1", {
      type: "MOVE",
      unitId: captain.id,
      destinationId: "4,5",
    });
    expect(s.phase).toBe("game-over");
    expect(s.winner).toBe("P1");
    const blocked = applyCommand(s, "P1", {
      type: "DEPLOY",
      unitType: "grunt",
      destinationId: "2,1",
    });
    expect(blocked.ok).toBe(false);
  });

  it("awards stars for holding Control Points after Deploy", () => {
    let s = finishSetup();
    // Place P1 captain and grunt on two CPs
    const captain = s.units.find((u) => u.owner === "P1" && u.type === "captain")!;
    const g1 = s.units.find((u) => u.owner === "P1" && u.spaceId === "3,1")!;
    const g2 = s.units.find((u) => u.owner === "P1" && u.spaceId === "5,1")!;
    captain.spaceId = "2,3";
    g1.spaceId = "4,3";
    g2.spaceId = "1,1"; // not CP
    s = act(s, "P1", { type: "CHOOSE_PATTERN", pattern: "1M2D" });
    // Need a move then two deploys — move a unit that can move
    s = act(s, "P1", {
      type: "MOVE",
      unitId: g2.id,
      destinationId: "1,2",
    });
    s = act(s, "P1", {
      type: "DEPLOY",
      unitType: "grunt",
      destinationId: "2,1",
    });
    s = act(s, "P1", {
      type: "DEPLOY",
      unitType: "grunt",
      destinationId: "6,1",
    });
    expect(s.stars.P1).toBe(1);
  });

  it("awards 2 stars for holding all three CPs", () => {
    let s = finishSetup();
    const captain = s.units.find((u) => u.owner === "P1" && u.type === "captain")!;
    const g1 = s.units.find((u) => u.owner === "P1" && u.spaceId === "3,1")!;
    const g2 = s.units.find((u) => u.owner === "P1" && u.spaceId === "5,1")!;
    captain.spaceId = "2,3";
    g1.spaceId = "4,3";
    g2.spaceId = "6,3";
    s = act(s, "P1", { type: "CHOOSE_PATTERN", pattern: "1M2D" });
    // Move then skip deploys if needed — still have reinforcements
    // Move captain off? Keep CPs held. Move is required first — move nothing off CP.
    // Deploy a tiny step: move is mandatory. Move g2 is on CP — move away and back would need 2 moves.
    // Use pattern 1M2D: move a newly... place a 4th unit? Only 3 on board.
    // Add a spare grunt on backline via cheating inventory placement:
    s.units.push({
      id: "spare",
      owner: "P1",
      type: "grunt",
      spaceId: "1,1",
    });
    s = act(s, "P1", {
      type: "MOVE",
      unitId: "spare",
      destinationId: "1,2",
    });
    s = act(s, "P1", {
      type: "DEPLOY",
      unitType: "grunt",
      destinationId: "2,1",
    });
    s = act(s, "P1", {
      type: "DEPLOY",
      unitType: "grunt",
      destinationId: "6,1",
    });
    expect(s.stars.P1).toBe(2);
  });
});

describe("draw and rematch", () => {
  it("supports mutual draw", () => {
    let s = finishSetup();
    s = act(s, "P1", { type: "PROPOSE_DRAW" });
    expect(s.drawProposedBy).toBe("P1");
    s = act(s, "P2", { type: "ACCEPT_DRAW" });
    expect(s.winner).toBe("draw");
    expect(s.phase).toBe("game-over");
  });

  it("REMATCH creates a fresh game", () => {
    let s = finishSetup();
    s = act(s, "P1", { type: "PROPOSE_DRAW" });
    s = act(s, "P2", { type: "ACCEPT_DRAW" });
    s = act(s, "P1", { type: "REMATCH" });
    expect(s.phase).toBe("setup-p1");
    expect(s.units).toHaveLength(0);
  });
});

describe("map occupancy layers", () => {
  it("keeps ground and air occupancy separate", () => {
    expect(BOARD_BY_ID.get(spaceId(2, 0))?.terrain).toBe("air");
    expect(BOARD_BY_ID.get(spaceId(2, 1))?.terrain).toBe("ground");
  });
});

describe("legalCommands", () => {
  it("lists only applying commands in setup", () => {
    const s = createGame();
    const cmds = legalCommands(s);
    expect(cmds.length).toBeGreaterThan(0);
    for (const cmd of cmds) {
      const result = applyCommand(s, s.activePlayer, cmd);
      expect(result.ok, result.error?.message).toBe(true);
    }
    expect(cmds.every((c) => c.type === "DEPLOY")).toBe(true);
    expect(
      cmds.some(
        (c) =>
          c.type === "DEPLOY" && c.destinationId === "2,3", // Control Point
      ),
    ).toBe(false);
  });

  it("lists pattern choices after setup", () => {
    const s = finishSetup();
    const cmds = legalCommands(s);
    expect(cmds).toEqual([
      { type: "CHOOSE_PATTERN", pattern: "1M2D" },
      { type: "CHOOSE_PATTERN", pattern: "2M1D" },
    ]);
    for (const cmd of cmds) {
      expect(applyCommand(s, "P1", cmd).ok).toBe(true);
    }
  });

  it("lists moves that apply; excludes draw/rematch", () => {
    let s = finishSetup();
    s = act(s, "P1", { type: "CHOOSE_PATTERN", pattern: "1M2D" });
    const cmds = legalCommands(s);
    expect(cmds.length).toBeGreaterThan(0);
    expect(cmds.every((c) => c.type === "MOVE")).toBe(true);
    expect(cmds.some((c) => c.type === "PROPOSE_DRAW")).toBe(false);
    for (const cmd of cmds) {
      expect(applyCommand(s, "P1", cmd).ok).toBe(true);
    }
  });

  it("returns SKIP when no legal move exists", () => {
    let s = finishSetup();
    // Clear all units belonging to P1 so no moves exist
    s = {
      ...s,
      units: s.units.filter((u) => u.owner !== "P1"),
      phase: "act",
      pattern: "1M2D",
      slots: ["move", "deploy", "deploy"],
      slotIndex: 0,
      activePlayer: "P1",
    };
    expect(canSkip(s, "P1")).toBe(true);
    expect(legalCommands(s)).toEqual([{ type: "SKIP" }]);
    expect(applyCommand(s, "P1", { type: "SKIP" }).ok).toBe(true);
  });
});

describe("truck and transport deploy", () => {
  it("Truck moves up to three straight spaces", () => {
    let s = createGame();
    s = deploy(s, "P1", {
      type: "DEPLOY",
      unitType: "truck",
      destinationId: "4,1",
      attachment: "cannon",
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
    s = act(s, "P1", { type: "CHOOSE_PATTERN", pattern: "1M2D" });
    const truck = s.units.find((u) => u.type === "truck")!;
    const dests = legalMoveDestinations(s, truck.id).map((d) => d.spaceId);
    expect(dests).toContain("4,4");
    expect(dests).not.toContain("4,5");
  });

  it("allows Transport-adjacent Grunt deployment off Backline", () => {
    let s = createGame();
    s = deploy(s, "P1", {
      type: "DEPLOY",
      unitType: "truck",
      destinationId: "4,1",
      attachment: "transport",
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
    // Move transport forward then deploy adjacent
    const truck = s.units.find((u) => u.type === "truck")!;
    truck.spaceId = "4,2";
    s = act(s, "P1", { type: "CHOOSE_PATTERN", pattern: "1M2D" });
    s = act(s, "P1", {
      type: "MOVE",
      unitId: truck.id,
      destinationId: "4,3",
    });
    // 4,3 is a CP — cannot deploy there; deploy to 3,2 or 3,3 adjacent to transport at 4,3
    // Transport now at 4,3 (CP). Adjacent non-CP: 3,2, 3,3, 3,4, 4,2, 4,4, 5,2, 5,3, 5,4
    s = act(s, "P1", {
      type: "DEPLOY",
      unitType: "grunt",
      destinationId: "3,2",
    });
    expect(s.units.some((u) => u.type === "grunt" && u.spaceId === "3,2")).toBe(
      true,
    );
  });
});
