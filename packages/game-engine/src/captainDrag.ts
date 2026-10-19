import { spaceId as makeId } from "@gruntz/game-data";
import type { GameEvent, GameState, Unit } from "./types.js";
import { destroyUnit } from "./destruction.js";
import { groundUnitAt, parseSpaceId } from "./helpers.js";
import { evaluateGroundStep, isLegalGruntStep } from "./groundMove.js";

/**
 * Resolve Captain drag as part of a Captain move.
 * Mutates draft state. Returns false if the Captain move is illegal
 * because a friendly Grunt remains on the destination.
 */
export function resolveCaptainDrag(
  state: GameState,
  captain: Unit,
  fromSpaceId: string,
  toSpaceId: string,
  events: GameEvent[],
): { ok: true } | { ok: false; reason: string } {
  const from = parseSpaceId(fromSpaceId);
  const to = parseSpaceId(toSpaceId);
  const dx = to.x - from.x;
  const dy = to.y - from.y;

  // Adjacent friendly Gruntz (including diagonal) relative to Captain's start.
  const adjacentGrunts = state.units.filter((u) => {
    if (u.owner !== captain.owner || u.type !== "grunt") return false;
    const p = parseSpaceId(u.spaceId);
    return Math.abs(p.x - from.x) <= 1 && Math.abs(p.y - from.y) <= 1 && !(p.x === from.x && p.y === from.y);
  });

  // Apply moves carefully: compute intended destinations first, then apply.
  type DragPlan = {
    grunt: Unit;
    destId: string | null; // null = stay
    attackTargetId?: string;
  };

  const plans: DragPlan[] = [];

  for (const grunt of adjacentGrunts) {
    const gp = parseSpaceId(grunt.spaceId);
    const destX = gp.x + dx;
    const destY = gp.y + dy;
    const destId = makeId(destX, destY);

    // Probe legality against current board (before other drag moves).
    // Occupancy conflicts among simultaneous dragged Gruntz are rare;
    // resolve sequentially after sorting by space id for determinism.
    if (!isLegalGruntStep(state, grunt, destId)) {
      plans.push({ grunt, destId: null });
      continue;
    }

    const evaluation = evaluateGroundStep(state, grunt, destId);
    if (!evaluation) {
      plans.push({ grunt, destId: null });
      continue;
    }

    const plan: DragPlan = { grunt, destId };
    if (evaluation.isAttack) {
      const target = groundUnitAt(state, destId);
      if (target) plan.attackTargetId = target.id;
    }
    plans.push(plan);
  }

  // Sort for deterministic application
  plans.sort((a, b) => a.grunt.spaceId.localeCompare(b.grunt.spaceId));

  // Temporarily remove moving grunts from occupancy consideration by clearing their spaces,
  // apply attacks/moves, then check Captain destination remains free of friendlies.
  for (const plan of plans) {
    if (!plan.destId) {
      events.push({
        type: "DRAG_STAY",
        message: `Grunt ${plan.grunt.id} stays (cannot legally drag)`,
        unitId: plan.grunt.id,
      });
      continue;
    }

    if (plan.attackTargetId) {
      const target = state.units.find((u) => u.id === plan.attackTargetId);
      if (target) {
        destroyUnit(state, target, events, "captain-drag attack");
      }
    }

    // Re-check destination after prior plans (another grunt may now occupy it).
    const occupant = groundUnitAt(state, plan.destId);
    if (occupant && occupant.id !== plan.grunt.id) {
      // Destination became occupied by non-attackable unit — stay.
      events.push({
        type: "DRAG_STAY",
        message: `Grunt ${plan.grunt.id} stays (destination contested)`,
        unitId: plan.grunt.id,
      });
      continue;
    }

    const moving = state.units.find((u) => u.id === plan.grunt.id);
    if (moving) {
      moving.spaceId = plan.destId;
      events.push({
        type: "DRAG_MOVE",
        message: `Grunt ${moving.id} dragged to ${plan.destId}`,
        unitId: moving.id,
        destinationId: plan.destId,
      });
    }
  }

  const blocker = groundUnitAt(state, toSpaceId);
  if (blocker && blocker.owner === captain.owner) {
    return {
      ok: false,
      reason: `Friendly unit ${blocker.id} remains on Captain destination ${toSpaceId}`,
    };
  }

  return { ok: true };
}
