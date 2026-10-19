import type { PlayerId } from "@gruntz/game-data";
import {
  applyCommand,
  legalCommands,
  legalMoveDestinations,
  type GameCommand,
  type GameState,
} from "@gruntz/game-engine";
import { evaluate } from "./evaluate.js";

const SEARCH_DEPTH = 4;
const BEAM_WIDTH = 8;
const NODE_BUDGET = 3000;
const ATTACK_ORDER_BONUS = 500;

export interface ChooseOptions {
  /** Override search depth (decisions ahead). */
  depth?: number;
  /** Override beam width. */
  beam?: number;
  /** Override node budget. */
  nodeBudget?: number;
}

function commandKey(cmd: GameCommand): string {
  switch (cmd.type) {
    case "DEPLOY":
      return `DEPLOY:${cmd.unitType}:${cmd.destinationId}:${cmd.attachment ?? ""}`;
    case "CHOOSE_PATTERN":
      return `PATTERN:${cmd.pattern}`;
    case "MOVE":
      return `MOVE:${cmd.unitId}:${cmd.destinationId}`;
    case "SKIP":
      return "SKIP";
    case "PROPOSE_DRAW":
      return "PROPOSE_DRAW";
    case "ACCEPT_DRAW":
      return "ACCEPT_DRAW";
    case "REMATCH":
      return "REMATCH";
  }
}

function isAttackCommand(state: GameState, cmd: GameCommand): boolean {
  if (cmd.type !== "MOVE") return false;
  return legalMoveDestinations(state, cmd.unitId).some(
    (d) => d.spaceId === cmd.destinationId && d.isAttack,
  );
}

interface ScoredCommand {
  cmd: GameCommand;
  next: GameState;
  orderScore: number;
}

function orderedCandidates(
  state: GameState,
  player: PlayerId,
  rootPlayer: PlayerId,
  beam: number,
): ScoredCommand[] {
  const commands = legalCommands(state);
  const scored: ScoredCommand[] = [];

  for (const cmd of commands) {
    const result = applyCommand(state, player, cmd);
    if (!result.ok) continue;
    const attack = isAttackCommand(state, cmd);
    const leaf = evaluate(result.state, rootPlayer);
    // Prefer moves that look good for root; attacks stay near the front.
    const orderScore = leaf + (attack ? ATTACK_ORDER_BONUS : 0);
    scored.push({ cmd, next: result.state, orderScore });
  }

  scored.sort((a, b) => {
    if (b.orderScore !== a.orderScore) return b.orderScore - a.orderScore;
    return commandKey(a.cmd).localeCompare(commandKey(b.cmd));
  });

  // Keep attacks even if beam would drop them.
  const attacks = scored.filter((s) => isAttackCommand(state, s.cmd));
  const chosen: ScoredCommand[] = [];
  const seen = new Set<string>();
  for (const item of [...attacks, ...scored]) {
    const key = commandKey(item.cmd);
    if (seen.has(key)) continue;
    seen.add(key);
    chosen.push(item);
    if (chosen.length >= beam) break;
  }
  return chosen;
}

interface SearchContext {
  rootPlayer: PlayerId;
  nodes: number;
  budget: number;
  beam: number;
}

function search(
  state: GameState,
  depth: number,
  alpha: number,
  beta: number,
  ctx: SearchContext,
): number {
  ctx.nodes += 1;
  if (ctx.nodes > ctx.budget) {
    return evaluate(state, ctx.rootPlayer);
  }

  if (state.phase === "game-over" || depth <= 0) {
    return evaluate(state, ctx.rootPlayer);
  }

  const player = state.activePlayer;
  const maximizing = player === ctx.rootPlayer;
  const candidates = orderedCandidates(state, player, ctx.rootPlayer, ctx.beam);

  if (candidates.length === 0) {
    return evaluate(state, ctx.rootPlayer);
  }

  if (maximizing) {
    let best = -Infinity;
    for (const { next } of candidates) {
      const value = search(next, depth - 1, alpha, beta, ctx);
      if (value > best) best = value;
      if (value > alpha) alpha = value;
      if (alpha >= beta) break;
      if (ctx.nodes > ctx.budget) break;
    }
    return best;
  }

  let best = Infinity;
  for (const { next } of candidates) {
    const value = search(next, depth - 1, alpha, beta, ctx);
    if (value < best) best = value;
    if (value < beta) beta = value;
    if (alpha >= beta) break;
    if (ctx.nodes > ctx.budget) break;
  }
  return best;
}

/**
 * Choose one legal gameplay command for the active player.
 * Never proposes or accepts draws. Deterministic for a given state.
 */
export function chooseCommand(
  state: GameState,
  options: ChooseOptions = {},
): GameCommand | null {
  const player = state.activePlayer;
  const commands = legalCommands(state);
  if (commands.length === 0) return null;

  // Immediate win.
  for (const cmd of [...commands].sort((a, b) =>
    commandKey(a).localeCompare(commandKey(b)),
  )) {
    const result = applyCommand(state, player, cmd);
    if (result.ok && result.state.winner === player) {
      return cmd;
    }
  }

  const depth = options.depth ?? SEARCH_DEPTH;
  const beam = options.beam ?? BEAM_WIDTH;
  const budget = options.nodeBudget ?? NODE_BUDGET;

  const ctx: SearchContext = {
    rootPlayer: player,
    nodes: 0,
    budget,
    beam,
  };

  const candidates = orderedCandidates(state, player, player, beam);
  if (candidates.length === 0) return null;

  let bestCmd = candidates[0]!.cmd;
  let bestScore = -Infinity;

  for (const { cmd, next } of candidates) {
    const score = search(next, depth - 1, -Infinity, Infinity, ctx);
    const keyCmp = commandKey(cmd).localeCompare(commandKey(bestCmd));
    if (score > bestScore || (score === bestScore && keyCmp < 0)) {
      bestScore = score;
      bestCmd = cmd;
    }
    if (ctx.nodes > ctx.budget) break;
  }

  return bestCmd;
}

/** Exposed for tests. */
export const __test = {
  commandKey,
  SEARCH_DEPTH,
  BEAM_WIDTH,
  NODE_BUDGET,
};
