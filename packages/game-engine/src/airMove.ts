import {
  AIR_BY_ID,
  otherEndpoint,
  pathsFrom,
  spaceId as makeId,
  type FlightPath,
} from "@gruntz/game-data";
import type { GameEvent, GameState, LegalDestination, Unit } from "./types.js";
import { canAttack } from "./combat.js";
import { destroyUnit } from "./destruction.js";
import {
  airUnitAt,
  groundUnitAt,
  hasAttachment,
  parseSpaceId,
} from "./helpers.js";

function pathBlockedByEnemyAntiAir(
  state: GameState,
  path: FlightPath,
  moverOwner: Unit["owner"],
): boolean {
  for (const tile of path.intersectedGroundTiles) {
    const id = makeId(tile.x, tile.y);
    const unit = groundUnitAt(state, id);
    if (
      unit &&
      unit.owner !== moverOwner &&
      hasAttachment(unit, "anti-air")
    ) {
      return true;
    }
  }
  return false;
}

function canEnterDestinationAir(
  state: GameState,
  mover: Unit,
  destId: string,
): { legal: boolean; isAttack: boolean } {
  const occupant = airUnitAt(state, destId);
  if (!occupant) return { legal: true, isAttack: false };
  if (occupant.owner === mover.owner) return { legal: false, isAttack: false };
  if (!canAttack(mover, occupant.type)) return { legal: false, isAttack: false };
  return { legal: true, isAttack: true };
}

export function legalAirDestinations(
  state: GameState,
  unit: Unit,
): LegalDestination[] {
  const { x, y } = parseSpaceId(unit.spaceId);
  if (!AIR_BY_ID.has(unit.spaceId)) return [];

  const results: LegalDestination[] = [];
  for (const path of pathsFrom(x, y)) {
    if (pathBlockedByEnemyAntiAir(state, path, unit.owner)) continue;
    const end = otherEndpoint(path, x, y);
    const destId = makeId(end.x, end.y);
    const entry = canEnterDestinationAir(state, unit, destId);
    if (!entry.legal) continue;
    results.push({ spaceId: destId, isAttack: entry.isAttack });
  }
  return results;
}

export function findPathBetween(
  fromId: string,
  toId: string,
): FlightPath | undefined {
  const from = parseSpaceId(fromId);
  const to = parseSpaceId(toId);
  return pathsFrom(from.x, from.y).find((path) => {
    const end = otherEndpoint(path, from.x, from.y);
    return end.x === to.x && end.y === to.y;
  });
}

/**
 * Execute an aircraft move along one listed path. Mutates draft.
 * Returns error reason if illegal.
 */
export function executeAirMove(
  state: GameState,
  unit: Unit,
  destinationId: string,
  events: GameEvent[],
): { ok: true } | { ok: false; reason: string } {
  const path = findPathBetween(unit.spaceId, destinationId);
  if (!path) {
    return { ok: false, reason: "No listed flight path to destination" };
  }
  if (pathBlockedByEnemyAntiAir(state, path, unit.owner)) {
    return {
      ok: false,
      reason: "Path blocked by enemy Anti-Air",
    };
  }

  const entry = canEnterDestinationAir(state, unit, destinationId);
  if (!entry.legal) {
    return { ok: false, reason: "Cannot enter destination air space" };
  }

  // Destroy every eligible enemy ground unit along intersected tiles.
  for (const tile of path.intersectedGroundTiles) {
    const id = makeId(tile.x, tile.y);
    const ground = groundUnitAt(state, id);
    if (!ground) continue;
    if (ground.owner === unit.owner) continue;
    if (!canAttack(unit, ground.type)) continue;
    destroyUnit(state, ground, events, "aircraft flyover");
  }

  if (entry.isAttack) {
    const airEnemy = airUnitAt(state, destinationId);
    if (airEnemy) {
      destroyUnit(state, airEnemy, events, "air combat");
    }
  }

  unit.spaceId = destinationId;
  events.push({
    type: "MOVE",
    message: `${unit.type} ${unit.id} flew to ${destinationId} via ${path.id}`,
    unitId: unit.id,
    destinationId,
    pathId: path.id,
  });

  return { ok: true };
}
