import cors from "cors";
import express from "express";
import { existsSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Server } from "socket.io";
import { chooseCommand, resolveOpening } from "@gruntz/game-ai";
import type { GameCommand } from "@gruntz/game-engine";
import type { PlayerId } from "@gruntz/game-data";
import {
  addComputerOpponent,
  applyRoomCommand,
  bindSocket,
  computerSeat,
  createRoom,
  getRoom,
  joinRoom,
  markDisconnected,
  publicRoomView,
  reconnectRoom,
  type Room,
} from "./rooms.js";

const PORT = Number(process.env.PORT ?? 3001);
const AI_STEP_MS = 350;

const app = express();
app.use(cors());
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

app.post("/rooms", (_req, res) => {
  const room = createRoom();
  res.json({ code: room.code });
});

// Serve the built web app from the same origin when it is present. This keeps
// `/socket.io` and `/rooms` relative and avoids CORS/proxy setup in production.
const here = path.dirname(fileURLToPath(import.meta.url));
const webDist = path.resolve(here, "../../web/dist");
if (existsSync(webDist)) {
  app.use(express.static(webDist));
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/socket.io")) {
      next();
      return;
    }
    res.sendFile(path.join(webDist, "index.html"));
  });
}

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: "*" },
});

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function shouldComputerAct(room: Room, aiPlayer: PlayerId): boolean {
  return (
    room.state.phase !== "game-over" &&
    computerSeat(room) === aiPlayer &&
    room.state.activePlayer === aiPlayer
  );
}

async function runComputerTurns(room: Room): Promise<void> {
  if (room.aiRunning) return;
  const aiPlayer = computerSeat(room);
  if (!aiPlayer) return;
  if (!shouldComputerAct(room, aiPlayer)) return;

  room.aiRunning = true;
  try {
    while (shouldComputerAct(room, aiPlayer)) {
      await delay(AI_STEP_MS);
      if (!shouldComputerAct(room, aiPlayer)) break;

      if (room.aiCounter) {
        const effective = resolveOpening(
          room.state,
          room.aiOpening ?? undefined,
          { counter: true },
        );
        room.aiOpening = effective.id;
        room.aiCounter = false;
      }
      const cmd = chooseCommand(room.state, {
        opening: room.aiOpening ?? undefined,
      });
      if (!cmd) break;
      const result = applyRoomCommand(room, aiPlayer, cmd);
      if (!result.ok) break;
      io.to(room.code).emit("room:update", publicRoomView(room));
    }
  } finally {
    room.aiRunning = false;
  }
}

function scheduleComputer(room: Room): void {
  void runComputerTurns(room);
}

io.on("connection", (socket) => {
  socket.on(
    "room:join",
    (
      payload: { code: string; preferred?: PlayerId },
      ack?: (response: unknown) => void,
    ) => {
      const result = joinRoom(payload.code, payload.preferred);
      if (!result.ok) {
        ack?.({ ok: false, error: result.error });
        return;
      }
      bindSocket(result.room, result.playerId, socket.id);
      socket.join(result.room.code);
      socket.data.roomCode = result.room.code;
      socket.data.playerId = result.playerId;
      socket.data.token = result.token;
      const view = publicRoomView(result.room);
      ack?.({
        ok: true,
        playerId: result.playerId,
        token: result.token,
        room: view,
      });
      socket.to(result.room.code).emit("room:update", view);
      scheduleComputer(result.room);
    },
  );

  socket.on(
    "room:reconnect",
    (
      payload: { code: string; token: string },
      ack?: (response: unknown) => void,
    ) => {
      const result = reconnectRoom(payload.code, payload.token);
      if (!result.ok) {
        ack?.({ ok: false, error: result.error });
        return;
      }
      bindSocket(result.room, result.playerId, socket.id);
      socket.join(result.room.code);
      socket.data.roomCode = result.room.code;
      socket.data.playerId = result.playerId;
      socket.data.token = payload.token;
      const view = publicRoomView(result.room);
      ack?.({
        ok: true,
        playerId: result.playerId,
        token: payload.token,
        room: view,
      });
      socket.to(result.room.code).emit("room:update", view);
      scheduleComputer(result.room);
    },
  );

  socket.on(
    "room:add-computer",
    (
      payload: { humanSide?: PlayerId } | undefined,
      ack?: (response: unknown) => void,
    ) => {
      const code = socket.data.roomCode as string | undefined;
      const playerId = socket.data.playerId as PlayerId | undefined;
      if (!code || !playerId) {
        ack?.({ ok: false, error: "Not seated in a room" });
        return;
      }
      const room = getRoom(code);
      if (!room) {
        ack?.({ ok: false, error: "Room not found" });
        return;
      }
      const result = addComputerOpponent(room, playerId, payload?.humanSide);
      if (!result.ok) {
        ack?.({ ok: false, error: result.error });
        return;
      }
      if (result.playerId !== playerId) {
        socket.data.playerId = result.playerId;
        bindSocket(room, result.playerId, socket.id);
      }
      const view = publicRoomView(room);
      io.to(code).emit("room:update", view);
      ack?.({ ok: true, playerId: result.playerId, room: view });
      scheduleComputer(room);
    },
  );

  socket.on(
    "game:command",
    (
      payload: { command: GameCommand },
      ack?: (response: unknown) => void,
    ) => {
      const code = socket.data.roomCode as string | undefined;
      const playerId = socket.data.playerId as PlayerId | undefined;
      if (!code || !playerId) {
        ack?.({ ok: false, error: "Not seated in a room" });
        return;
      }
      const room = getRoom(code);
      if (!room) {
        ack?.({ ok: false, error: "Room not found" });
        return;
      }
      if (room.seats[playerId]?.kind === "computer") {
        ack?.({ ok: false, error: "Computer seat cannot submit commands" });
        return;
      }
      const result = applyRoomCommand(room, playerId, payload.command);
      if (!result.ok) {
        ack?.({ ok: false, error: result.error });
        return;
      }
      const view = publicRoomView(room);
      io.to(code).emit("room:update", view);
      ack?.({ ok: true, room: view, events: result.events });
      scheduleComputer(room);
    },
  );

  socket.on("disconnect", () => {
    markDisconnected(socket.id);
    const code = socket.data.roomCode as string | undefined;
    if (code) {
      const room = getRoom(code);
      if (room) {
        socket.to(code).emit("room:update", publicRoomView(room));
      }
    }
  });
});

httpServer.listen(PORT, () => {
  console.log(`Gruntz server listening on http://localhost:${PORT}`);
});
