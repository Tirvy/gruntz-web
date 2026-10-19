<script setup lang="ts">
import { computed } from "vue";
import type { AttachmentType, UnitType } from "@gruntz/game-data";
import {
  currentSlot,
  type GameEvent,
  type GameState,
  type LegalDestination,
} from "@gruntz/game-engine";
import BoardView from "./BoardView.vue";
import type { Session } from "../session";

const props = defineProps<{
  session: Session;
  legalDests: LegalDestination[];
  legalDeploySpaces: string[];
  skipAvailable: boolean;
  viewingPlayer: "P1" | "P2";
}>();

const emit = defineEmits<{
  selectUnit: [unitId: string];
  selectSpace: [spaceId: string];
  choosePattern: [pattern: "1M2D" | "2M1D"];
  setDeployType: [type: UnitType | null];
  setAttachment: [attachment: AttachmentType | null];
  skip: [];
  proposeDraw: [];
  acceptDraw: [];
  rematch: [];
  lobby: [];
  addComputer: [];
}>();

const phaseLabel = computed(() => {
  const s = props.session.state;
  if (s.phase === "setup-p1") return "Setup — Attacker deploys";
  if (s.phase === "setup-p2") return "Setup — Defender deploys";
  if (s.phase === "choose-pattern") return "Choose turn pattern";
  if (s.phase === "act") {
    const slot = currentSlot(s);
    return `Action ${s.slotIndex + 1}/3 — ${slot ?? "?"}`;
  }
  if (s.winner === "draw") return "Draw";
  if (s.winner) return `${s.winner} wins`;
  return s.phase;
});

const canAct = computed(() => {
  if (props.session.mode === "hotseat") return true;
  return props.session.playerId === props.session.state.activePlayer;
});

const waitingForComputer = computed(
  () =>
    (props.session.mode === "ai" ||
      (props.session.mode === "online" &&
        props.session.seats[props.session.state.activePlayer]?.kind ===
          "computer")) &&
    !canAct.value &&
    props.session.state.phase !== "game-over",
);

const canAddComputer = computed(() => {
  if (props.session.mode !== "online" || !props.session.playerId) return false;
  const other = props.session.playerId === "P1" ? "P2" : "P1";
  return props.session.seats[other] === null;
});

function seatLabel(seat: Session["seats"]["P1"]): string {
  if (!seat) return "empty";
  if (seat.kind === "computer") return "computer";
  return seat.connected ? "online" : "offline";
}

const invent = computed(() => props.session.state.inventories[props.viewingPlayer]);

const deployTypes: UnitType[] = [
  "grunt",
  "captain",
  "tank",
  "truck",
  "fighter",
  "bomber",
];

function inventoryCount(type: UnitType): number {
  const inv = invent.value;
  if (type === "fighter" || type === "bomber") return inv.aircraft;
  if (type === "grunt") return inv.grunt;
  if (type === "captain") return inv.captain;
  if (type === "tank") return inv.tank;
  if (type === "truck") return inv.truck;
  return 0;
}

const recentEvents = computed(() =>
  [...props.session.events].slice(-12).reverse(),
);

const isDeployPhase = computed(() => {
  const s = props.session.state;
  if (s.phase === "setup-p1" || s.phase === "setup-p2") return true;
  return s.phase === "act" && currentSlot(s) === "deploy";
});
</script>

<template>
  <div>
    <div class="status-bar panel">
      <span class="badge" :class="session.state.activePlayer.toLowerCase()">
        Active: {{ session.state.activePlayer }}
      </span>
      <span class="badge">{{ phaseLabel }}</span>
      <span class="badge p1">P1 ★ {{ session.state.stars.P1 }}</span>
      <span class="badge p2">P2 ★ {{ session.state.stars.P2 }}</span>
      <span v-if="session.mode === 'online'" class="badge">
        Room {{ session.roomCode }} · You {{ session.playerId }}
      </span>
      <span v-if="session.mode === 'ai'" class="badge">
        vs Computer · You {{ session.playerId }}
      </span>
      <button class="secondary" data-testid="lobby" @click="emit('lobby')">
        Lobby
      </button>
    </div>

    <div class="game-layout">
      <BoardView
        :state="session.state as GameState"
        :selected-unit-id="session.selectedUnitId"
        :legal-dests="legalDests"
        :legal-deploy-spaces="legalDeploySpaces"
        :deploy-mode="isDeployPhase && !!session.deployUnitType"
        @select-unit="emit('selectUnit', $event)"
        @select-space="emit('selectSpace', $event)"
      />

      <aside class="sidebar">
        <div class="panel">
          <h2>Actions</h2>
          <p
            v-if="waitingForComputer"
            class="token-box"
            data-testid="ai-thinking"
          >
            Computer is thinking…
          </p>
          <p v-else-if="!canAct" class="error">Waiting for opponent…</p>
          <p v-if="session.error" class="error" data-testid="error">
            {{ session.error }}
          </p>

          <div
            v-if="session.state.phase === 'choose-pattern' && canAct"
            class="choice-grid"
          >
            <button
              data-testid="pattern-1m2d"
              @click="emit('choosePattern', '1M2D')"
            >
              1 Move + 2 Deploy
            </button>
            <button
              data-testid="pattern-2m1d"
              @click="emit('choosePattern', '2M1D')"
            >
              2 Move + 1 Deploy
            </button>
          </div>

          <div v-if="isDeployPhase && canAct">
            <h2>Deploy</h2>
            <div class="choice-grid">
              <button
                v-for="type in deployTypes"
                :key="type"
                class="secondary"
                :data-testid="`deploy-${type}`"
                :disabled="inventoryCount(type) <= 0"
                @click="emit('setDeployType', type)"
              >
                {{ type }} ({{ inventoryCount(type) }})
              </button>
            </div>
            <div
              v-if="
                session.deployUnitType === 'tank' ||
                session.deployUnitType === 'truck'
              "
              class="choice-grid"
              style="margin-top: 0.5rem"
            >
              <button
                class="secondary"
                :disabled="invent.cannon <= 0"
                @click="emit('setAttachment', 'cannon')"
              >
                Cannon ({{ invent.cannon }})
              </button>
              <button
                class="secondary"
                :disabled="invent.transport <= 0"
                @click="emit('setAttachment', 'transport')"
              >
                Transport ({{ invent.transport }})
              </button>
              <button
                class="secondary"
                :disabled="invent.antiAir <= 0"
                @click="emit('setAttachment', 'anti-air')"
              >
                Anti-Air ({{ invent.antiAir }})
              </button>
            </div>
            <p v-if="session.deployUnitType" class="token-box">
              Selected: {{ session.deployUnitType }}
              <template v-if="session.deployAttachment">
                + {{ session.deployAttachment }}
              </template>
              — click a highlighted space
            </p>
          </div>

          <div
            v-if="session.state.phase === 'act' && currentSlot(session.state) === 'move' && canAct"
            class="token-box"
          >
            Select a unit, then a highlighted destination.
          </div>

          <div class="choice-grid" style="margin-top: 0.75rem">
            <button
              v-if="skipAvailable && canAct"
              data-testid="skip"
              class="secondary"
              @click="emit('skip')"
            >
              Skip action
            </button>
            <button class="secondary" @click="emit('proposeDraw')">
              Propose draw
            </button>
            <button
              v-if="
                session.state.drawProposedBy &&
                session.state.drawProposedBy !== viewingPlayer
              "
              @click="emit('acceptDraw')"
            >
              Accept draw
            </button>
            <button
              v-if="session.state.phase === 'game-over'"
              data-testid="rematch"
              @click="emit('rematch')"
            >
              Rematch
            </button>
            <button
              v-if="canAddComputer"
              class="secondary"
              data-testid="add-computer"
              @click="emit('addComputer')"
            >
              Add computer opponent
            </button>
          </div>
        </div>

        <div class="panel">
          <h2>Event log</h2>
          <ul data-testid="event-log">
            <li v-for="(ev, i) in recentEvents" :key="i">
              {{ (ev as GameEvent).message }}
            </li>
          </ul>
        </div>

        <div v-if="session.mode === 'online' && session.token" class="panel">
          <h2>Reconnect token</h2>
          <p class="token-box">{{ session.token }}</p>
          <p class="token-box">
            Seats —
            P1: {{ seatLabel(session.seats.P1) }},
            P2: {{ seatLabel(session.seats.P2) }}
          </p>
        </div>
      </aside>
    </div>
  </div>
</template>
