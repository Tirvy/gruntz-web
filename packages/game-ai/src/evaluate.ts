import {
  CONTROL_POINT_HOLDERS,
  CONTROL_POINT_IDS,
  FLIGHT_PATHS,
  HQ_BY_OWNER,
  spaceId as makeId,
  type PlayerId,
} from "@gruntz/game-data";
import {
  countHeldControlPoints,
  legalMoveDestinations,
  opponent,
  type GameState,
  type Unit,
} from "@gruntz/game-engine";
import type { Opening } from "./openings.js";
import {
  DEFAULT_TUNING_PARAMS,
  type TuningParams,
} from "./params.js";

const WIN = 1_000_000;

const UNIT_VALUE: Record<string, number> = {
  grunt: 10,
  captain: 90,
  tank: 42,
  truck: 34,
  fighter: 46,
  bomber: 46,
};

const ATTACHMENT_VALUE: Record<string, number> = {
  cannon: 15,
  transport: 20,
  "anti-air": 18,
};

interface EvalWeights {
  hq: number;
  cp: number;
  material: number;
  air: number;
}

const NEUTRAL_FOCUS: EvalWeights = {
  hq: 1,
  cp: 1,
  material: 1,
  air: 1,
};

function focusMultipliers(opening?: Opening): EvalWeights {
  if (!opening) return NEUTRAL_FOCUS;
  switch (opening.focus) {
    case "hq":
      return { hq: 1.55, cp: 0.9, material: 1, air: 1 };
    case "control":
      return { hq: 0.9, cp: 1.5, material: 0.95, air: 1 };
    case "armor":
      return { hq: 1, cp: 1, material: 1.2, air: 0.9 };
    case "air":
      return { hq: 1, cp: 0.95, material: 1.05, air: 1.4 };
    default:
      return NEUTRAL_FOCUS;
  }
}

function weightsFor(
  opening: Opening | undefined,
  params: TuningParams,
): EvalWeights {
  const multiplier = focusMultipliers(opening);
  return {
    hq: params.hqWeight * multiplier.hq,
    cp: params.cpWeight * multiplier.cp,
    material: params.materialWeight * multiplier.material,
    air: params.airWeight * multiplier.air,
  };
}

function parseXy(spaceId: string): { x: number; y: number } | null {
  const [xs, ys] = spaceId.split(",");
  const x = Number(xs);
  const y = Number(ys);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return { x, y };
}

function manhattan(a: string, b: string): number {
  const pa = parseXy(a);
  const pb = parseXy(b);
  if (!pa || !pb) return 20;
  return Math.abs(pa.x - pb.x) + Math.abs(pa.y - pb.y);
}

function materialFor(state: GameState, player: PlayerId): number {
  const inv = state.inventories[player]!;
  let total =
    inv.grunt * (UNIT_VALUE.grunt ?? 0) +
    inv.captain * (UNIT_VALUE.captain ?? 0) +
    inv.tank * (UNIT_VALUE.tank ?? 0) +
    inv.truck * (UNIT_VALUE.truck ?? 0) +
    inv.aircraft * (UNIT_VALUE.fighter ?? 0) +
    inv.cannon * (ATTACHMENT_VALUE.cannon ?? 0) +
    inv.transport * (ATTACHMENT_VALUE.transport ?? 0) +
    inv.antiAir * (ATTACHMENT_VALUE["anti-air"] ?? 0);

  for (const unit of state.units) {
    if (unit.owner !== player) continue;
    total += UNIT_VALUE[unit.type] ?? 0;
    if (unit.attachment) {
      total += ATTACHMENT_VALUE[unit.attachment] ?? 0;
    }
  }
  return total;
}

function compositionFor(
  state: GameState,
  player: PlayerId,
  opening: Opening | undefined,
  params: TuningParams,
): number {
  const own = state.units.filter((unit) => unit.owner === player);
  const types = new Set(own.map((unit) => unit.type));
  let score = 0;

  if (types.has("grunt")) score += 8;
  if (types.has("tank")) score += 14;
  if (types.has("truck")) score += 12;
  if (types.has("fighter")) score += 6;
  if (types.has("bomber")) score += 4;

  const hasTransport = own.some((unit) => unit.attachment === "transport");
  const hasCannonVehicle = own.some(
    (unit) =>
      unit.attachment === "cannon" &&
      (unit.type === "tank" || unit.type === "truck"),
  );
  if (hasTransport) score += 18;
  if (hasCannonVehicle) score += 12;

  // Aircraft are permanently limited, so value them by the targets they face.
  const enemy = state.units.filter((unit) => unit.owner !== player);
  const enemyVehicles = enemy.filter(
    (unit) => unit.type === "tank" || unit.type === "truck",
  ).length;
  const enemyAircraft = enemy.filter(
    (unit) => unit.type === "fighter" || unit.type === "bomber",
  ).length;
  const bombers = own.filter((unit) => unit.type === "bomber").length;
  const fighters = own.filter((unit) => unit.type === "fighter").length;
  score += bombers * Math.min(enemyVehicles, 3) * 6;
  score += fighters * Math.min(enemyAircraft + 1, 3) * 5;

  const tax = opening?.focus === "air" ? 0 : params.aircraftCommitTax;
  score -= (state.aircraftDeployed[player] ?? 0) * tax;
  return score;
}

function captainOf(
  state: GameState,
  player: PlayerId,
): Unit | undefined {
  return state.units.find(
    (unit) => unit.owner === player && unit.type === "captain",
  );
}

function scorerDistance(
  state: GameState,
  player: PlayerId,
  spaceId: string,
): number {
  let best = 12;
  for (const unit of state.units) {
    if (unit.owner !== player) continue;
    if (!(CONTROL_POINT_HOLDERS as readonly string[]).includes(unit.type)) {
      continue;
    }
    best = Math.min(best, manhattan(unit.spaceId, spaceId));
  }
  return best;
}

function cpScoreFor(
  state: GameState,
  player: PlayerId,
  params: TuningParams,
): number {
  const held = countHeldControlPoints(state, player);
  let score = held * params.cpBase;
  if (held >= 2) score += params.cpTwoBonus;
  if (held >= 3) score += params.cpThreeBonus;
  if (held >= 2 && (state.stars[player] ?? 0) >= 2) {
    score += params.cpWinThreat;
  }
  return score;
}

/**
 * Absolute race value for each Control Point: our own scorers' closeness,
 * plus a contest bonus for points the opponent already holds. Evaluated
 * separately for each side and then subtracted, so it stays zero-sum.
 */
function controlRaceFor(
  state: GameState,
  player: PlayerId,
  params: TuningParams,
): number {
  const foe = opponent(player);
  let score = 0;

  for (const cpId of CONTROL_POINT_IDS) {
    const holder = state.units.find((unit) => unit.spaceId === cpId);
    if (holder?.owner === player) continue; // held bonus already counted

    const ownDistance = scorerDistance(state, player, cpId);
    score += (12 - ownDistance) * params.cpRaceWeight;

    if (holder?.owner === foe) {
      const holderIsScorer = (
        CONTROL_POINT_HOLDERS as readonly string[]
      ).includes(holder.type);
      if (holderIsScorer) score += params.cpContestBonus;
    }
  }
  return score;
}

function unitAtSpace(state: GameState, spaceId: string): Unit | undefined {
  return state.units.find((unit) => unit.spaceId === spaceId);
}

function canDeclareAttack(unit: Unit): boolean {
  if (unit.type === "captain") return false;
  if (unit.type === "tank" || unit.type === "truck") {
    return unit.attachment === "cannon";
  }
  return true; // grunt, fighter, bomber
}

function targetValue(target: Unit, params: TuningParams): number {
  if (target.type === "captain") return params.targetCaptain;
  if (target.type === "tank" || target.type === "truck") {
    return params.targetVehicle;
  }
  if (target.type === "fighter" || target.type === "bomber") {
    return params.targetAircraft;
  }
  return params.targetGrunt;
}

interface ThreatInfo {
  score: number;
  captainThreatened: boolean;
  enemyCaptainThreatened: boolean;
}

function threatInfoFor(
  state: GameState,
  perspective: PlayerId,
  params: TuningParams,
): ThreatInfo {
  const foe = opponent(perspective);
  let score = 0;
  let captainThreatened = false;
  let enemyCaptainThreatened = false;

  for (const unit of state.units) {
    if (!canDeclareAttack(unit)) continue;
    const attacks = legalMoveDestinations(state, unit.id).filter(
      (destination) => destination.isAttack,
    );
    if (attacks.length === 0) continue;

    const sign = unit.owner === perspective ? 1 : unit.owner === foe ? -1 : 0;
    if (sign === 0) continue;

    score += sign * attacks.length * params.attackOption;
    for (const attack of attacks) {
      const target = unitAtSpace(state, attack.spaceId);
      if (!target) continue;
      if (sign > 0 && target.owner === foe) {
        score += targetValue(target, params);
        if (target.type === "captain") enemyCaptainThreatened = true;
      } else if (sign < 0 && target.owner === perspective) {
        score -= targetValue(target, params);
        if (target.type === "captain") captainThreatened = true;
      }
    }
  }

  return { score, captainThreatened, enemyCaptainThreatened };
}

function antiAirCoverFor(
  state: GameState,
  player: PlayerId,
  params: TuningParams,
): number {
  const foe = opponent(player);
  const enemyAircraft = state.units.filter(
    (unit) =>
      unit.owner === foe &&
      (unit.type === "fighter" || unit.type === "bomber"),
  );
  if (enemyAircraft.length === 0) return 0;

  const aaTiles = new Set<string>();
  for (const unit of state.units) {
    if (unit.owner !== player || unit.attachment !== "anti-air") continue;
    aaTiles.add(unit.spaceId);
  }
  if (aaTiles.size === 0) return 0;

  let score = 0;
  for (const air of enemyAircraft) {
    const pos = parseXy(air.spaceId);
    if (!pos) continue;
    for (const path of FLIGHT_PATHS) {
      const onPath =
        (path.from.x === pos.x && path.from.y === pos.y) ||
        (path.to.x === pos.x && path.to.y === pos.y);
      if (!onPath) continue;
      for (const tile of path.intersectedGroundTiles) {
        if (aaTiles.has(makeId(tile.x, tile.y))) {
          score += params.aaPathCover;
        }
      }
    }
  }
  return score;
}

function hqScoreFor(
  state: GameState,
  perspective: PlayerId,
  weights: EvalWeights,
  params: TuningParams,
): number {
  const foe = opponent(perspective);
  const myHq = HQ_BY_OWNER[perspective]!;
  const enemyHq = HQ_BY_OWNER[foe]!;
  const myCaptain = captainOf(state, perspective);
  const theirCaptain = captainOf(state, foe);
  const enemyHqOccupant = unitAtSpace(state, enemyHq);
  const myHqOccupant = unitAtSpace(state, myHq);

  let score = 0;

  if (myCaptain) {
    const distance = manhattan(myCaptain.spaceId, enemyHq);
    score +=
      Math.max(0, 14 - distance) * params.hqDistanceWeight * weights.hq;
    if (distance <= 1 && !enemyHqOccupant) {
      score += params.hqCaptureImminent * weights.hq;
    }
    if (enemyHqOccupant) score -= 40;
  } else {
    score -= params.captainPresence;
  }

  if (theirCaptain) {
    const distance = manhattan(theirCaptain.spaceId, myHq);
    score -=
      Math.max(0, 14 - distance) * params.hqDistanceWeight * weights.hq;
    if (distance <= 1 && !myHqOccupant) {
      score -= params.hqCaptureImminent * weights.hq;
    }
  } else {
    score += params.captainPresence;
  }

  if (myHqOccupant) score += params.ownHqOccupiedBonus;
  return score;
}

/**
 * Small scoreless-game nudge that makes each plan play like its stated idea.
 * Once a star is scored, the positional evaluation takes over completely.
 */
function openingProgressFor(
  state: GameState,
  player: PlayerId,
  opening: Opening,
): number {
  if ((state.stars.P1 ?? 0) + (state.stars.P2 ?? 0) > 0) return 0;

  const foe = opponent(player);
  const enemyHq = HQ_BY_OWNER[foe]!;
  let score = 0;

  if (state.pattern === opening.pattern) score += 25;

  switch (opening.focus) {
    case "hq": {
      const captain = captainOf(state, player);
      if (captain) {
        score += Math.max(0, 10 - manhattan(captain.spaceId, enemyHq)) * 4;
        const screen = state.units.filter(
          (unit) => unit.owner === player && unit.type === "grunt",
        );
        for (const grunt of screen) {
          if (manhattan(grunt.spaceId, captain.spaceId) <= 2) score += 7;
        }
      }
      break;
    }
    case "control": {
      for (const cpId of CONTROL_POINT_IDS) {
        const holder = unitAtSpace(state, cpId);
        if (
          holder?.owner === player &&
          (CONTROL_POINT_HOLDERS as readonly string[]).includes(holder.type)
        ) {
          score += 18;
          continue;
        }
        if (holder) continue;
        const distance = scorerDistance(state, player, cpId);
        if (distance <= 2) score += 10 - distance * 3;
      }
      break;
    }
    case "armor": {
      for (const unit of state.units) {
        if (unit.owner !== player) continue;
        if (unit.type !== "tank" && unit.type !== "truck") continue;
        score += Math.max(0, 10 - manhattan(unit.spaceId, enemyHq)) * 3;
        if (unit.attachment === "cannon") score += 8;
        if (unit.attachment === "transport") score += 8;
      }
      break;
    }
    case "air": {
      for (const unit of state.units) {
        if (unit.owner !== player) continue;
        if (unit.type !== "fighter" && unit.type !== "bomber") continue;
        score += Math.max(0, 10 - manhattan(unit.spaceId, enemyHq)) * 3;
      }
      break;
    }
    default:
      break;
  }

  return score;
}

/**
 * Static evaluation from `perspective`'s point of view; higher is better.
 * When `opening` is supplied, that plan's positional weighting is used.
 * `params` lets self-play tuning override numeric weights without changing
 * the rules or the legal command set.
 */
export function evaluate(
  state: GameState,
  perspective: PlayerId,
  opening?: Opening,
  params: TuningParams = DEFAULT_TUNING_PARAMS,
): number {
  if (state.winner === perspective) return WIN;
  if (state.winner === opponent(perspective)) return -WIN;
  if (state.winner === "draw") return 0;

  const foe = opponent(perspective);
  const weights = weightsFor(opening, params);
  const threat = threatInfoFor(state, perspective, params);

  let score = 0;
  score +=
    ((state.stars[perspective] ?? 0) - (state.stars[foe] ?? 0)) *
    params.star;

  score +=
    (cpScoreFor(state, perspective, params) -
      cpScoreFor(state, foe, params)) *
    weights.cp;
  score +=
    (controlRaceFor(state, perspective, params) -
      controlRaceFor(state, foe, params)) *
    weights.cp;

  score +=
    (materialFor(state, perspective) - materialFor(state, foe)) *
    weights.material;
  score +=
    compositionFor(state, perspective, opening, params) -
    compositionFor(state, foe, undefined, params);

  score += threat.score;
  if (threat.captainThreatened) score -= params.captainDanger;
  if (threat.enemyCaptainThreatened) score += params.captainDanger * 0.7;

  score +=
    (antiAirCoverFor(state, perspective, params) -
      antiAirCoverFor(state, foe, params)) *
    weights.air;

  score += hqScoreFor(state, perspective, weights, params);

  if (opening) score += openingProgressFor(state, perspective, opening);

  return score;
}
