<script setup lang="ts">
import { ref } from "vue";

const props = defineProps<{
  startHotseat: () => void;
  createRoom: () => Promise<void>;
  joinRoom: (code: string) => Promise<void>;
}>();

const joinCode = ref("");
const busy = ref(false);
const error = ref<string | null>(null);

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
    <p>Browser PvP — hotseat or online rooms with an authoritative server.</p>
    <div class="lobby-actions">
      <button
        data-testid="hotseat"
        :disabled="busy"
        @click="run(() => props.startHotseat())"
      >
        Start hotseat
      </button>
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
