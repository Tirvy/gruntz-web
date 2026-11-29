<script setup lang="ts">
import { ref } from "vue";
import type { PlayerId } from "@gruntz/game-data";
import { OPENINGS, type OpeningId } from "@gruntz/game-ai";

const props = defineProps<{
  startHotseat: () => void;
  startAi: (humanSide: PlayerId, selection?: OpeningId | "random") => void;
  createRoom: () => Promise<void>;
  joinRoom: (code: string) => Promise<void>;
}>();

const joinCode = ref("");
const busy = ref(false);
const error = ref<string | null>(null);
const aiSide = ref<PlayerId>("P1");
const aiOpening = ref<OpeningId | "adaptive" | "random">("adaptive");

function startComputer() {
  const selection =
    aiOpening.value === "adaptive"
      ? undefined
      : aiOpening.value === "random"
        ? "random"
        : aiOpening.value;
  return props.startAi(aiSide.value, selection);
}

async function run(action: () => Promise<void> | void) {
  busy.value = true;
  error.value = null;
  try {
    await action();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Something went wrong";
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="lobby panel">
    <h1>Gruntz</h1>
    <p>
      Browser play — hotseat, computer opponent, or online rooms with an
      authoritative server.
    </p>
    <div class="lobby-actions">
      <button
        data-testid="hotseat"
        :disabled="busy"
        @click="run(() => props.startHotseat())"
      >
        Start hotseat
      </button>

      <div class="lobby-row">
        <label class="token-box" style="margin: 0; flex: 1">
          You play as
          <select
            v-model="aiSide"
            data-testid="ai-side"
            aria-label="Side against computer"
            style="margin-left: 0.5rem"
          >
            <option value="P1">Attacker (P1)</option>
            <option value="P2">Defender (P2)</option>
          </select>
        </label>
        <label class="token-box" style="margin: 0; flex: 1">
          Computer opening
          <select
            v-model="aiOpening"
            data-testid="ai-opening"
            aria-label="Computer opening strategy"
            style="margin-left: 0.5rem"
          >
            <option value="adaptive">Adaptive (recommended)</option>
            <option value="random">Random (variety)</option>
            <option
              v-for="opening in OPENINGS"
              :key="opening.id"
              :value="opening.id"
            >
              {{ opening.name }}
            </option>
          </select>
        </label>
      </div>
      <div class="lobby-row">
        <button
          data-testid="play-ai"
          :disabled="busy"
          @click="run(startComputer)"
        >
          Play vs computer
        </button>
      </div>

      <button
        class="secondary"
        data-testid="create-room"
        :disabled="busy"
        @click="run(() => props.createRoom())"
      >
        Create online room
      </button>
      <div class="lobby-row">
        <input
          v-model="joinCode"
          data-testid="join-code"
          maxlength="4"
          placeholder="Room code"
          aria-label="Room code"
          @keyup.enter="run(() => props.joinRoom(joinCode.trim().toUpperCase()))"
        />
        <button
          class="secondary"
          data-testid="join-room"
          :disabled="busy || joinCode.trim().length < 4"
          @click="run(() => props.joinRoom(joinCode.trim().toUpperCase()))"
        >
          Join
        </button>
      </div>
      <p v-if="error" class="error">{{ error }}</p>
    </div>
  </div>
</template>
