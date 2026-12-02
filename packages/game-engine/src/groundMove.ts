import { BOARD_BY_ID, spaceId as makeId } from "@gruntz/game-data";
import type { GameState, LegalDestination, Unit } from "./types.js";
import { canAttack } from "./combat.js";
import { groundUnitAt, parseSpaceId } from "./helpers.js";

const ORTHO = [
  { dx: 1, dy: 0 },
  { dx: -1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: 0, dy: -1 },
] as const;

const DIAG = [
  { dx: 1, dy: 1 },
  { dx: 1, dy: -1 },
  { dx: -1, dy: 1 },
  { dx: -1, dy: -1 },
] as const;

const ALL_ADJ = [...ORTHO, ...DIAG] as const;

function inBounds(x: number, y: number): boolean {
  return BOARD_BY_ID.has(makeId(x, y));
}

function isGroundPassable(spaceId: string): boolean {
  const space = BOARD_BY_ID.get(spaceId);
  return !!space && space.terrain === "ground";
}

/**
 * Legality of moving a ground unit onto a destination for a single step
 * (or as the end of a straight path step). Returns null if blocked.
 */
export function evaluateGroundStep(
  state: GameState,
  mover: Unit,
  destId: string,
): { legal: boolean; isAttack: boolean } | null {
  if (!isGroundPassable(destId)) return null;
  const occupant = groundUnitAt(state, destId);
  if (!occupant) return { legal: true, isAttack: false };
  if (occupant.owner === mover.owner) return null;
  if (!canAttack(mover, occupant.type)) return null;
  return { legal: true, isAttack: true };
}

/** Whether a Grunt can legally move one step to dest (for Captain drag). */
export function isLegalGruntStep(
  state: GameState,
  grunt: Unit,
  destId: string,
): boolean {
  if (grunt.type !== "grunt") return false;
  const from = parseSpaceId(grunt.spaceId);
  const to = parseSpaceId(destId);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) > 1 || Math.abs(dy) > 1 || (dx === 0 && dy === 0)) {
    return false;
  }
  const evalResult = evaluateGroundStep(state, grunt, destId);
  return evalResult?.legal === true;
}

function collectStraightLineMoves(
  state: GameState,
  unit: Unit,
  dirs: readonly { dx: number; dy: number }[],
  maxSteps: number,
): LegalDestination[] {
  const from = parseSpaceId(unit.spaceId);
  const results: LegalDestination[] = [];

  for (const { dx, dy } of dirs) {
    for (let step = 1; step <= maxSteps; step++) {
      const x = from.x + dx * step;
      const y = from.y + dy * step;
      if (!inBounds(x, y)) break;
      const destId = makeId(x, y);
      const evaluation = evaluateGroundStep(state, unit, destId);
      if (!evaluation) break;
      results.push({ spaceId: destId, isAttack: evaluation.isAttack });
      if (evaluation.isAttack) break;
    }
  }
  return results;
}

/**
 * A Captain may move onto a friendly Grunt when the drag would move that
 * Grunt (or let it attack) one space in the same direction. If the Grunt is
 * blocked, the Captain cannot enter its space.
 */
function gruntCanBeDraggedFrom(
  state: GameState,
  grunt: Unit,
  dx: number,
  dy: number,
): boolean {
  const from = parseSpaceId(grunt.spaceId);
  const x = from.x + dx;
  const y = from.y + dy;
  if (!inBounds(x, y)) return false;
  return isLegalGruntStep(state, grunt, makeId(x, y));
}

export function legalGroundDestinations(
  state: GameState,
  unit: Unit,
): LegalDestination[] {
  if (unit.type === "grunt") {
    const from = parseSpaceId(unit.spaceId);
    const results: LegalDestination[] = [];
    for (const { dx, dy } of ALL_ADJ) {
      const destId = makeId(from.x + dx, from.y + dy);
      if (!inBounds(from.x + dx, from.y + dy)) continue;
      const evaluation = evaluateGroundStep(state, unit, destId);
      if (!evaluation) continue;
      results.push({ spaceId: destId, isAttack: evaluation.isAttack });
    }
    return results;
  }

  if (unit.type === "captain") {
    const from = parseSpaceId(unit.spaceId);
    const results: LegalDestination[] = [];
    for (const { dx, dy } of ALL_ADJ) {
      const x = from.x + dx;
      const y = from.y + dy;
      if (!inBounds(x, y)) continue;
      const destId = makeId(x, y);
      const occupant = groundUnitAt(state, destId);
      if (!occupant) {
        const evaluation = evaluateGroundStep(state, unit, destId);
        if (!evaluation) continue;
        results.push({ spaceId: destId, isAttack: false });
        continue;
      }
      if (
        occupant.owner === unit.owner &&
        occupant.type === "grunt" &&
        gruntCanBeDraggedFrom(state, occupant, dx, dy)
      ) {
        // The Captain occupies the Grunt's old space; the Grunt is dragged
        // one step in the same direction as part of the same Move.
        results.push({ spaceId: destId, isAttack: false });
      }
    }
    return results;
  }

  if (unit.type === "tank") {
    return collectStraightLineMoves(state, unit, ORTHO, 2);
  }

  if (unit.type === "truck") {
    return collectStraightLineMoves(state, unit, ALL_ADJ, 3);
  }

  return [];
}
