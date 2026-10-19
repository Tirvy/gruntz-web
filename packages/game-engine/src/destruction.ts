import type { GameEvent, GameState, Unit } from "./types.js";
import { returnsToReinforcements } from "./combat.js";
import { isVehicle } from "./helpers.js";

/** Remove unit from board; update inventory. Mutates draft. */
export function destroyUnit(
  state: GameState,
  unit: Unit,
  events: GameEvent[],
  reason: string,
): void {
  state.units = state.units.filter((u) => u.id !== unit.id);

  if (returnsToReinforcements(unit.type)) {
    const inv = state.inventories[unit.owner];
    if (unit.type === "grunt") inv.grunt += 1;
    if (unit.type === "captain") inv.captain += 1;
    events.push({
      type: "DESTROYED",
      message: `${unit.type} ${unit.id} destroyed and returned to Reinforcements (${reason})`,
      unitId: unit.id,
      unitType: unit.type,
      owner: unit.owner,
      returned: true,
    });
    return;
  }

  if (isVehicle(unit.type) && unit.attachment) {
    events.push({
      type: "DESTROYED",
      message: `${unit.type} ${unit.id} with ${unit.attachment} permanently removed (${reason})`,
      unitId: unit.id,
      unitType: unit.type,
      attachment: unit.attachment,
      owner: unit.owner,
      returned: false,
    });
    return;
  }

  events.push({
    type: "DESTROYED",
    message: `${unit.type} ${unit.id} permanently removed (${reason})`,
    unitId: unit.id,
    unitType: unit.type,
    owner: unit.owner,
    returned: false,
  });
}
