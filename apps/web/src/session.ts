import { computed, reactive, ref } from "vue";
import {
  chooseCommand,
  RANDOM_OPENING_POOL,
  resolveOpening,
  type OpeningId,
} from "@gruntz/game-ai";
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

export type Mode = "lobby" | "hotseat" | "online" | "ai";

export type SeatPublic = {
  connected: boolean;
  kind: "human" | "computer";
} | null;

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
  computerPlayerId: PlayerId | null;
  aiThinking: boolean;
  /** Opening plan used for the computer seat in local play. */
  aiOpening: OpeningId | null;
  /** Let the computer counter the Attacker's revealed setup as Defender. */
  aiCounter: boolean;
  token: string | null;
  seats: {
    P1: SeatPublic;
    P2: SeatPublic;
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
  computerPlayerId: null,
  aiThinking: false,
  aiOpening: null,
  aiCounter: false,
  token: null,
  seats: { P1: null, P2: null },
});

let socket: Socket | null = null;
let aiRunId = 0;

const AI_STEP_MS = 350;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function randomOpening(): OpeningId {
  const index = Math.floor(Math.random() * RANDOM_OPENING_POOL.length);
  return RANDOM_OPENING_POOL[index] ?? RANDOM_OPENING_POOL[0]!;
}

function opponent(player: PlayerId): PlayerId {
  return player === "P1" ? "P2" : "P1";
}

export function useSession() {
  const viewingPlayer = computed<PlayerId>(() => {
    if (
      (session.mode === "online" || session.mode === "ai") &&
      session.playerId
    ) {
      return session.playerId;
    }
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
    aiRunId += 1;
    session.aiThinking = false;
    session.mode = "hotseat";
    session.state = createGame();
    session.events = [];
    session.roomCode = null;
    session.playerId = null;
    session.computerPlayerId = null;
    session.aiOpening = null;
    session.aiCounter = false;
    session.token = null;
    resetLocalUi();
  }

  function startAi(
    humanSide: PlayerId = "P1",
    selection?: OpeningId | "random",
  ) {
    aiRunId += 1;
    session.mode = "ai";
    session.state = createGame();
    session.events = [];
    session.roomCode = null;
    session.playerId = humanSide;
    session.computerPlayerId = opponent(humanSide);

    if (selection === "random") {
      session.aiOpening = randomOpening();
      session.aiCounter = false;
    } else if (selection) {
      session.aiOpening = selection;
      session.aiCounter = false;
    } else {
      // Adaptive: the strongest Attacker plan, plus a Defender counter.
      session.aiOpening = "control";
      session.aiCounter = true;
    }

    session.token = null;
    session.aiThinking = false;
    session.seats = {
      P1:
        humanSide === "P1"
          ? { connected: true, kind: "human" }
          : { connected: true, kind: "computer" },
      P2:
        humanSide === "P2"
          ? { connected: true, kind: "human" }
          : { connected: true, kind: "computer" },
    };
    resetLocalUi();
    void runComputerTurns();
  }

  function returnToLobby() {
    aiRunId += 1;
    session.aiThinking = false;
    socket?.disconnect();
    socket = null;
    session.mode = "lobby";
    session.state = createGame();
    session.events = [];
    session.roomCode = null;
    session.playerId = null;
    session.computerPlayerId = null;
    session.aiOpening = null;
    session.aiCounter = false;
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

  async function runComputerTurns() {
    if (session.mode !== "ai" || !session.computerPlayerId) return;
    const run = ++aiRunId;
    while (
      session.mode === "ai" &&
      run === aiRunId &&
      session.state.phase !== "game-over" &&
      session.state.activePlayer === session.computerPlayerId
    ) {
      session.aiThinking = true;
      await delay(AI_STEP_MS);
      if (session.mode !== "ai" || run !== aiRunId) break;

      if (session.aiCounter) {
        const effective = resolveOpening(
          session.state,
          session.aiOpening ?? undefined,
          { counter: true },
        );
        session.aiOpening = effective.id;
        session.aiCounter = false;
      }
      const cmd = chooseCommand(session.state, {
        opening: session.aiOpening ?? undefined,
      });
      if (!cmd) {
        session.error = "Computer has no legal command";
        break;
      }
      const ok = applyLocal(session.computerPlayerId, cmd);
      if (!ok) break;
    }
    if (run === aiRunId) {
      session.aiThinking = false;
    }
  }

  async function submit(command: GameCommand) {
    if (session.mode === "hotseat") {
      return applyLocal(session.state.activePlayer, command);
    }
    if (session.mode === "ai") {
      if (!session.playerId) {
        session.error = "No human seat";
        return false;
      }
      if (
        command.type !== "REMATCH" &&
        command.type !== "PROPOSE_DRAW" &&
        command.type !== "ACCEPT_DRAW" &&
        session.state.activePlayer !== session.playerId
      ) {
        session.error = "It is not your turn";
        return false;
      }
      const ok = applyLocal(session.playerId, command);
      if (ok) {
        if (command.type === "REMATCH") {
          session.aiOpening = randomOpening();
          session.aiCounter = true;
        }
        await runComputerTurns();
      }
      return ok;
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
          session.computerPlayerId = null;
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

  async function addComputerOpponent(humanSide?: PlayerId) {
    if (!socket || session.mode !== "online") {
      session.error = "Not in an online room";
      return false;
    }
    return await new Promise<boolean>((resolve) => {
      socket!.emit(
        "room:add-computer",
        humanSide ? { humanSide } : {},
        (response: {
          ok: boolean;
          error?: string;
          room?: {
            code: string;
            state: GameState;
            events: GameEvent[];
            seats: Session["seats"];
          };
          playerId?: PlayerId;
        }) => {
          if (!response?.ok) {
            session.error = response?.error ?? "Could not add computer";
            resolve(false);
            return;
          }
          if (response.playerId) {
            session.playerId = response.playerId;
          }
          if (response.room) {
            session.roomCode = response.room.code;
            session.state = response.room.state;
            session.events = response.room.events;
            session.seats = response.room.seats;
          }
          session.error = null;
          resolve(true);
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
    startAi,
    returnToLobby,
    submit,
    createOnlineRoom,
    joinOnlineRoom,
    addComputerOpponent,
    tryReconnect,
    joinCode: ref(""),
  };
}
