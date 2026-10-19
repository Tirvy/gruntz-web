import type {
  AttackTarget,
  AttachmentType,
  InventoryCounts,
  UnitType,
} from "./types.js";

export const STARTING_INVENTORY: InventoryCounts = {
  grunt: 5,
  captain: 1,
  tank: 3,
  truck: 2,
  aircraft: 3,
  cannon: 3,
  transport: 2,
  antiAir: 2,
};

export const ATTACHMENT_TYPES: readonly AttachmentType[] = [
  "cannon",
  "transport",
  "anti-air",
];

export const VEHICLE_TYPES: readonly UnitType[] = ["tank", "truck"];

export const AIRCRAFT_TYPES: readonly UnitType[] = ["fighter", "bomber"];

/** Ground units that can hold Control Points for scoring. */
export const CONTROL_POINT_HOLDERS: readonly UnitType[] = ["grunt", "captain"];

/**
 * Who a unit type can attack.
 * Vehicles only attack when they have a Cannon attachment (handled in engine).
 */
export const ATTACK_TABLE: Record<UnitType, readonly AttackTarget[]> = {
  grunt: ["grunt", "captain", "truck"],
  captain: [],
  tank: [],
  truck: [],
  fighter: ["grunt", "captain", "truck", "fighter", "bomber"],
  bomber: ["tank", "truck"],
};

/** Cannon attachment grants attacks against all enemy ground units. */
export const CANNON_ATTACK_TARGETS: readonly AttackTarget[] = [
  "grunt",
  "captain",
  "tank",
  "truck",
];

export function createInventory(): InventoryCounts {
  return { ...STARTING_INVENTORY };
}

export function attachmentInventoryKey(
  attachment: AttachmentType,
): keyof InventoryCounts {
  if (attachment === "anti-air") return "antiAir";
  return attachment;
}
