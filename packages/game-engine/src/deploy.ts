import {
  AIR_BY_ID,
  AIRCRAFT_TYPES,
  BOARD_BY_ID,
  VEHICLE_TYPES,
  attachmentInventoryKey,
  spaceId as makeId,
  type AttachmentType,
  type PlayerId,
  type UnitType,
} from "@gruntz/game-data";
import type { GameEvent, GameState, Unit } from "./types.js";
import {
  airUnitAt,
  groundUnitAt,
  hasAttachment,
  isAircraft,
  isVehicle,
  nextUnitId,
  parseSpaceId,
} from "./helpers.js";

function inventoryHasUnit(
  state: GameState,
  player: PlayerId,
  unitType: UnitType,
): boolean {
  const inv = state.inventories[player]!;
  if (unitType === "grunt") return inv.grunt > 0;
  if (unitType === "captain") return inv.captain > 0;
  if (unitType === "tank") return inv.tank > 0;
  if (unitType === "truck") return inv.truck > 0;
  if (unitType === "fighter" || unitType === "bomber") return inv.aircraft > 0;
  return false;
}

function consumeUnitInventory(
  state: GameState,
  player: PlayerId,
  unitType: UnitType,
): void {
  const inv = state.inventories[player]!;
  if (unitType === "grunt") inv.grunt -= 1;
  else if (unitType === "captain") inv.captain -= 1;
  else if (unitType === "tank") inv.tank -= 1;
  else if (unitType === "truck") inv.truck -= 1;
  else if (unitType === "fighter" || unitType === "bomber") {
    inv.aircraft -= 1;
    state.aircraftDeployed[player] = (state.aircraftDeployed[player] ?? 0) + 1;
  }
}

function consumeAttachment(
  state: GameState,
  player: PlayerId,
  attachment: AttachmentType,
): void {
  const key = attachmentInventoryKey(attachment);
  const inv = state.inventories[player]!;
  inv[key] -= 1;
}

function attachmentAvailable(
  state: GameState,
  player: PlayerId,
  attachment: AttachmentType,
): boolean {
  return state.inventories[player]![attachmentInventoryKey(attachment)] > 0;
}

function hasFriendlyTransportAdjacent(
  state: GameState,
  player: PlayerId,
  spaceId: string,
): boolean {
  const { x, y } = parseSpaceId(spaceId);
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      if (dx === 0 && dy === 0) continue;
      const id = makeId(x + dx, y + dy);
      const unit = groundUnitAt(state, id);
      if (
        unit &&
        unit.owner === player &&
        hasAttachment(unit, "transport")
      ) {
        return true;
      }
    }
  }
  return false;
}

export function legalDeployDestinations(
  state: GameState,
  player: PlayerId,
  unitType: UnitType,
): string[] {
  if (!inventoryHasUnit(state, player, unitType)) return [];
  if (
    (AIRCRAFT_TYPES as readonly string[]).includes(unitType) &&
    (state.aircraftDeployed[player] ?? 0) >= 3
  ) {
    return [];
  }

  const dests: string[] = [];
  const setup =
    state.phase === "setup-p1" || state.phase === "setup-p2";

  if (isAircraft(unitType)) {
    for (const air of AIR_BY_ID.values()) {
      if (!air.deployableBy.includes(player)) continue;
      if (airUnitAt(state, air.id)) continue;
      dests.push(air.id);
    }
    return dests;
  }

  for (const space of BOARD_BY_ID.values()) {
    if (space.terrain !== "ground") continue;
    if (space.special === "control-point") continue;
    if (groundUnitAt(state, space.id)) continue;

    const backlineOk = space.deployableBy.includes(player);
    // Setup deployments are Backline-only. The Transport-adjacent exception
    // applies only to normal Deploy actions.
    const transportOk =
      !setup &&
      unitType === "grunt" &&
      space.canDeployGruntViaTransport &&
      hasFriendlyTransportAdjacent(state, player, space.id);

    if (backlineOk || transportOk) {
      dests.push(space.id);
    }
  }
  return dests;
}

export function executeDeploy(
  state: GameState,
  player: PlayerId,
  unitType: UnitType,
  destinationId: string,
  attachment: AttachmentType | undefined,
  events: GameEvent[],
): { ok: true; unit: Unit } | { ok: false; reason: string } {
  if (!inventoryHasUnit(state, player, unitType)) {
    return { ok: false, reason: `No ${unitType} left in Reinforcements` };
  }

  if ((VEHICLE_TYPES as readonly string[]).includes(unitType)) {
    if (!attachment) {
      return { ok: false, reason: "Tank/Truck require an attachment" };
    }
    if (!attachmentAvailable(state, player, attachment)) {
      return { ok: false, reason: `No ${attachment} left in Reinforcements` };
    }
  } else if (attachment) {
    return { ok: false, reason: "Only Tank/Truck may take an attachment" };
  }

  if (isAircraft(unitType)) {
    if ((state.aircraftDeployed[player] ?? 0) >= 3) {
      return { ok: false, reason: "Aircraft deployment cap (3) reached" };
    }
    const air = AIR_BY_ID.get(destinationId);
    if (!air) return { ok: false, reason: "Invalid air destination" };
    if (!air.deployableBy.includes(player)) {
      return { ok: false, reason: "Aircraft may only deploy on own back-edge air spaces" };
    }
    if (airUnitAt(state, destinationId)) {
      return { ok: false, reason: "Air space occupied" };
    }
  } else {
    const space = BOARD_BY_ID.get(destinationId);
    if (!space || space.terrain !== "ground") {
      return { ok: false, reason: "Invalid ground destination" };
    }
    if (space.special === "control-point") {
      return { ok: false, reason: "Cannot deploy directly onto a Control Point" };
    }
    if (groundUnitAt(state, destinationId)) {
      return { ok: false, reason: "Space occupied" };
    }

    const setup =
      state.phase === "setup-p1" || state.phase === "setup-p2";
    const backlineOk = space.deployableBy.includes(player);
    // Setup deployments are Backline-only. Transport-adjacent Grunt
    // deployment is a normal Deploy action, not an initial placement.
    const transportOk =
      !setup &&
      unitType === "grunt" &&
      space.canDeployGruntViaTransport &&
      hasFriendlyTransportAdjacent(state, player, destinationId);

    if (!backlineOk && !transportOk) {
      return {
        ok: false,
        reason: setup
          ? "During setup, units must deploy on your Backline"
          : "Destination is not a legal deployment space",
      };
    }
  }

  consumeUnitInventory(state, player, unitType);
  if (attachment) consumeAttachment(state, player, attachment);

  const unit: Unit = {
    id: nextUnitId(state, unitType),
    owner: player,
    type: unitType,
    spaceId: destinationId,
  };
  if (attachment) unit.attachment = attachment;

  state.units.push(unit);
  events.push({
    type: "DEPLOY",
    message: `${player} deployed ${unitType}${attachment ? ` + ${attachment}` : ""} at ${destinationId}`,
    player,
    unitId: unit.id,
    unitType,
    destinationId,
    attachment,
  });

  return { ok: true, unit };
}

export function hasAnyLegalDeploy(state: GameState, player: PlayerId): boolean {
  const types: UnitType[] = [
    "grunt",
    "captain",
    "tank",
    "truck",
    "fighter",
    "bomber",
  ];
  for (const type of types) {
    if (isVehicle(type)) {
      const attachments: AttachmentType[] = ["cannon", "transport", "anti-air"];
      for (const att of attachments) {
        if (!attachmentAvailable(state, player, att)) continue;
        if (!inventoryHasUnit(state, player, type)) continue;
        if (legalDeployDestinations(state, player, type).length > 0) return true;
      }
    } else if (legalDeployDestinations(state, player, type).length > 0) {
      return true;
    }
  }
  return false;
}
