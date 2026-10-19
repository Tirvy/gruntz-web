import {
  ATTACHMENT_TYPES,
  attachmentInventoryKey,
  type AttachmentType,
  type PlayerId,
  type UnitType,
} from "@gruntz/game-data";
import type { GameCommand, GameState, LegalDestination } from "./types.js";
import { legalAirDestinations } from "./airMove.js";
import { hasAnyLegalDeploy, legalDeployDestinations } from "./deploy.js";
import { currentSlot, isAircraft, isVehicle } from "./helpers.js";
import { legalGroundDestinations } from "./groundMove.js";

const DEPLOY_UNIT_TYPES: readonly UnitType[] = [
  "grunt",
  "captain",
  "tank",
  "truck",
  "fighter",
  "bomber",
];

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

function attachmentAvailable(
  state: GameState,
  player: PlayerId,
  attachment: AttachmentType,
): boolean {
  return state.inventories[player]![attachmentInventoryKey(attachment)] > 0;
}

function collectDeployCommands(
  state: GameState,
  player: PlayerId,
): GameCommand[] {
  const commands: GameCommand[] = [];
  for (const unitType of DEPLOY_UNIT_TYPES) {
    const destinations = legalDeployDestinations(state, player, unitType);
    if (destinations.length === 0) continue;
    if (isVehicle(unitType)) {
      for (const attachment of ATTACHMENT_TYPES) {
        if (!attachmentAvailable(state, player, attachment)) continue;
        for (const destinationId of destinations) {
          commands.push({
            type: "DEPLOY",
            unitType,
            destinationId,
            attachment,
          });
        }
      }
    } else {
      for (const destinationId of destinations) {
        commands.push({ type: "DEPLOY", unitType, destinationId });
      }
    }
  }
  return commands;
}

/**
 * Legal gameplay commands for the active player in the current phase/slot.
 * Excludes draw and rematch.
 */
export function legalCommands(state: GameState): GameCommand[] {
  if (state.phase === "game-over") return [];

  const player = state.activePlayer;

  if (state.phase === "setup-p1" || state.phase === "setup-p2") {
    return collectDeployCommands(state, player);
  }

  if (state.phase === "choose-pattern") {
    return [
      { type: "CHOOSE_PATTERN", pattern: "1M2D" },
      { type: "CHOOSE_PATTERN", pattern: "2M1D" },
    ];
  }

  if (state.phase !== "act") return [];

  const slot = currentSlot(state);
  if (!slot) return [];

  if (slot === "move") {
    if (canSkip(state, player)) {
      return [{ type: "SKIP" }];
    }
    const commands: GameCommand[] = [];
    for (const unit of state.units) {
      if (unit.owner !== player) continue;
      for (const dest of legalMoveDestinations(state, unit.id)) {
        commands.push({
          type: "MOVE",
          unitId: unit.id,
          destinationId: dest.spaceId,
        });
      }
    }
    return commands;
  }

  // deploy slot
  if (canSkip(state, player)) {
    return [{ type: "SKIP" }];
  }
  return collectDeployCommands(state, player);
}
