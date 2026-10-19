import type { PlayerId } from "@gruntz/game-data";
import type {
  CommandResult,
  GameCommand,
  GameEvent,
  GameState,
} from "./types.js";
import { executeMove } from "./applyMove.js";
import { createGame } from "./createGame.js";
import { executeDeploy, hasAnyLegalDeploy } from "./deploy.js";
import {
  cloneState,
  currentSlot,
  fail,
  getUnit,
  opponent,
  slotsForPattern,
} from "./helpers.js";
import { canSkip, hasAnyLegalMove } from "./legal.js";
import { applyEndOfTurnScoring } from "./scoring.js";

function advanceAfterAction(
  state: GameState,
  events: GameEvent[],
): void {
  if (state.phase === "game-over") return;

  if (state.phase === "setup-p1") {
    state.setupRemaining -= 1;
    if (state.setupRemaining <= 0) {
      state.phase = "setup-p2";
      state.activePlayer = "P2";
      state.setupRemaining = 3;
      events.push({
        type: "PHASE",
        message: "Defender (P2) deploys starting units",
      });
    }
    return;
  }

  if (state.phase === "setup-p2") {
    state.setupRemaining -= 1;
    if (state.setupRemaining <= 0) {
      state.phase = "choose-pattern";
      state.activePlayer = "P1";
      state.setupRemaining = 0;
      events.push({
        type: "PHASE",
        message: "Setup complete. Attacker (P1) chooses turn pattern",
      });
    }
    return;
  }

  if (state.phase === "act") {
    state.slotIndex += 1;
    if (state.slotIndex >= state.slots.length) {
      applyEndOfTurnScoring(state, state.activePlayer, events);
      if (state.winner) return;
      state.activePlayer = opponent(state.activePlayer);
      state.phase = "choose-pattern";
      state.pattern = null;
      state.slots = [];
      state.slotIndex = 0;
      state.drawProposedBy = null;
      events.push({
        type: "TURN_END",
        message: `${state.activePlayer}'s turn — choose pattern`,
        player: state.activePlayer,
      });
    }
  }
}

export function applyCommand(
  state: GameState,
  playerId: PlayerId,
  command: GameCommand,
): CommandResult {
  if (command.type === "REMATCH") {
    const next = createGame();
    return {
      ok: true,
      state: next,
      events: [{ type: "REMATCH", message: "New game started" }],
    };
  }

  if (state.phase === "game-over") {
    if (command.type === "PROPOSE_DRAW" || command.type === "ACCEPT_DRAW") {
      return fail(state, "GAME_OVER", "Game is already over");
    }
    return fail(state, "GAME_OVER", "Game is already over");
  }

  // Draw can be proposed/accepted outside turn ownership constraints lightly:
  // either player may propose; only opponent may accept.
  if (command.type === "PROPOSE_DRAW") {
    if (state.drawProposedBy === playerId) {
      return fail(state, "DRAW", "You already proposed a draw");
    }
    const draft = cloneState(state);
    draft.drawProposedBy = playerId;
    return {
      ok: true,
      state: draft,
      events: [
        {
          type: "DRAW_PROPOSED",
          message: `${playerId} proposed a mutual draw`,
          player: playerId,
        },
      ],
    };
  }

  if (command.type === "ACCEPT_DRAW") {
    if (!state.drawProposedBy) {
      return fail(state, "DRAW", "No draw proposal pending");
    }
    if (state.drawProposedBy === playerId) {
      return fail(state, "DRAW", "Cannot accept your own draw proposal");
    }
    const draft = cloneState(state);
    draft.winner = "draw";
    draft.phase = "game-over";
    draft.drawProposedBy = null;
    return {
      ok: true,
      state: draft,
      events: [
        {
          type: "DRAW",
          message: "Players agreed to a draw",
        },
      ],
    };
  }

  if (state.activePlayer !== playerId) {
    return fail(state, "NOT_YOUR_TURN", "It is not your turn");
  }

  const draft = cloneState(state);
  const events: GameEvent[] = [];

  switch (command.type) {
    case "CHOOSE_PATTERN": {
      if (draft.phase !== "choose-pattern") {
        return fail(state, "PHASE", "Not choosing a pattern now");
      }
      draft.pattern = command.pattern;
      draft.slots = slotsForPattern(command.pattern);
      draft.slotIndex = 0;
      draft.phase = "act";
      events.push({
        type: "PATTERN",
        message: `${playerId} chose ${command.pattern}`,
        player: playerId,
        pattern: command.pattern,
      });
      return { ok: true, state: draft, events };
    }

    case "DEPLOY": {
      const inSetup =
        draft.phase === "setup-p1" || draft.phase === "setup-p2";
      if (!inSetup) {
        if (draft.phase !== "act") {
          return fail(state, "PHASE", "Cannot deploy in this phase");
        }
        const slot = currentSlot(draft);
        if (slot !== "deploy") {
          return fail(state, "SLOT", "Current slot is not Deploy");
        }
      }

      const result = executeDeploy(
        draft,
        playerId,
        command.unitType,
        command.destinationId,
        command.attachment,
        events,
      );
      if (!result.ok) {
        return fail(state, "DEPLOY", result.reason);
      }

      advanceAfterAction(draft, events);
      return { ok: true, state: draft, events };
    }

    case "MOVE": {
      if (draft.phase !== "act") {
        return fail(state, "PHASE", "Cannot move in this phase");
      }
      const slot = currentSlot(draft);
      if (slot !== "move") {
        return fail(state, "SLOT", "Current slot is not Move");
      }

      const unit = getUnit(draft, command.unitId);
      if (!unit) return fail(state, "UNIT", "Unit not found");
      if (unit.owner !== playerId) {
        return fail(state, "OWNER", "You do not own that unit");
      }

      const result = executeMove(draft, unit, command.destinationId, events);
      if (!result.ok) {
        return fail(state, "MOVE", result.reason);
      }

      advanceAfterAction(draft, events);
      return { ok: true, state: draft, events };
    }

    case "SKIP": {
      if (draft.phase !== "act") {
        return fail(state, "PHASE", "Cannot skip in this phase");
      }
      if (!canSkip(draft, playerId)) {
        const slot = currentSlot(draft);
        if (slot === "move" && hasAnyLegalMove(draft, playerId)) {
          return fail(state, "SKIP", "A legal Move still exists");
        }
        if (slot === "deploy" && hasAnyLegalDeploy(draft, playerId)) {
          return fail(state, "SKIP", "A legal Deploy still exists");
        }
        return fail(state, "SKIP", "Skip is not available");
      }

      const slot = currentSlot(draft);
      events.push({
        type: "SKIP",
        message: `${playerId} skipped ${slot} action`,
        player: playerId,
        slot,
      });
      advanceAfterAction(draft, events);
      return { ok: true, state: draft, events };
    }

    default:
      return fail(state, "UNKNOWN", "Unknown command");
  }
}
