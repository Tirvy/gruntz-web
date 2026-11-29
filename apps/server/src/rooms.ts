import {
  applyCommand,
  createGame,
  type GameCommand,
  type GameEvent,
  type GameState,
} from "@gruntz/game-engine";
import type { PlayerId } from "@gruntz/game-data";
import type { OpeningId } from "@gruntz/game-ai";
import { randomBytes } from "node:crypto";

export type SeatKind = "human" | "computer";

export interface Seat {
  kind: SeatKind;
  /** Present for human seats only. */
  token: string | null;
  connected: boolean;
  socketId: string | null;
}

export interface Room {
  code: string;
  state: GameState;
  seats: Partial<Record<PlayerId, Seat>>;
  createdAt: number;
  eventLog: GameEvent[];
  /** Prevents concurrent computer turn loops. */
  aiRunning: boolean;
  /** Opening plan for the computer seat, chosen per game. */
  aiOpening: OpeningId | null;
  /** Let the computer counter the Attacker's revealed setup as Defender. */
  aiCounter: boolean;
}

const rooms = new Map<string, Room>();

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function randomCode(): string {
  let code = "";
  const bytes = randomBytes(4);
  for (let i = 0; i < 4; i++) {
    code += CODE_CHARS[bytes[i]! % CODE_CHARS.length];
  }
  return code;
}

function randomToken(): string {
  return randomBytes(16).toString("hex");
}

/** Adaptive default: Control Sweep is the strongest plan in seeded self-play. */
const ADAPTIVE_OPENING: OpeningId = "control";

function opponent(player: PlayerId): PlayerId {
  return player === "P1" ? "P2" : "P1";
}

export function createRoom(): Room {
  let code = randomCode();
  while (rooms.has(code)) code = randomCode();
  const room: Room = {
    code,
    state: createGame(),
    seats: {},
    createdAt: Date.now(),
    eventLog: [],
    aiRunning: false,
    aiOpening: null,
    aiCounter: false,
  };
  rooms.set(code, room);
  return room;
}

export function getRoom(code: string): Room | undefined {
  return rooms.get(code.toUpperCase());
}

function seatIsAvailable(seat: Seat | undefined): boolean {
  if (!seat) return true;
  if (seat.kind === "computer") return false;
  return !seat.connected;
}

export function joinRoom(
  code: string,
  preferred?: PlayerId,
):
  | { ok: true; room: Room; playerId: PlayerId; token: string }
  | { ok: false; error: string } {
  const room = getRoom(code);
  if (!room) return { ok: false, error: "Room not found" };

  let playerId: PlayerId | undefined;
  if (preferred && seatIsAvailable(room.seats[preferred])) {
    playerId = preferred;
  } else if (seatIsAvailable(room.seats.P1)) {
    playerId = "P1";
  } else if (seatIsAvailable(room.seats.P2)) {
    playerId = "P2";
  }

  if (!playerId) return { ok: false, error: "Room is full" };

  const existing = room.seats[playerId];
  if (existing?.kind === "computer") {
    return { ok: false, error: "Seat is taken by the computer" };
  }
  const token = existing?.token ?? randomToken();
  room.seats[playerId] = {
    kind: "human",
    token,
    connected: true,
    socketId: null,
  };

  return { ok: true, room, playerId, token };
}

export function reconnectRoom(
  code: string,
  token: string,
):
  | { ok: true; room: Room; playerId: PlayerId }
  | { ok: false; error: string } {
  const room = getRoom(code);
  if (!room) return { ok: false, error: "Room not found" };

  for (const playerId of ["P1", "P2"] as PlayerId[]) {
    const seat = room.seats[playerId];
    if (seat && seat.kind === "human" && seat.token === token) {
      seat.connected = true;
      return { ok: true, room, playerId };
    }
  }
  return { ok: false, error: "Invalid reconnect token" };
}

export function bindSocket(
  room: Room,
  playerId: PlayerId,
  socketId: string,
): void {
  const seat = room.seats[playerId];
  if (seat && seat.kind === "human") {
    seat.socketId = socketId;
    seat.connected = true;
  }
}

export function markDisconnected(socketId: string): void {
  for (const room of rooms.values()) {
    for (const playerId of ["P1", "P2"] as PlayerId[]) {
      const seat = room.seats[playerId];
      if (seat?.kind === "human" && seat.socketId === socketId) {
        seat.connected = false;
        seat.socketId = null;
      }
    }
  }
}

function isUntouchedSetup(state: GameState): boolean {
  return (
    state.phase === "setup-p1" &&
    state.setupRemaining === 3 &&
    state.units.length === 0
  );
}

/**
 * Fill the empty seat with a computer opponent.
 * Optionally move the requesting human to `humanSide` before seating the computer,
 * only when the game is still untouched setup.
 */
export function addComputerOpponent(
  room: Room,
  requester: PlayerId,
  humanSide?: PlayerId,
): { ok: true; playerId: PlayerId } | { ok: false; error: string } {
  let humanId = requester;
  const humanSeat = room.seats[requester];
  if (!humanSeat || humanSeat.kind !== "human") {
    return { ok: false, error: "Only a seated human can add a computer" };
  }

  if (humanSide && humanSide !== requester) {
    if (!isUntouchedSetup(room.state)) {
      return {
        ok: false,
        error: "Cannot change sides after the game has started",
      };
    }
    const target = room.seats[humanSide];
    if (target && target.kind === "computer") {
      return { ok: false, error: "Target seat is the computer" };
    }
    if (target?.kind === "human" && target.connected) {
      return { ok: false, error: "Target seat is occupied" };
    }
    // Move human seat.
    delete room.seats[requester];
    room.seats[humanSide] = humanSeat;
    humanId = humanSide;
  }

  const computerId = opponent(humanId);
  const existing = room.seats[computerId];
  if (existing) {
    if (existing.kind === "computer") {
      return { ok: true, playerId: humanId };
    }
    if (existing.connected) {
      return { ok: false, error: "Opponent seat is occupied" };
    }
    // Disconnected human keeps their seat — do not overwrite.
    return { ok: false, error: "Opponent seat is reserved for a reconnecting player" };
  }

  room.seats[computerId] = {
    kind: "computer",
    token: null,
    connected: true,
    socketId: null,
  };
  room.aiOpening = ADAPTIVE_OPENING;
  room.aiCounter = true;

  return { ok: true, playerId: humanId };
}

export function computerSeat(room: Room): PlayerId | null {
  for (const playerId of ["P1", "P2"] as PlayerId[]) {
    if (room.seats[playerId]?.kind === "computer") return playerId;
  }
  return null;
}

export function applyRoomCommand(
  room: Room,
  playerId: PlayerId,
  command: GameCommand,
): { ok: true; events: GameEvent[] } | { ok: false; error: string } {
  const seat = room.seats[playerId];
  if (seat?.kind === "computer" && command.type !== "REMATCH") {
    // Computer commands are applied only via the server AI loop.
  }

  const result = applyCommand(room.state, playerId, command);
  if (!result.ok) {
    return { ok: false, error: result.error?.message ?? "Invalid command" };
  }
  room.state = result.state;
  room.eventLog.push(...result.events);
  if (room.eventLog.length > 200) {
    room.eventLog = room.eventLog.slice(-200);
  }
  if (command.type === "REMATCH" && computerSeat(room)) {
    room.aiOpening = ADAPTIVE_OPENING;
    room.aiCounter = true;
  }
  return { ok: true, events: result.events };
}

export function publicRoomView(room: Room) {
  const seatView = (seat: Seat | undefined) =>
    seat
      ? {
          connected: seat.connected,
          kind: seat.kind,
        }
      : null;

  return {
    code: room.code,
    state: room.state,
    events: room.eventLog,
    seats: {
      P1: seatView(room.seats.P1),
      P2: seatView(room.seats.P2),
    },
  };
}

/** Clear rooms map — tests only. */
export function __resetRoomsForTests(): void {
  rooms.clear();
}
