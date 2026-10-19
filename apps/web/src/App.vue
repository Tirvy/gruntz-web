<script setup lang="ts">
import type { AttachmentType, UnitType } from "@gruntz/game-data";
import { currentSlot } from "@gruntz/game-engine";
import LobbyView from "./components/LobbyView.vue";
import GameView from "./components/GameView.vue";
import { useSession } from "./session";

const {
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
} = useSession();

function onSelectUnit(unitId: string) {
  const unit = session.state.units.find((u) => u.id === unitId);
  if (!unit) return;
  if (session.mode === "online" || session.mode === "ai") {
    if (unit.owner !== session.playerId) return;
    if (session.playerId !== session.state.activePlayer) return;
  }
  if (session.mode === "hotseat" && unit.owner !== session.state.activePlayer) {
    return;
  }
  session.selectedUnitId = unitId;
  session.deployUnitType = null;
  session.error = null;
}

async function onSelectSpace(spaceId: string) {
  const s = session.state;

  if (session.selectedUnitId && currentSlot(s) === "move") {
    await submit({
      type: "MOVE",
      unitId: session.selectedUnitId,
      destinationId: spaceId,
    });
    return;
  }

  const deploying =
    s.phase === "setup-p1" ||
    s.phase === "setup-p2" ||
    (s.phase === "act" && currentSlot(s) === "deploy");

  if (deploying && session.deployUnitType) {
    const needsAttachment =
      session.deployUnitType === "tank" || session.deployUnitType === "truck";
    if (needsAttachment && !session.deployAttachment) {
      session.error = "Choose an attachment for the vehicle";
      return;
    }
    await submit({
      type: "DEPLOY",
      unitType: session.deployUnitType,
      destinationId: spaceId,
      attachment: session.deployAttachment ?? undefined,
    });
  }
}

async function onChoosePattern(pattern: "1M2D" | "2M1D") {
  await submit({ type: "CHOOSE_PATTERN", pattern });
}

function setDeployType(type: UnitType | null) {
  session.deployUnitType = type;
  session.selectedUnitId = null;
  session.deployAttachment = null;
  session.error = null;
}

function setAttachment(attachment: AttachmentType | null) {
  session.deployAttachment = attachment;
}

async function onAddComputer() {
  await addComputerOpponent();
}
</script>

<template>
  <div class="app-shell">
    <LobbyView
      v-if="session.mode === 'lobby'"
      :start-hotseat="startHotseat"
      :start-ai="startAi"
      :create-room="createOnlineRoom"
      :join-room="joinOnlineRoom"
    />
    <GameView
      v-else
      :session="session"
      :legal-dests="legalDests"
      :legal-deploy-spaces="legalDeploySpaces"
      :skip-available="skipAvailable"
      :viewing-player="viewingPlayer"
      @select-unit="onSelectUnit"
      @select-space="onSelectSpace"
      @choose-pattern="onChoosePattern"
      @set-deploy-type="setDeployType"
      @set-attachment="setAttachment"
      @skip="submit({ type: 'SKIP' })"
      @propose-draw="submit({ type: 'PROPOSE_DRAW' })"
      @accept-draw="submit({ type: 'ACCEPT_DRAW' })"
      @rematch="submit({ type: 'REMATCH' })"
      @lobby="returnToLobby"
      @add-computer="onAddComputer"
    />
  </div>
</template>
