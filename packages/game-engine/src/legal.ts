import type { PlayerId, UnitType } from "@gruntz/game-data";
import type { GameState, LegalDestination } from "./types.js";
import { legalAirDestinations } from "./airMove.js";
import { hasAnyLegalDeploy, legalDeployDestinations } from "./deploy.js";
import { currentSlot, isAircraft } from "./helpers.js";
import { legalGroundDestinations } from "./groundMove.js";

export function legalMoveDestinations(
  state: GameState,
  unitId: string,
): LegalDestination[] {
  const unit = state.units.find((u) => u.id === unitId);
  if (!unit) return [];
  if (isAircraft(unit.type)) return legalAirDestinations(state, unit);
  return legalGroundDestinations(state, unit);
}

export function hasAnyLegalMove(state: GameState, player: PlayerId): boolean {
  for (const unit of state.units) {
    if (unit.owner !== player) continue;
    if (legalMoveDestinations(state, unit.id).length > 0) return true;
  }
  return false;
}

export function canSkip(state: GameState, player: PlayerId): boolean {
  if (state.phase !== "act" || state.activePlayer !== player) return false;
  const slot = currentSlot(state);
  if (!slot) return false;
  if (slot === "move") return !hasAnyLegalMove(state, player);
  return !hasAnyLegalDeploy(state, player);
}

export function deployOptions(
  state: GameState,
  player: PlayerId,
  unitType: UnitType,
): string[] {
  return legalDeployDestinations(state, player, unitType);
}
