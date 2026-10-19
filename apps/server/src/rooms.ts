import {
  applyCommand,
  createGame,
  type GameCommand,
  type GameEvent,
  type GameState,
} from "@gruntz/game-engine";
import type { PlayerId } from "@gruntz/game-data";
import { randomBytes } from "node:crypto";

export interface Seat {
  token: string;
  connected: boolean;
  socketId: string | null;
}

export interface Room {
  code: string;
  state: GameState;
  seats: Partial<Record<PlayerId, Seat>>;
  createdAt: number;
  eventLog: GameEvent[];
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

export function createRoom(): Room {
  let code = randomCode();
  while (rooms.has(code)) code = randomCode();
  const room: Room = {
    code,
    state: createGame(),
    seats: {},
    createdAt: Date.now(),
    eventLog: [],
  };
  rooms.set(code, room);
  return room;
}

export function getRoom(code: string): Room | undefined {
  return rooms.get(code.toUpperCase());
}

export function joinRoom(
  code: string,
  preferred?: PlayerId,
):
  | { ok: true; room: Room; playerId: PlayerId; token: string }
  | { ok: false; error: string } {
  const room = getRoom(code);
  if (!room) return { ok: false, error: "Room not found" };

  const trySeat = (playerId: PlayerId): boolean => {
    const seat = room.seats[playerId];
    return !seat || !seat.connected;
  };

  let playerId: PlayerId | undefined;
  if (preferred && trySeat(preferred)) {
    playerId = preferred;
  } else if (trySeat("P1")) {
    playerId = "P1";
  } else if (trySeat("P2")) {
    playerId = "P2";
  }

  if (!playerId) return { ok: false, error: "Room is full" };

  const existing = room.seats[playerId];
  const token = existing?.token ?? randomToken();
  room.seats[playerId] = {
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
    if (seat && seat.token === token) {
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
  if (seat) {
    seat.socketId = socketId;
    seat.connected = true;
  }
}

export function markDisconnected(socketId: string): void {
  for (const room of rooms.values()) {
    for (const playerId of ["P1", "P2"] as PlayerId[]) {
      const seat = room.seats[playerId];
      if (seat?.socketId === socketId) {
        seat.connected = false;
        seat.socketId = null;
      }
    }
  }
}

export function applyRoomCommand(
  room: Room,
  playerId: PlayerId,
  command: GameCommand,
): { ok: true; events: GameEvent[] } | { ok: false; error: string } {
  const result = applyCommand(room.state, playerId, command);
  if (!result.ok) {
    return { ok: false, error: result.error?.message ?? "Invalid command" };
  }
  room.state = result.state;
  room.eventLog.push(...result.events);
  if (room.eventLog.length > 200) {
    room.eventLog = room.eventLog.slice(-200);
  }
  return { ok: true, events: result.events };
}

export function publicRoomView(room: Room) {
  return {
    code: room.code,
    state: room.state,
    events: room.eventLog,
    seats: {
      P1: room.seats.P1
        ? { connected: room.seats.P1.connected }
        : null,
      P2: room.seats.P2
        ? { connected: room.seats.P2.connected }
        : null,
    },
  };
}
