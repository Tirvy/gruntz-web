export type {
  CommandError,
  CommandResult,
  GameCommand,
  GameEvent,
  GameState,
  LegalDestination,
  Phase,
  SlotType,
  TurnPattern,
  Unit,
  Winner,
} from "./types.js";

export type { PlayerId, UnitType, AttachmentType } from "@gruntz/game-data";

export { createGame } from "./createGame.js";
export { applyCommand } from "./applyCommand.js";
export {
  canSkip,
  deployOptions,
  hasAnyLegalMove,
  legalCommands,
  legalMoveDestinations,
} from "./legal.js";
export { hasAnyLegalDeploy, legalDeployDestinations } from "./deploy.js";
export { currentSlot, opponent, slotsForPattern } from "./helpers.js";
export { countHeldControlPoints, starsForHeld } from "./scoring.js";
export { resolveCaptainDrag } from "./captainDrag.js";
