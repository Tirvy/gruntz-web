import {
  ATTACK_TABLE,
  CANNON_ATTACK_TARGETS,
  type AttackTarget,
  type UnitType,
} from "@gruntz/game-data";
import type { Unit } from "./types.js";
import { hasAttachment, isVehicle } from "./helpers.js";

export function attackTargetsFor(attacker: Unit): readonly AttackTarget[] {
  if (isVehicle(attacker.type)) {
    if (hasAttachment(attacker, "cannon")) return CANNON_ATTACK_TARGETS;
    return [];
  }
  return ATTACK_TABLE[attacker.type];
}

export function canAttack(attacker: Unit, defenderType: UnitType): boolean {
  return attackTargetsFor(attacker).includes(defenderType as AttackTarget);
}

/** Whether destroyed unit returns to reinforcements. */
export function returnsToReinforcements(type: UnitType): boolean {
  return type === "grunt" || type === "captain";
}
