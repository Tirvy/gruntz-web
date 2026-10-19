import cors from "cors";
import express from "express";
import { createServer } from "node:http";
import { Server } from "socket.io";
import type { GameCommand } from "@gruntz/game-engine";
import type { PlayerId } from "@gruntz/game-data";
import {
  applyRoomCommand,
  bindSocket,
  createRoom,
  getRoom,
  joinRoom,
  markDisconnected,
  publicRoomView,
  reconnectRoom,
} from "./rooms.js";

const PORT = Number(process.env.PORT ?? 3001);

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

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: "*" },
});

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
      const result = applyRoomCommand(room, playerId, payload.command);
      if (!result.ok) {
        ack?.({ ok: false, error: result.error });
        return;
      }
      const view = publicRoomView(room);
      io.to(code).emit("room:update", view);
      ack?.({ ok: true, room: view, events: result.events });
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
