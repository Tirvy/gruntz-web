import type { GameEvent, GameState, Unit } from "./types.js";
import { executeAirMove } from "./airMove.js";
import { resolveCaptainDrag } from "./captainDrag.js";
import { destroyUnit } from "./destruction.js";
import { groundUnitAt, isAircraft } from "./helpers.js";
import { legalGroundDestinations } from "./groundMove.js";
import { isEnemyHq } from "./scoring.js";

/**
 * Apply a MOVE for a unit. Mutates draft. May set winner for HQ capture.
 */
export function executeMove(
  state: GameState,
  unit: Unit,
  destinationId: string,
  events: GameEvent[],
): { ok: true } | { ok: false; reason: string } {
  if (isAircraft(unit.type)) {
    return executeAirMove(state, unit, destinationId, events);
  }

  const legal = legalGroundDestinations(state, unit);
  const match = legal.find((d) => d.spaceId === destinationId);
  if (!match) {
    return { ok: false, reason: "Illegal ground destination" };
  }

  const fromId = unit.spaceId;

  if (unit.type === "captain") {
    // Snapshot units for rollback if drag makes move illegal.
    const snapshot = state.units.map((u) => ({ ...u }));
    const inventorySnap = {
      P1: { ...state.inventories.P1 },
      P2: { ...state.inventories.P2 },
    };

    const drag = resolveCaptainDrag(state, unit, fromId, destinationId, events);
    if (!drag.ok) {
      state.units = snapshot;
      state.inventories = inventorySnap;
      return { ok: false, reason: drag.reason };
    }

    // Captain destination should be empty of enemies (Captain cannot attack)
    // and empty of friendlies (checked by drag).
    const occupant = groundUnitAt(state, destinationId);
    if (occupant) {
      state.units = snapshot;
      state.inventories = inventorySnap;
      return {
        ok: false,
        reason: "Captain cannot enter an occupied space",
      };
    }

    unit.spaceId = destinationId;
    // Re-find captain in state after possible array replacement? We mutate objects in place mostly.
    const live = state.units.find((u) => u.id === unit.id);
    if (live) live.spaceId = destinationId;

    events.push({
      type: "MOVE",
      message: `Captain ${unit.id} moved to ${destinationId}`,
      unitId: unit.id,
      destinationId,
    });

    if (isEnemyHq(destinationId, unit.owner)) {
      state.winner = unit.owner;
      state.phase = "game-over";
      events.push({
        type: "VICTORY",
        message: `${unit.owner} wins by Captain HQ capture`,
        player: unit.owner,
        reason: "hq",
      });
    }

    return { ok: true };
  }

  if (match.isAttack) {
    const target = groundUnitAt(state, destinationId);
    if (target) {
      destroyUnit(state, target, events, "ground attack");
    }
  } else {
    const occupant = groundUnitAt(state, destinationId);
    if (occupant) {
      return { ok: false, reason: "Destination occupied" };
    }
  }

  unit.spaceId = destinationId;
  events.push({
    type: "MOVE",
    message: `${unit.type} ${unit.id} moved to ${destinationId}`,
    unitId: unit.id,
    destinationId,
    attacked: match.isAttack,
  });

  return { ok: true };
}
