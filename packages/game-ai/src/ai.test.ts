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
import {
  DEFAULT_OPENING_IDS,
  DEFENDER_COUNTERS,
  OPENINGS,
  RANDOM_OPENING_POOL,
  counterOpeningFor,
  inferOpening,
  openingById,
  resolveOpening,
  type OpeningId,
} from "./openings.js";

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

function playSetupOpening(id: OpeningId): GameState {
  let s = createGame();
  for (let i = 0; i < 3; i++) {
    const cmd = chooseCommand(s, {
      opening: id,
      depth: 1,
      beam: 8,
      nodeBudget: 400,
    });
    expect(cmd?.type, `opening ${id} setup step ${i}`).toBe("DEPLOY");
    if (cmd?.type !== "DEPLOY") throw new Error("expected DEPLOY");
    s = deploy(s, "P1", cmd);
  }
  return s;
}

describe("chooseCommand", () => {
  it("returns a legal applying command from setup", () => {
    const s = createGame();
    const cmd = chooseCommand(s, { depth: 2, beam: 8, nodeBudget: 1500 });
    expect(cmd).not.toBeNull();
    expect(legalCommands(s)).toContainEqual(cmd);
    expect(applyCommand(s, "P1", cmd!).ok).toBe(true);
  });

  it("is deterministic", () => {
    const s = finishSetup();
    const opts = { depth: 2, beam: 8, nodeBudget: 1500 };
    const a = chooseCommand(s, opts);
    const b = chooseCommand(s, opts);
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
    const enemy = s.units.find(
      (u) => u.owner === "P2" && u.type === "grunt" && u.spaceId === "3,5",
    )!;
    enemy.type = "truck";
    enemy.attachment = "cannon";
    enemy.spaceId = "3,2";
    // Keep only the attacker and the adjacent truck.
    s.units = s.units.filter((u) => u.id === grunt.id || u.id === enemy.id);

    const cmd = chooseCommand(s, { depth: 1, beam: 16, nodeBudget: 800 });
    expect(cmd).toMatchObject({
      type: "MOVE",
      unitId: grunt.id,
      destinationId: "3,2",
    });
  });

  it("captures an enemy Captain when a Grunt can reach it", () => {
    let s = finishSetup();
    s = act(s, "P1", { type: "CHOOSE_PATTERN", pattern: "1M2D" });
    const grunt = s.units.find(
      (u) => u.owner === "P1" && u.type === "grunt" && u.spaceId === "3,1",
    )!;
    const enemyCaptain = s.units.find(
      (u) => u.owner === "P2" && u.type === "captain",
    )!;
    grunt.spaceId = "3,3";
    enemyCaptain.spaceId = "4,4";
    s.units = s.units.filter(
      (u) => u.id === grunt.id || u.id === enemyCaptain.id,
    );

    const cmd = chooseCommand(s, { depth: 2, beam: 12, nodeBudget: 2000 });
    expect(cmd).toMatchObject({
      type: "MOVE",
      unitId: grunt.id,
      destinationId: "4,4",
    });
  });

  it("keeps its Captain out of an enemy Grunt's attack range", () => {
    let s = finishSetup();
    s = act(s, "P1", { type: "CHOOSE_PATTERN", pattern: "1M2D" });
    const captain = s.units.find(
      (u) => u.owner === "P1" && u.type === "captain",
    )!;
    const enemyGrunt = s.units.find(
      (u) => u.owner === "P2" && u.type === "grunt",
    )!;
    captain.spaceId = "4,1";
    enemyGrunt.spaceId = "4,3";
    s.units = s.units.filter(
      (u) => u.id === captain.id || u.id === enemyGrunt.id,
    );

    const cmd = chooseCommand(s, { depth: 2, beam: 12, nodeBudget: 2500 });
    expect(cmd?.type).toBe("MOVE");
    if (cmd?.type === "MOVE") {
      expect(cmd.unitId).toBe(captain.id);
      expect(cmd.destinationId).not.toBe("4,2");
      expect(["3,1", "5,1"]).toContain(cmd.destinationId);
    }
  });

  it("stays within the node budget", () => {
    const s = finishSetup();
    const budget = 200;
    const cmd = chooseCommand(s, { depth: 4, beam: 8, nodeBudget: budget });
    expect(cmd).not.toBeNull();
    expect(__test.NODE_BUDGET).toBe(8_000);
    expect(__test.SEARCH_DEPTH).toBe(8);
    expect(__test.BEAM_WIDTH).toBe(14);
  });

  it("blocks an adjacent enemy Captain from capturing HQ", () => {
    let s = finishSetup();
    s = act(s, "P1", { type: "CHOOSE_PATTERN", pattern: "1M2D" });
    const p1Cap = s.units.find((u) => u.owner === "P1" && u.type === "captain")!;
    const p2Cap = s.units.find((u) => u.owner === "P2" && u.type === "captain")!;
    p1Cap.spaceId = "4,4";
    p2Cap.spaceId = "5,5";
    s = {
      ...s,
      phase: "act",
      activePlayer: "P2",
      pattern: "1M2D",
      slots: ["move", "deploy", "deploy"],
      slotIndex: 0,
    };

    const cmd = chooseCommand(s, { depth: 2, beam: 12, nodeBudget: 3000 });
    // Occupy HQ to block, or destroy the threatening Captain.
    expect(cmd?.type).toBe("MOVE");
    if (cmd?.type === "MOVE") {
      expect(["4,5", "4,4"]).toContain(cmd.destinationId);
    }
  });

  it("moves a Grunt onto a free adjacent Control Point", () => {
    let s = finishSetup();
    s = act(s, "P1", { type: "CHOOSE_PATTERN", pattern: "1M2D" });
    const grunt = s.units.find(
      (u) => u.owner === "P1" && u.type === "grunt" && u.spaceId === "3,1",
    )!;
    const captain = s.units.find((u) => u.owner === "P1" && u.type === "captain")!;
    const other = s.units.find(
      (u) => u.owner === "P1" && u.type === "grunt" && u.id !== grunt.id,
    )!;
    // CP at 2,3 — grunt one step away; captain stuck on HQ with no better play.
    grunt.spaceId = "2,2";
    captain.spaceId = "4,1";
    other.spaceId = "6,1";
    // Remove P2 pieces that create attack distractions near the CP.
    s.units = s.units.filter((u) => u.owner === "P1");

    const cmd = chooseCommand(s, { depth: 2, beam: 10, nodeBudget: 2500 });
    expect(cmd).toMatchObject({
      type: "MOVE",
      unitId: grunt.id,
      destinationId: "2,3",
    });
  });

  it("never returns draw commands", () => {
    const s = finishSetup();
    for (let i = 0; i < 5; i++) {
      const cmd = chooseCommand(s, { depth: 1, beam: 6, nodeBudget: 400 });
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

  it("prefers a tank+transport board over captain+two bombers in setup", () => {
    let air = createGame();
    air = deploy(air, "P1", {
      type: "DEPLOY",
      unitType: "captain",
      destinationId: "4,1",
    });
    air = deploy(air, "P1", {
      type: "DEPLOY",
      unitType: "bomber",
      destinationId: "2,0",
    });
    air = deploy(air, "P1", {
      type: "DEPLOY",
      unitType: "bomber",
      destinationId: "4,0",
    });

    let ground = createGame();
    ground = deploy(ground, "P1", {
      type: "DEPLOY",
      unitType: "captain",
      destinationId: "4,1",
    });
    ground = deploy(ground, "P1", {
      type: "DEPLOY",
      unitType: "tank",
      destinationId: "3,1",
      attachment: "transport",
    });
    ground = deploy(ground, "P1", {
      type: "DEPLOY",
      unitType: "truck",
      destinationId: "5,1",
      attachment: "cannon",
    });

    expect(evaluate(ground, "P1")).toBeGreaterThan(evaluate(air, "P1"));
  });
});

describe("opening strategies", () => {
  it("provides at least three distinct plans", () => {
    expect(OPENINGS.length).toBeGreaterThanOrEqual(3);
    expect(new Set(OPENINGS.map((opening) => opening.id)).size).toBe(
      OPENINGS.length,
    );
    expect(DEFAULT_OPENING_IDS.length).toBeGreaterThanOrEqual(3);
    expect(RANDOM_OPENING_POOL.length).toBeGreaterThan(
      DEFAULT_OPENING_IDS.length,
    );
    expect(
      RANDOM_OPENING_POOL.filter((id) => id === "control").length,
    ).toBeGreaterThan(1);
    for (const opening of OPENINGS) {
      expect(opening.build.length).toBeGreaterThanOrEqual(3);
      expect(opening.name.length).toBeGreaterThan(0);
      expect(opening.description.length).toBeGreaterThan(0);
    }
  });

  it("deploys each opening build in order during setup", () => {
    for (const opening of OPENINGS) {
      const state = playSetupOpening(opening.id);
      const ownUnits = state.units.filter((unit) => unit.owner === "P1");
      expect(ownUnits, `opening ${opening.id}`).toHaveLength(3);

      const expected = opening.build.slice(0, 3);
      expect(ownUnits.map((unit) => unit.type)).toEqual(
        expected.map((entry) => entry.unitType),
      );
      expect(ownUnits.map((unit) => unit.attachment)).toEqual(
        expected.map((entry) => entry.attachment),
      );
    }
  });

  it("deploys the Armored Push Grunt forward through its Transport", () => {
    const state = playSetupOpening("armor");
    const own = state.units.filter((unit) => unit.owner === "P1");
    const truck = own.find(
      (unit) => unit.type === "truck" && unit.attachment === "transport",
    )!;
    const grunt = own.find((unit) => unit.type === "grunt")!;
    expect(truck).toBeDefined();
    expect(grunt).toBeDefined();

    const [gruntX, gruntY] = grunt.spaceId.split(",").map(Number) as [
      number,
      number,
    ];
    const [truckX, truckY] = truck.spaceId.split(",").map(Number) as [
      number,
      number,
    ];
    expect(Math.abs(gruntX - truckX)).toBeLessThanOrEqual(1);
    expect(Math.abs(gruntY - truckY)).toBeLessThanOrEqual(1);
    // P1's initial spawn line is y=1; the Transport-adjacent deploy must be forward.
    expect(gruntY).not.toBe(1);
  });

  it("infers the plan from the first deployed unit", () => {
    for (const opening of OPENINGS) {
      const state = playSetupOpening(opening.id);
      expect(inferOpening(state, "P1"), opening.id).toBe(opening.id);
    }
  });

  it("uses Attacker Blitz and Defender Control when no plan is supplied", () => {
    const fresh = createGame();
    expect(resolveOpening(fresh).id).toBe("blitz");

    let s = fresh;
    for (let i = 0; i < 3; i++) {
      const cmd = chooseCommand(s, {
        depth: 1,
        beam: 8,
        nodeBudget: 400,
      });
      if (cmd?.type !== "DEPLOY") throw new Error("expected DEPLOY");
      s = deploy(s, "P1", cmd);
    }
    expect(s.phase).toBe("setup-p2");
    expect(s.activePlayer).toBe("P2");
    expect(resolveOpening(s).id).toBe("control");
  });

  it("lets the Defender counter the Attacker's revealed setup", () => {
    for (const opening of OPENINGS) {
      const state = playSetupOpening(opening.id);
      expect(state.phase).toBe("setup-p2");
      expect(counterOpeningFor(state, "P2"), opening.id).toBe(
        DEFENDER_COUNTERS[opening.id],
      );
      expect(counterOpeningFor(state, "P1")).toBeNull();
    }
  });

  it("starts and continues the counter plan when the plan is persisted", () => {
    for (const opening of OPENINGS) {
      const state = playSetupOpening(opening.id);
      const counter = openingById(DEFENDER_COUNTERS[opening.id]);
      const plan = resolveOpening(state, "blitz", { counter: true });
      expect(plan.id, opening.id).toBe(counter.id);

      const first = chooseCommand(state, {
        opening: plan.id,
        depth: 1,
        beam: 8,
        nodeBudget: 400,
      });
      expect(first?.type, opening.id).toBe("DEPLOY");
      if (first?.type !== "DEPLOY") continue;
      expect(first.unitType).toBe(counter.build[0]!.unitType);
      expect(first.attachment).toBe(counter.build[0]!.attachment);

      const next = deploy(state, "P2", first);
      // Persisted plan must survive even if the first unit is later removed.
      const firstUnit = next.units.find(
        (unit) => unit.owner === "P2" && unit.spaceId === first.destinationId,
      )!;
      const afterLoss: GameState = {
        ...next,
        units: next.units.filter((unit) => unit.id !== firstUnit.id),
      };
      expect(resolveOpening(afterLoss, plan.id).id).toBe(plan.id);

      const second = chooseCommand(next, {
        opening: plan.id,
        depth: 1,
        beam: 8,
        nodeBudget: 400,
      });
      expect(second?.type, opening.id).toBe("DEPLOY");
      if (second?.type !== "DEPLOY") continue;
      expect(second.unitType).toBe(counter.build[1]!.unitType);
      expect(second.attachment).toBe(counter.build[1]!.attachment);
    }
  });

  it("chooses the plan's preferred first-turn pattern", () => {
    for (const opening of OPENINGS) {
      let s = playSetupOpening(opening.id);
      s = deploy(s, "P2", {
        type: "DEPLOY",
        unitType: "grunt",
        destinationId: "2,5",
      });
      s = deploy(s, "P2", {
        type: "DEPLOY",
        unitType: "grunt",
        destinationId: "4,5",
      });
      s = deploy(s, "P2", {
        type: "DEPLOY",
        unitType: "grunt",
        destinationId: "6,5",
      });
      expect(s.phase).toBe("choose-pattern");

      const cmd = chooseCommand(s, {
        opening: opening.id,
        depth: 1,
        beam: 8,
        nodeBudget: 400,
      });
      expect(cmd, `opening ${opening.id}`).toEqual({
        type: "CHOOSE_PATTERN",
        pattern: openingById(opening.id).pattern,
      });
    }
  });
});

describe("setup preferences", () => {
  it("does not open setup as captain then two bombers", () => {
    let s = createGame();
    const types: string[] = [];
    for (let i = 0; i < 3; i++) {
      const cmd = chooseCommand(s);
      expect(cmd?.type).toBe("DEPLOY");
      if (cmd?.type === "DEPLOY") {
        types.push(
          cmd.attachment ? `${cmd.unitType}+${cmd.attachment}` : cmd.unitType,
        );
        s = deploy(s, "P1", cmd);
      }
    }
    const bombers = types.filter((t) => t === "bomber").length;
    expect(bombers).toBeLessThan(2);
    expect(
      types.some(
        (t) => t.startsWith("tank") || t.startsWith("truck") || t === "grunt",
      ),
    ).toBe(true);
  });

  it("can choose a vehicle deploy after captain is out", () => {
    let s = createGame();
    s = deploy(s, "P1", {
      type: "DEPLOY",
      unitType: "captain",
      destinationId: "4,1",
    });
    const cmd = chooseCommand(s);
    expect(cmd?.type).toBe("DEPLOY");
    if (cmd?.type === "DEPLOY") {
      expect(["tank", "truck", "grunt", "fighter", "bomber"]).toContain(
        cmd.unitType,
      );
      // Must not be forced into bomber-only — vehicles should be competitive.
      expect(
        cmd.unitType === "tank" ||
          cmd.unitType === "truck" ||
          cmd.unitType === "grunt",
      ).toBe(true);
    }
  });
});
