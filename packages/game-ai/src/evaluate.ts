import {
  CONTROL_POINT_HOLDERS,
  HQ_BY_OWNER,
  type PlayerId,
} from "@gruntz/game-data";
import {
  countHeldControlPoints,
  opponent,
  type GameState,
  type Unit,
} from "@gruntz/game-engine";

const WIN = 1_000_000;
const STAR = 2_000;
const CONTROL_POINT = 120;

const UNIT_VALUE: Record<string, number> = {
  grunt: 10,
  captain: 80,
  tank: 35,
  truck: 28,
  fighter: 40,
  bomber: 40,
};

const ATTACHMENT_VALUE: Record<string, number> = {
  cannon: 12,
  transport: 18,
  "anti-air": 15,
};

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
    inv.grunt * UNIT_VALUE.grunt! +
    inv.captain * UNIT_VALUE.captain! +
    inv.tank * UNIT_VALUE.tank! +
    inv.truck * UNIT_VALUE.truck! +
    inv.aircraft * UNIT_VALUE.fighter! +
    inv.cannon * ATTACHMENT_VALUE.cannon! +
    inv.transport * ATTACHMENT_VALUE.transport! +
    inv.antiAir * ATTACHMENT_VALUE["anti-air"]!;

  for (const unit of state.units) {
    if (unit.owner !== player) continue;
    total += UNIT_VALUE[unit.type] ?? 0;
    if (unit.attachment) {
      total += ATTACHMENT_VALUE[unit.attachment] ?? 0;
    }
  }
  return total;
}

function captainOf(state: GameState, player: PlayerId): Unit | undefined {
  return state.units.find(
    (u) =>
      u.owner === player &&
      (CONTROL_POINT_HOLDERS as readonly string[]).includes(u.type) &&
      u.type === "captain",
  );
}

/**
 * Static evaluation from `perspective`'s point of view. Higher is better for them.
 */
export function evaluate(state: GameState, perspective: PlayerId): number {
  if (state.winner === perspective) return WIN;
  if (state.winner === opponent(perspective)) return -WIN;
  if (state.winner === "draw") return 0;

  const foe = opponent(perspective);
  let score =
    ((state.stars[perspective] ?? 0) - (state.stars[foe] ?? 0)) * STAR;

  score +=
    (countHeldControlPoints(state, perspective) -
      countHeldControlPoints(state, foe)) *
    CONTROL_POINT;

  score += materialFor(state, perspective) - materialFor(state, foe);

  const myCaptain = captainOf(state, perspective);
  const theirCaptain = captainOf(state, foe);
  const enemyHq = HQ_BY_OWNER[foe]!;
  const myHq = HQ_BY_OWNER[perspective]!;

  if (myCaptain) {
    // Closer to enemy HQ is better.
    score += (12 - manhattan(myCaptain.spaceId, enemyHq)) * 6;
  } else {
    score -= 40;
  }

  if (theirCaptain) {
    // Farther from our HQ is better for us.
    score -= (12 - manhattan(theirCaptain.spaceId, myHq)) * 6;
  } else {
    score += 40;
  }

  return score;
}
