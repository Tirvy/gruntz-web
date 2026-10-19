import {
  AIRCRAFT_TYPES,
  BOARD_BY_ID,
  type AttachmentType,
  type PlayerId,
  type UnitType,
} from "@gruntz/game-data";
import type { GameState, SlotType, TurnPattern, Unit } from "./types.js";

export function cloneState(state: GameState): GameState {
  return {
    ...state,
    slots: [...state.slots],
    units: state.units.map((u) => ({ ...u })),
    inventories: {
      P1: { ...state.inventories.P1 },
      P2: { ...state.inventories.P2 },
    },
    aircraftDeployed: { ...state.aircraftDeployed },
    stars: { ...state.stars },
  };
}

export function opponent(player: PlayerId): PlayerId {
  return player === "P1" ? "P2" : "P1";
}

export function slotsForPattern(pattern: TurnPattern): SlotType[] {
  return pattern === "1M2D"
    ? ["move", "deploy", "deploy"]
    : ["move", "move", "deploy"];
}

export function currentSlot(state: GameState): SlotType | null {
  if (state.phase !== "act") return null;
  return state.slots[state.slotIndex] ?? null;
}

export function isAircraft(type: UnitType): boolean {
  return (AIRCRAFT_TYPES as readonly string[]).includes(type);
}

export function isVehicle(type: UnitType): boolean {
  return type === "tank" || type === "truck";
}

export function parseSpaceId(id: string): { x: number; y: number } {
  const [xs, ys] = id.split(",");
  const x = Number(xs);
  const y = Number(ys);
  if (!Number.isInteger(x) || !Number.isInteger(y)) {
    throw new Error(`Invalid space id ${id}`);
  }
  return { x, y };
}

export function unitAt(
  state: GameState,
  spaceId: string,
  layer: "ground" | "air",
): Unit | undefined {
  return state.units.find((u) => {
    if (u.spaceId !== spaceId) return false;
    return layer === "air" ? isAircraft(u.type) : !isAircraft(u.type);
  });
}

export function groundUnitAt(state: GameState, spaceId: string): Unit | undefined {
  return unitAt(state, spaceId, "ground");
}

export function airUnitAt(state: GameState, spaceId: string): Unit | undefined {
  return unitAt(state, spaceId, "air");
}

export function getUnit(state: GameState, unitId: string): Unit | undefined {
  return state.units.find((u) => u.id === unitId);
}

export function fail(
  state: GameState,
  code: string,
  message: string,
): { ok: false; state: GameState; events: []; error: { code: string; message: string } } {
  return { ok: false, state, events: [], error: { code, message } };
}

export function spaceExists(spaceId: string): boolean {
  return BOARD_BY_ID.has(spaceId);
}

export function nextUnitId(state: GameState, type: UnitType): string {
  const id = `${type}-${state.nextUnitSeq}`;
  state.nextUnitSeq += 1;
  return id;
}

export function hasAttachment(
  unit: Unit,
  attachment: AttachmentType,
): boolean {
  return unit.attachment === attachment;
}
