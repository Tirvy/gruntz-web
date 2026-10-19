import { createInventory } from "@gruntz/game-data";
import type { GameState } from "./types.js";

export function createGame(): GameState {
  return {
    phase: "setup-p1",
    activePlayer: "P1",
    setupRemaining: 3,
    pattern: null,
    slots: [],
    slotIndex: 0,
    units: [],
    inventories: {
      P1: createInventory(),
      P2: createInventory(),
    },
    aircraftDeployed: { P1: 0, P2: 0 },
    stars: { P1: 0, P2: 0 },
    winner: null,
    drawProposedBy: null,
    nextUnitSeq: 1,
  };
}
