import type {
  AttachmentType,
  InventoryCounts,
  PlayerId,
  UnitType,
} from "@gruntz/game-data";

export type Phase =
  | "setup-p1"
  | "setup-p2"
  | "choose-pattern"
  | "act"
  | "game-over";

export type TurnPattern = "1M2D" | "2M1D";

export type SlotType = "move" | "deploy";

export type Winner = PlayerId | "draw";

export interface Unit {
  id: string;
  owner: PlayerId;
  type: UnitType;
  spaceId: string;
  attachment?: AttachmentType;
}

export interface GameState {
  phase: Phase;
  activePlayer: PlayerId;
  /** Remaining setup deployments for the current setup player. */
  setupRemaining: number;
  pattern: TurnPattern | null;
  slots: SlotType[];
  slotIndex: number;
  units: Unit[];
  inventories: Record<PlayerId, InventoryCounts>;
  aircraftDeployed: Record<PlayerId, number>;
  stars: Record<PlayerId, number>;
  winner: Winner | null;
  drawProposedBy: PlayerId | null;
  nextUnitSeq: number;
}

export type GameCommand =
  | {
      type: "DEPLOY";
      unitType: UnitType;
      destinationId: string;
      attachment?: AttachmentType;
    }
  | { type: "CHOOSE_PATTERN"; pattern: TurnPattern }
  | { type: "MOVE"; unitId: string; destinationId: string }
  | { type: "SKIP" }
  | { type: "PROPOSE_DRAW" }
  | { type: "ACCEPT_DRAW" }
  | { type: "REMATCH" };

export interface GameEvent {
  type: string;
  message: string;
  [key: string]: unknown;
}

export interface CommandError {
  code: string;
  message: string;
}

export interface CommandResult {
  ok: boolean;
  state: GameState;
  events: GameEvent[];
  error?: CommandError;
}

export interface LegalDestination {
  spaceId: string;
  isAttack: boolean;
}
