import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_OPENING_IDS } from "@gruntz/game-ai";
import {
  __resetRoomsForTests,
  addComputerOpponent,
  applyRoomCommand,
  computerSeat,
  createRoom,
  joinRoom,
  publicRoomView,
} from "./rooms.js";

beforeEach(() => {
  __resetRoomsForTests();
});

describe("computer seat", () => {
  it("fills the empty seat and marks it as computer", () => {
    const room = createRoom();
    const join = joinRoom(room.code);
    expect(join.ok).toBe(true);
    if (!join.ok) return;

    const added = addComputerOpponent(room, join.playerId);
    expect(added.ok).toBe(true);
    expect(computerSeat(room)).toBe(join.playerId === "P1" ? "P2" : "P1");
    const view = publicRoomView(room);
    const other = join.playerId === "P1" ? "P2" : "P1";
    expect(view.seats[other]?.kind).toBe("computer");
    expect(view.seats[join.playerId]?.kind).toBe("human");
  });

  it("rejects adding a computer when the other seat is occupied", () => {
    const room = createRoom();
    const a = joinRoom(room.code);
    const b = joinRoom(room.code);
    expect(a.ok && b.ok).toBe(true);
    if (!a.ok) return;
    const added = addComputerOpponent(room, a.playerId);
    expect(added.ok).toBe(false);
  });

  it("can move the human to Defender before seating the computer on untouched setup", () => {
    const room = createRoom();
    const join = joinRoom(room.code);
    expect(join.ok).toBe(true);
    if (!join.ok) return;
    expect(join.playerId).toBe("P1");

    const added = addComputerOpponent(room, "P1", "P2");
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    expect(added.playerId).toBe("P2");
    expect(room.seats.P2?.kind).toBe("human");
    expect(room.seats.P1?.kind).toBe("computer");
  });

  it("keeps the computer seat after rematch", () => {
    const room = createRoom();
    const join = joinRoom(room.code);
    if (!join.ok) return;
    addComputerOpponent(room, join.playerId);
    const rematch = applyRoomCommand(room, join.playerId, { type: "REMATCH" });
    expect(rematch.ok).toBe(true);
    expect(computerSeat(room)).not.toBeNull();
    expect(room.state.phase).toBe("setup-p1");
  });

  it("assigns an opening plan and refreshes it on rematch", () => {
    const room = createRoom();
    const join = joinRoom(room.code);
    if (!join.ok) return;
    addComputerOpponent(room, join.playerId);

    expect(room.aiOpening).toBe("control");
    expect(DEFAULT_OPENING_IDS).toContain(room.aiOpening);
    expect(room.aiCounter).toBe(true);

    applyRoomCommand(room, join.playerId, { type: "REMATCH" });
    expect(room.aiOpening).toBe("control");
    expect(DEFAULT_OPENING_IDS).toContain(room.aiOpening);
    expect(room.aiCounter).toBe(true);
  });

  it("does not overwrite a disconnected human seat", () => {
    const room = createRoom();
    const a = joinRoom(room.code);
    const b = joinRoom(room.code);
    expect(a.ok && b.ok).toBe(true);
    if (!a.ok || !b.ok) return;
    room.seats[b.playerId]!.connected = false;
    const added = addComputerOpponent(room, a.playerId);
    expect(added.ok).toBe(false);
    expect(room.seats[b.playerId]?.kind).toBe("human");
  });
});
