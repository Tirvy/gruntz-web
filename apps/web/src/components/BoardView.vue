<script setup lang="ts">
import { computed } from "vue";
import {
  BOARD_SPACES,
  FLIGHT_PATHS,
  type BoardSpace,
} from "@gruntz/game-data";
import type { GameState, LegalDestination, Unit } from "@gruntz/game-engine";

const props = defineProps<{
  state: GameState;
  selectedUnitId: string | null;
  legalDests: LegalDestination[];
  legalDeploySpaces: string[];
  deployMode: boolean;
}>();

const emit = defineEmits<{
  selectUnit: [unitId: string];
  selectSpace: [spaceId: string];
}>();

const CELL = 56;
const PAD = 24;

function cellFill(space: BoardSpace): string {
  if (space.terrain === "inaccessible") return "#0f172a";
  if (space.terrain === "air") return "#1e3a5f";
  if (space.special === "hq") return "#3b2f1a";
  if (space.special === "control-point") return "#312e81";
  if (space.special === "backline") return "#1f2937";
  return "#243044";
}

function cellStroke(space: BoardSpace): string {
  if (props.legalDeploySpaces.includes(space.id) && props.deployMode) {
    return "#4ade80";
  }
  const dest = props.legalDests.find((d) => d.spaceId === space.id);
  if (dest?.isAttack) return "#fbbf24";
  if (dest) return "#4ade80";
  if (props.selectedUnitId) {
    const unit = props.state.units.find((u) => u.id === props.selectedUnitId);
    if (unit?.spaceId === space.id) return "#818cf8";
  }
  return "#475569";
}

function unitsOn(spaceId: string): Unit[] {
  return props.state.units.filter((u) => u.spaceId === spaceId);
}

function unitShort(unit: Unit): string {
  const map: Record<string, string> = {
    grunt: "G",
    captain: "C",
    tank: "Tk",
    truck: "Tr",
    fighter: "F",
    bomber: "B",
  };
  const base = map[unit.type] ?? "?";
  if (unit.attachment === "cannon") return `${base}+Cn`;
  if (unit.attachment === "transport") return `${base}+Tp`;
  if (unit.attachment === "anti-air") return `${base}+AA`;
  return base;
}

const width = computed(() => PAD * 2 + 9 * CELL);
const height = computed(() => PAD * 2 + 7 * CELL);

function onCellClick(space: BoardSpace) {
  const units = unitsOn(space.id);
  const dest = props.legalDests.find((d) => d.spaceId === space.id);
  if (dest || (props.deployMode && props.legalDeploySpaces.includes(space.id))) {
    emit("selectSpace", space.id);
    return;
  }
  if (units.length > 0) {
    // Prefer ground unit for selection if both somehow present (separate layers).
    const ground = units.find(
      (u) => u.type !== "fighter" && u.type !== "bomber",
    );
    emit("selectUnit", (ground ?? units[0]!).id);
    return;
  }
  emit("selectSpace", space.id);
}
</script>

<template>
  <div class="board-wrap">
    <svg
      class="board-svg"
      :viewBox="`0 0 ${width} ${height}`"
      role="img"
      aria-label="Gruntz board"
    >
      <!-- Flight paths -->
      <g opacity="0.55">
        <line
          v-for="path in FLIGHT_PATHS"
          :key="path.id"
          :x1="PAD + path.from.x * CELL + CELL / 2"
          :y1="PAD + path.from.y * CELL + CELL / 2"
          :x2="PAD + path.to.x * CELL + CELL / 2"
          :y2="PAD + path.to.y * CELL + CELL / 2"
          stroke="#7dd3fc"
          stroke-width="2"
          stroke-dasharray="4 4"
        />
      </g>

      <g
        v-for="space in BOARD_SPACES"
        :key="space.id"
        @click="onCellClick(space)"
        style="cursor: pointer"
      >
        <rect
          :x="PAD + space.x * CELL"
          :y="PAD + space.y * CELL"
          :width="CELL - 2"
          :height="CELL - 2"
          rx="8"
          :fill="cellFill(space)"
          :stroke="cellStroke(space)"
          :stroke-width="
            legalDests.some((d) => d.spaceId === space.id) ||
            (deployMode && legalDeploySpaces.includes(space.id))
              ? 3
              : 1
          "
        />
        <text
          class="cell-label"
          :x="PAD + space.x * CELL + 6"
          :y="PAD + space.y * CELL + 14"
        >
          {{ space.tileCode }}
        </text>
        <template v-for="(unit, idx) in unitsOn(space.id)" :key="unit.id">
          <circle
            :cx="PAD + space.x * CELL + CELL / 2"
            :cy="PAD + space.y * CELL + CELL / 2 + idx * 4"
            r="16"
            :fill="unit.owner === 'P1' ? '#0ea5e9' : '#f43f5e'"
            :stroke="selectedUnitId === unit.id ? '#c4b5fd' : '#e2e8f0'"
            stroke-width="2"
          />
          <text
            class="unit-label"
            :x="PAD + space.x * CELL + CELL / 2"
            :y="PAD + space.y * CELL + CELL / 2 + 4 + idx * 4"
            text-anchor="middle"
            fill="#0f172a"
          >
            {{ unitShort(unit) }}
          </text>
        </template>
      </g>
    </svg>
  </div>
</template>
