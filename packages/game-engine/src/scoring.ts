import {
  BOARD_BY_ID,
  CONTROL_POINT_HOLDERS,
  CONTROL_POINT_IDS,
  type PlayerId,
} from "@gruntz/game-data";
import type { GameEvent, GameState } from "./types.js";
import { groundUnitAt } from "./helpers.js";

export function countHeldControlPoints(
  state: GameState,
  player: PlayerId,
): number {
  let held = 0;
  for (const cpId of CONTROL_POINT_IDS) {
    const unit = groundUnitAt(state, cpId);
    if (
      unit &&
      unit.owner === player &&
      (CONTROL_POINT_HOLDERS as readonly string[]).includes(unit.type)
    ) {
      held += 1;
    }
  }
  return held;
}

export function starsForHeld(held: number): number {
  if (held >= 3) return 2;
  if (held === 2) return 1;
  return 0;
}

/** Score after Deploy slots complete. Mutates draft state. */
export function applyEndOfTurnScoring(
  state: GameState,
  player: PlayerId,
  events: GameEvent[],
): void {
  const held = countHeldControlPoints(state, player);
  const gained = starsForHeld(held);
  if (gained > 0) {
    const total = (state.stars[player] ?? 0) + gained;
    state.stars[player] = total;
    events.push({
      type: "SCORE",
      message: `${player} holds ${held} Control Point(s) and gains ${gained} Victory Star(s) (total ${total})`,
      player,
      held,
      gained,
      total,
    });
  }
  if ((state.stars[player] ?? 0) >= 3) {
    state.winner = player;
    state.phase = "game-over";
    events.push({
      type: "VICTORY",
      message: `${player} wins by Victory Stars`,
      player,
      reason: "stars",
    });
  }
}

export function isEnemyHq(
  spaceId: string,
  player: PlayerId,
): boolean {
  const space = BOARD_BY_ID.get(spaceId);
  if (!space || space.special !== "hq") return false;
  return space.owner !== null && space.owner !== player;
}
