import { computed, reactive, ref } from "vue";
import {
  applyCommand,
  canSkip,
  createGame,
  currentSlot,
  deployOptions,
  legalMoveDestinations,
  type GameCommand,
  type GameEvent,
  type GameState,
  type LegalDestination,
} from "@gruntz/game-engine";
import type { AttachmentType, PlayerId, UnitType } from "@gruntz/game-data";
import { io, type Socket } from "socket.io-client";

export type Mode = "lobby" | "hotseat" | "online";

export interface Session {
  mode: Mode;
  state: GameState;
  events: GameEvent[];
  error: string | null;
  selectedUnitId: string | null;
  deployUnitType: UnitType | null;
  deployAttachment: AttachmentType | null;
  roomCode: string | null;
  playerId: PlayerId | null;
  token: string | null;
  seats: {
    P1: { connected: boolean } | null;
    P2: { connected: boolean } | null;
  };
}

const session = reactive<Session>({
  mode: "lobby",
  state: createGame(),
  events: [],
  error: null,
  selectedUnitId: null,
  deployUnitType: null,
  deployAttachment: null,
  roomCode: null,
  playerId: null,
  token: null,
  seats: { P1: null, P2: null },
});

let socket: Socket | null = null;

export function useSession() {
  const viewingPlayer = computed<PlayerId>(() => {
    if (session.mode === "online" && session.playerId) return session.playerId;
    return session.state.activePlayer;
  });

  const legalDests = computed<LegalDestination[]>(() => {
    if (!session.selectedUnitId) return [];
    if (session.state.phase !== "act") return [];
    if (currentSlot(session.state) !== "move") return [];
    return legalMoveDestinations(session.state, session.selectedUnitId);
  });

  const legalDeploySpaces = computed(() => {
    if (!session.deployUnitType) return [] as string[];
    const player = viewingPlayer.value;
    return deployOptions(session.state, player, session.deployUnitType);
  });

  const skipAvailable = computed(() =>
    canSkip(session.state, viewingPlayer.value),
  );

  function resetLocalUi() {
    session.selectedUnitId = null;
    session.deployUnitType = null;
    session.deployAttachment = null;
    session.error = null;
  }

  function startHotseat() {
    session.mode = "hotseat";
    session.state = createGame();
    session.events = [];
    session.roomCode = null;
    session.playerId = null;
    session.token = null;
    resetLocalUi();
  }

  function returnToLobby() {
    socket?.disconnect();
    socket = null;
    session.mode = "lobby";
    session.state = createGame();
    session.events = [];
    session.roomCode = null;
    session.playerId = null;
    session.token = null;
    session.seats = { P1: null, P2: null };
    resetLocalUi();
  }

  function applyLocal(playerId: PlayerId, command: GameCommand) {
    const result = applyCommand(session.state, playerId, command);
    if (!result.ok) {
      session.error = result.error?.message ?? "Invalid command";
      return false;
    }
    session.state = result.state;
    session.events.push(...result.events);
    session.error = null;
    resetLocalUi();
    return true;
  }

  async function submit(command: GameCommand) {
    if (session.mode === "hotseat") {
      return applyLocal(session.state.activePlayer, command);
    }
    if (session.mode === "online") {
      if (!socket || !session.playerId) {
        session.error = "Not connected";
        return false;
      }
      return await new Promise<boolean>((resolve) => {
        socket!.emit(
          "game:command",
          { command },
          (response: {
            ok: boolean;
            error?: string;
            room?: {
              state: GameState;
              events: GameEvent[];
              seats: Session["seats"];
            };
          }) => {
            if (!response?.ok) {
              session.error = response?.error ?? "Command rejected";
              resolve(false);
              return;
            }
            if (response.room) {
              session.state = response.room.state;
              session.events = response.room.events;
              session.seats = response.room.seats;
            }
            session.error = null;
            resetLocalUi();
            resolve(true);
          },
        );
      });
    }
    return false;
  }

  function ensureSocket() {
    if (socket) return socket;
    socket = io({ path: "/socket.io" });
    socket.on(
      "room:update",
      (room: {
        state: GameState;
        events: GameEvent[];
        seats: Session["seats"];
        code: string;
      }) => {
        session.state = room.state;
        session.events = room.events;
        session.seats = room.seats;
        session.roomCode = room.code;
      },
    );
    return socket;
  }

  async function createOnlineRoom() {
    const res = await fetch("/rooms", { method: "POST" });
    const data = (await res.json()) as { code: string };
    await joinOnlineRoom(data.code);
  }

  async function joinOnlineRoom(code: string) {
    const s = ensureSocket();
    await new Promise<void>((resolve, reject) => {
      s.emit(
        "room:join",
        { code },
        (response: {
          ok: boolean;
          error?: string;
          playerId?: PlayerId;
          token?: string;
          room?: {
            code: string;
            state: GameState;
            events: GameEvent[];
            seats: Session["seats"];
          };
        }) => {
          if (!response?.ok) {
            session.error = response?.error ?? "Join failed";
            reject(new Error(session.error));
            return;
          }
          session.mode = "online";
          session.playerId = response.playerId ?? null;
          session.token = response.token ?? null;
          if (response.token) {
            localStorage.setItem(
              `gruntz-room-${response.room?.code}`,
              response.token,
            );
          }
          if (response.room) {
            session.roomCode = response.room.code;
            session.state = response.room.state;
            session.events = response.room.events;
            session.seats = response.room.seats;
          }
          resetLocalUi();
          resolve();
        },
      );
    });
  }

  async function tryReconnect(code: string) {
    const token = localStorage.getItem(`gruntz-room-${code}`);
    if (!token) return false;
    const s = ensureSocket();
    return await new Promise<boolean>((resolve) => {
      s.emit(
        "room:reconnect",
        { code, token },
        (response: {
          ok: boolean;
          playerId?: PlayerId;
          token?: string;
          room?: {
            code: string;
            state: GameState;
            events: GameEvent[];
            seats: Session["seats"];
          };
        }) => {
          if (!response?.ok) {
            resolve(false);
            return;
          }
          session.mode = "online";
          session.playerId = response.playerId ?? null;
          session.token = response.token ?? null;
          if (response.room) {
            session.roomCode = response.room.code;
            session.state = response.room.state;
            session.events = response.room.events;
            session.seats = response.room.seats;
          }
          resetLocalUi();
          resolve(true);
        },
      );
    });
  }

  return {
    session,
    viewingPlayer,
    legalDests,
    legalDeploySpaces,
    skipAvailable,
    startHotseat,
    returnToLobby,
    submit,
    createOnlineRoom,
    joinOnlineRoom,
    tryReconnect,
    joinCode: ref(""),
  };
}
