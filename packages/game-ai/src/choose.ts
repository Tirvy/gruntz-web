import {
  ATTACK_TABLE,
  BOARD_BY_ID,
  CONTROL_POINT_HOLDERS,
  CONTROL_POINT_IDS,
  HQ_BY_OWNER,
  otherEndpoint,
  pathsFrom,
  spaceId as makeId,
  type PlayerId,
} from "@gruntz/game-data";
import {
  applyCommand,
  legalCommands,
  legalMoveDestinations,
  opponent,
  type GameCommand,
  type GameState,
  type Unit,
} from "@gruntz/game-engine";
import { evaluate } from "./evaluate.js";
import {
  resolveOpening,
  type Opening,
  type OpeningDeploy,
  type OpeningId,
} from "./openings.js";
import {
  DEFAULT_TUNING_PARAMS,
  withTuningParams,
  type TuningParams,
} from "./params.js";
import { mulberry32 } from "./prng.js";

const SEARCH_DEPTH = 8;
const BEAM_WIDTH = 14;
/**
 * A full search is deliberately capped so the computer stays responsive on the
 * browser main thread. Improved move ordering and quiescence do more of the
 * work than raw node count.
 */
const NODE_BUDGET = 8_000;
const QUIESCENCE_DEPTH = 2;
/** Near-equal root moves may be sampled when a seed is supplied. */
const ROOT_TIE_EPSILON = 25;

export interface ChooseOptions {
  /** Override max search depth (decisions ahead). */
  depth?: number;
  /** Override beam width. */
  beam?: number;
  /** Override node budget. */
  nodeBudget?: number;
  /**
   * Opening plan. When omitted the AI infers one from the first deployed unit
   * (Attacker defaults to Captain Blitz, Defender to Control Sweep).
   */
  opening?: OpeningId | null;
  /**
   * When true, the Defender reads the Attacker's setup and picks its
   * self-play-derived counter-plan before deploying. Callers should persist
   * the resolved plan; re-inferring from surviving units can change it later.
   */
  counter?: boolean;
  /** Self-play tuning overrides for numeric evaluation weights. */
  params?: Partial<TuningParams>;
  /**
   * Optional deterministic seed. When set, the chooser samples among root
   * moves within a small epsilon of the best score. Without a seed it is fully
   * deterministic and always picks the best move.
   */
  seed?: number;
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

function parseXy(spaceId: string): { x: number; y: number } | null {
  const [xs, ys] = spaceId.split(",");
  const x = Number(xs);
  const y = Number(ys);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return { x, y };
}

function manhattan(a: string, b: string): number {
  const pa = parseXy(a);
  const pb = parseXy(b);
  if (!pa || !pb) return 99;
  return Math.abs(pa.x - pb.x) + Math.abs(pa.y - pb.y);
}

function captainOf(
  state: GameState,
  player: PlayerId,
): Unit | undefined {
  return state.units.find(
    (unit) => unit.owner === player && unit.type === "captain",
  );
}

/** Units that disappeared from the board because this command destroyed them. */
function capturedUnits(
  before: GameState,
  after: GameState,
  player: PlayerId,
): Unit[] {
  const remaining = new Set(after.units.map((unit) => unit.id));
  return before.units.filter(
    (unit) => unit.owner !== player && !remaining.has(unit.id),
  );
}

function columnOf(spaceId: string): number | null {
  return parseXy(spaceId)?.x ?? null;
}

function isBacklineFor(player: PlayerId, spaceId: string): boolean {
  const space = BOARD_BY_ID.get(spaceId);
  return !!space && space.deployableBy.includes(player);
}

function hasFriendlyTransportAdjacent(
  state: GameState,
  player: PlayerId,
  spaceId: string,
): boolean {
  const position = parseXy(spaceId);
  if (!position) return false;
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      if (dx === 0 && dy === 0) continue;
      const unit = state.units.find(
        (candidate) =>
          candidate.spaceId === makeId(position.x + dx, position.y + dy) &&
          candidate.owner === player &&
          candidate.attachment === "transport",
      );
      if (unit) return true;
    }
  }
  return false;
}

/**
 * Ground unit IDs an aircraft could destroy by flying over them this turn.
 * `legalMoveDestinations` already excludes Anti-Air blocked paths, so the
 * canonical path geometry is the only extra input.
 */
function aircraftFlyoverTargets(
  state: GameState,
  aircraft: Unit,
): Set<string> {
  const targets = new Set<string>();
  const attackable = ATTACK_TABLE[aircraft.type];
  const from = parseXy(aircraft.spaceId);
  if (!from) return targets;

  for (const destination of legalMoveDestinations(state, aircraft.id)) {
    const to = parseXy(destination.spaceId);
    if (!to) continue;
    const path = pathsFrom(from.x, from.y).find((candidate) => {
      const end = otherEndpoint(candidate, from.x, from.y);
      return end.x === to.x && end.y === to.y;
    });
    if (!path) continue;

    for (const tile of path.intersectedGroundTiles) {
      const id = makeId(tile.x, tile.y);
      const ground = state.units.find((unit) => unit.spaceId === id);
      if (!ground || ground.owner === aircraft.owner) continue;
      if (!attackable.includes(ground.type)) continue;
      targets.add(ground.id);
    }
  }
  return targets;
}

/**
 * Whether the opponent can destroy our Captain with a single Move right now,
 * including aircraft flyover attacks. Used as a root-level blunder filter.
 */
function captainIsAttackable(
  state: GameState,
  player: PlayerId,
): boolean {
  const captain = captainOf(state, player);
  if (!captain) return false;
  const foe = opponent(player);

  for (const unit of state.units) {
    if (unit.owner !== foe) continue;

    if (unit.type === "fighter" || unit.type === "bomber") {
      if (aircraftFlyoverTargets(state, unit).has(captain.id)) return true;
      continue;
    }

    const attacked = legalMoveDestinations(state, unit.id).some(
      (destination) =>
        destination.isAttack && destination.spaceId === captain.spaceId,
    );
    if (attacked) return true;
  }
  return false;
}

function movesOntoCp(cmd: GameCommand): boolean {
  return (
    cmd.type === "MOVE" &&
    (CONTROL_POINT_IDS as readonly string[]).includes(cmd.destinationId)
  );
}

interface DeployMatch {
  index: number;
  exact: boolean;
}

function findBuildMatch(
  build: readonly OpeningDeploy[],
  cmd: Extract<GameCommand, { type: "DEPLOY" }>,
  ownCount: number,
): DeployMatch | null {
  for (let index = ownCount; index < build.length; index++) {
    const entry = build[index]!;
    if (entry.unitType !== cmd.unitType) continue;
    if ((entry.attachment ?? null) === (cmd.attachment ?? null)) {
      return { index, exact: true };
    }
  }
  for (let index = ownCount; index < build.length; index++) {
    if (build[index]!.unitType === cmd.unitType) {
      return { index, exact: false };
    }
  }
  for (let index = 0; index < ownCount; index++) {
    const entry = build[index]!;
    if (entry.unitType !== cmd.unitType) continue;
    if ((entry.attachment ?? null) === (cmd.attachment ?? null)) {
      return { index, exact: true };
    }
  }
  return null;
}

/**
 * Setup-only deployment policy: make the chosen opening's build order happen
 * exactly. Normal-turn Deploy actions are left to the tactical evaluation.
 */
function openingDeployBonus(
  state: GameState,
  player: PlayerId,
  cmd: GameCommand,
  opening: Opening,
): number {
  if (cmd.type !== "DEPLOY") return 0;
  if (state.phase !== "setup-p1" && state.phase !== "setup-p2") return 0;

  const ownCount = state.units.filter(
    (unit) => unit.owner === player,
  ).length;
  const match = findBuildMatch(opening.build, cmd, ownCount);

  let bonus: number;
  if (!match) {
    bonus = -300;
  } else if (match.index < ownCount) {
    bonus = -500;
  } else {
    const delta = match.index - ownCount;
    if (match.exact) {
      bonus = delta === 0 ? 5000 : 4000 - delta * 300;
    } else {
      bonus = delta === 0 ? 3500 : 2500 - delta * 200;
    }
    const entry = opening.build[match.index]!;
    if (entry.column !== undefined) {
      const column = columnOf(cmd.destinationId);
      if (column !== null) {
        bonus -= Math.abs(column - entry.column) * 25;
      }
    }
    if (entry.viaTransport && match.index >= ownCount) {
      if (hasFriendlyTransportAdjacent(state, player, cmd.destinationId)) {
        bonus += isBacklineFor(player, cmd.destinationId) ? -100 : 800;
      }
    }
  }

  return bonus;
}

function nearestControlPointDistance(spaceId: string): number {
  let best = 20;
  for (const cpId of CONTROL_POINT_IDS) {
    best = Math.min(best, manhattan(spaceId, cpId));
  }
  return best;
}

function openingMoveBonus(
  state: GameState,
  player: PlayerId,
  cmd: GameCommand,
  opening: Opening,
): number {
  const scoreless =
    (state.stars.P1 ?? 0) + (state.stars.P2 ?? 0) === 0;
  if (!scoreless) return 0;

  if (cmd.type === "CHOOSE_PATTERN") {
    return cmd.pattern === opening.pattern ? 90 : 0;
  }
  if (cmd.type !== "MOVE") return 0;

  const mover = state.units.find((unit) => unit.id === cmd.unitId);
  if (!mover) return 0;

  const enemyHq = HQ_BY_OWNER[opponent(player)]!;
  const before = manhattan(mover.spaceId, enemyHq);
  const after = manhattan(cmd.destinationId, enemyHq);

  switch (opening.focus) {
    case "hq":
      if (mover.type === "captain" && after < before) {
        return 70 + (before - after) * 10;
      }
      return 0;
    case "control":
      if (!(CONTROL_POINT_HOLDERS as readonly string[]).includes(mover.type)) {
        return 0;
      }
      if (movesOntoCp(cmd)) return 120;
      {
        const beforeCp = nearestControlPointDistance(mover.spaceId);
        const afterCp = nearestControlPointDistance(cmd.destinationId);
        if (afterCp < beforeCp) return 40 + (beforeCp - afterCp) * 8;
      }
      return 0;
    case "armor":
      if (mover.type === "tank" || mover.type === "truck") {
        return after < before ? 35 : 0;
      }
      return 0;
    case "air":
      if (mover.type === "fighter" || mover.type === "bomber") {
        return after < before ? 45 : 0;
      }
      return 0;
    default:
      return 0;
  }
}

/** Taking a free Control Point is almost always correct; nudge ties. */
function freeControlPointMoveBonus(
  state: GameState,
  cmd: GameCommand,
  params: TuningParams,
): number {
  if (cmd.type !== "MOVE") return 0;
  if (!(CONTROL_POINT_IDS as readonly string[]).includes(cmd.destinationId)) {
    return 0;
  }
  const mover = state.units.find((unit) => unit.id === cmd.unitId);
  if (
    !mover ||
    !(CONTROL_POINT_HOLDERS as readonly string[]).includes(mover.type)
  ) {
    return 0;
  }
  if (state.units.some((unit) => unit.spaceId === cmd.destinationId)) {
    return 0;
  }
  return params.freeCpBonus;
}

/**
 * Policy bonus applied to the final root score. It makes the setup build
 * order, first-turn pattern, and free Control Point grabs happen, but never
 * touches the deeper search values.
 */
function rootPolicyBonus(
  state: GameState,
  player: PlayerId,
  cmd: GameCommand,
  opening: Opening,
  params: TuningParams,
): number {
  let bonus = 0;
  if (state.phase === "setup-p1" || state.phase === "setup-p2") {
    bonus += openingDeployBonus(state, player, cmd, opening);
  } else if (state.phase === "choose-pattern") {
    bonus += openingMoveBonus(state, player, cmd, opening);
  }
  bonus += freeControlPointMoveBonus(state, cmd, params);
  return bonus;
}

function orderBonus(
  state: GameState,
  player: PlayerId,
  cmd: GameCommand,
  captured: readonly Unit[],
  opening: Opening | undefined,
  params: TuningParams,
): number {
  let bonus = 0;

  for (const target of captured) {
    bonus += params.attackOrderBonus;
    if (target.type === "captain") bonus += params.captainKillBonus;
    else if (target.type === "tank" || target.type === "truck") {
      bonus += params.vehicleKillBonus;
    }
  }

  if (movesOntoCp(cmd)) {
    const mover =
      cmd.type === "MOVE"
        ? state.units.find((unit) => unit.id === cmd.unitId)
        : undefined;
    if (
      mover &&
      (CONTROL_POINT_HOLDERS as readonly string[]).includes(mover.type)
    ) {
      bonus += params.cpMoveBonus;
    }
  }

  if (opening) {
    bonus += openingDeployBonus(state, player, cmd, opening);
    bonus += openingMoveBonus(state, player, cmd, opening);
  }
  bonus += freeControlPointMoveBonus(state, cmd, params);
  return bonus;
}

interface ScoredCommand {
  cmd: GameCommand;
  next: GameState;
  /** Ordering score from the player-to-move's point of view. */
  moverScore: number;
  isCapture: boolean;
}

type CandidateMode = "all" | "captures";

function orderedCandidates(
  state: GameState,
  player: PlayerId,
  rootPlayer: PlayerId,
  beam: number,
  rootOpening: Opening,
  params: TuningParams,
  mode: CandidateMode = "all",
): ScoredCommand[] {
  const commands = legalCommands(state);
  const maximizing = player === rootPlayer;
  // Only the root player's plan is known. Do not assume the opponent will
  // follow a plan; order their moves with tactical terms only.
  const planForMover = maximizing ? rootOpening : undefined;
  const scored: ScoredCommand[] = [];

  for (const cmd of commands) {
    const result = applyCommand(state, player, cmd);
    if (!result.ok) continue;

    const captured = capturedUnits(state, result.state, player);
    if (mode === "captures" && captured.length === 0) continue;

    const bonus = orderBonus(
      state,
      player,
      cmd,
      captured,
      planForMover,
      params,
    );
    const leaf = evaluate(result.state, rootPlayer, rootOpening, params);
    // The player to move always wants the highest score from its own view.
    const moverScore = (maximizing ? leaf : -leaf) + bonus;

    scored.push({
      cmd,
      next: result.state,
      moverScore,
      isCapture: captured.length > 0,
    });
  }

  scored.sort((a, b) => {
    if (b.moverScore !== a.moverScore) return b.moverScore - a.moverScore;
    return commandKey(a.cmd).localeCompare(commandKey(b.cmd));
  });

  const chosen: ScoredCommand[] = [];
  const seen = new Set<string>();
  const perGroup = new Map<string, number>();
  const maxPerGroup = Math.max(1, Math.ceil(beam / 4));

  const take = (item: ScoredCommand, enforceGroupCap: boolean) => {
    const key = commandKey(item.cmd);
    if (seen.has(key)) return;
    if (enforceGroupCap && item.cmd.type === "DEPLOY") {
      const group = `${item.cmd.unitType}:${item.cmd.attachment ?? ""}`;
      const count = perGroup.get(group) ?? 0;
      if (count >= maxPerGroup) return;
      perGroup.set(group, count + 1);
    }
    seen.add(key);
    chosen.push(item);
  };

  // Captures first: they decide games and improve alpha-beta ordering.
  for (const item of scored) {
    if (chosen.length >= beam) break;
    if (item.isCapture) take(item, false);
  }
  for (const item of scored) {
    if (chosen.length >= beam) break;
    take(item, true);
  }
  for (const item of scored) {
    if (chosen.length >= beam) break;
    take(item, false);
  }

  return chosen;
}

interface SearchContext {
  rootPlayer: PlayerId;
  rootOpening: Opening;
  params: TuningParams;
  nodes: number;
  budget: number;
  beam: number;
  exhausted: boolean;
}

function leafValue(state: GameState, ctx: SearchContext): number {
  return evaluate(state, ctx.rootPlayer, ctx.rootOpening, ctx.params);
}

function quiescence(
  state: GameState,
  alpha: number,
  beta: number,
  ctx: SearchContext,
  remaining: number,
): number {
  ctx.nodes += 1;
  if (ctx.nodes > ctx.budget) {
    ctx.exhausted = true;
    return leafValue(state, ctx);
  }
  if (state.phase === "game-over") return leafValue(state, ctx);

  const standPat = leafValue(state, ctx);
  if (remaining <= 0) return standPat;

  const player = state.activePlayer;
  const maximizing = player === ctx.rootPlayer;

  if (maximizing) {
    if (standPat >= beta) return beta;
    if (standPat > alpha) alpha = standPat;
  } else {
    if (standPat <= alpha) return alpha;
    if (standPat < beta) beta = standPat;
  }

  const captures = orderedCandidates(
    state,
    player,
    ctx.rootPlayer,
    ctx.beam,
    ctx.rootOpening,
    ctx.params,
    "captures",
  );
  if (captures.length === 0) return standPat;

  if (maximizing) {
    let best = standPat;
    for (const { next } of captures) {
      const value = quiescence(next, alpha, beta, ctx, remaining - 1);
      if (value > best) best = value;
      if (value > alpha) alpha = value;
      if (alpha >= beta) break;
      if (ctx.exhausted) break;
    }
    return best;
  }

  let best = standPat;
  for (const { next } of captures) {
    const value = quiescence(next, alpha, beta, ctx, remaining - 1);
    if (value < best) best = value;
    if (value < beta) beta = value;
    if (alpha >= beta) break;
    if (ctx.exhausted) break;
  }
  return best;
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
    ctx.exhausted = true;
    return leafValue(state, ctx);
  }
  if (state.phase === "game-over") return leafValue(state, ctx);

  if (depth <= 0) {
    return quiescence(state, alpha, beta, ctx, QUIESCENCE_DEPTH);
  }

  const player = state.activePlayer;
  const maximizing = player === ctx.rootPlayer;
  const candidates = orderedCandidates(
    state,
    player,
    ctx.rootPlayer,
    ctx.beam,
    ctx.rootOpening,
    ctx.params,
  );

  if (candidates.length === 0) return leafValue(state, ctx);

  if (maximizing) {
    let best = -Infinity;
    for (const { next } of candidates) {
      const value = search(next, depth - 1, alpha, beta, ctx);
      if (value > best) best = value;
      if (value > alpha) alpha = value;
      if (alpha >= beta) break;
      if (ctx.exhausted) break;
    }
    return Number.isFinite(best) ? best : leafValue(state, ctx);
  }

  let best = Infinity;
  for (const { next } of candidates) {
    const value = search(next, depth - 1, alpha, beta, ctx);
    if (value < best) best = value;
    if (value < beta) beta = value;
    if (alpha >= beta) break;
    if (ctx.exhausted) break;
  }
  return Number.isFinite(best) ? best : leafValue(state, ctx);
}

/** True if the opponent (active in `state`) has an immediate winning command. */
function opponentHasImmediateWin(state: GameState, foe: PlayerId): boolean {
  if (state.phase === "game-over") return state.winner === foe;
  if (state.activePlayer !== foe) return false;
  for (const cmd of legalCommands(state)) {
    const result = applyCommand(state, foe, cmd);
    if (result.ok && result.state.winner === foe) return true;
  }
  return false;
}

/**
 * After we play `next`, if it becomes the opponent's turn, detect whether the
 * opponent already has a winning reply.
 */
function leavesOpponentMateInOne(
  next: GameState,
  us: PlayerId,
): boolean {
  const foe = opponent(us);
  if (next.winner === foe) return true;
  if (next.phase === "game-over") return false;
  if (next.activePlayer === foe) {
    return opponentHasImmediateWin(next, foe);
  }
  return false;
}

/**
 * Enemy Captain can enter our HQ on its next Move. The HQ may be empty or
 * occupied by a friendly Grunt that the Captain can drag out of the way.
 */
function staticHqCaptureThreat(state: GameState, us: PlayerId): boolean {
  const foe = opponent(us);
  const hq = HQ_BY_OWNER[us]!;
  const theirCaptain = captainOf(state, foe);
  if (!theirCaptain) return false;
  return legalMoveDestinations(state, theirCaptain.id).some(
    (destination) => destination.spaceId === hq,
  );
}

function resolvesHqThreat(
  state: GameState,
  player: PlayerId,
  item: ScoredCommand,
): boolean {
  if (!staticHqCaptureThreat(state, player)) return true;
  return !staticHqCaptureThreat(item.next, player);
}

function pickAvoidingMate(
  state: GameState,
  player: PlayerId,
  candidates: ScoredCommand[],
): GameCommand | null {
  const hqThreatened = staticHqCaptureThreat(state, player);
  let pool = candidates.filter(
    (item) => !leavesOpponentMateInOne(item.next, player),
  );
  if (hqThreatened) {
    const blockers = pool.filter((item) =>
      resolvesHqThreat(state, player, item),
    );
    if (blockers.length > 0) pool = blockers;
  }
  if (pool.length === 0) return null;
  pool.sort((a, b) => {
    if (b.moverScore !== a.moverScore) return b.moverScore - a.moverScore;
    return commandKey(a.cmd).localeCompare(commandKey(b.cmd));
  });
  return pool[0]!.cmd;
}

/**
 * Choose one legal gameplay command for the active player.
 * Never proposes or accepts draws. Deterministic for a given state and options.
 */
export function chooseCommand(
  state: GameState,
  options: ChooseOptions = {},
): GameCommand | null {
  const player = state.activePlayer;
  const commands = legalCommands(state);
  if (commands.length === 0) return null;
  if (commands.length === 1) return commands[0]!;

  // Immediate win.
  for (const cmd of [...commands].sort((a, b) =>
    commandKey(a).localeCompare(commandKey(b)),
  )) {
    const result = applyCommand(state, player, cmd);
    if (result.ok && result.state.winner === player) {
      return cmd;
    }
  }

  const maxDepth = options.depth ?? SEARCH_DEPTH;
  const beam = options.beam ?? BEAM_WIDTH;
  const budget = options.nodeBudget ?? NODE_BUDGET;
  const opening = resolveOpening(state, options.opening, {
    counter: options.counter,
  });
  const params = options.params
    ? withTuningParams(options.params)
    : DEFAULT_TUNING_PARAMS;

  const ctx: SearchContext = {
    rootPlayer: player,
    rootOpening: opening,
    params,
    nodes: 0,
    budget,
    beam,
    exhausted: false,
  };

  const rootCandidates = orderedCandidates(
    state,
    player,
    player,
    beam,
    opening,
    params,
  );
  if (rootCandidates.length === 0) return null;

  // Prefer not leaving an immediate opponent win / open HQ to an adjacent
  // Captain. If our Captain is currently hanging, prefer escapes.
  let searchPool = rootCandidates.filter(
    (candidate) => !leavesOpponentMateInOne(candidate.next, player),
  );
  if (staticHqCaptureThreat(state, player)) {
    const blockers = searchPool.filter((candidate) =>
      resolvesHqThreat(state, player, candidate),
    );
    if (blockers.length > 0) searchPool = blockers;
  }
  if (captainIsAttackable(state, player)) {
    const escapes = searchPool.filter(
      (candidate) => !captainIsAttackable(candidate.next, player),
    );
    if (escapes.length > 0) searchPool = escapes;
  }
  if (searchPool.length === 0) searchPool = rootCandidates;

  const safePick = pickAvoidingMate(state, player, rootCandidates);
  let bestCmd = safePick ?? searchPool[0]!.cmd;
  let completedDepth = 0;
  let bestScores: Array<{ cmd: GameCommand; score: number }> = [];

  // Iterative deepening: keep the last fully completed depth's choice.
  for (let depth = 1; depth <= maxDepth; depth++) {
    if (ctx.exhausted) break;

    let iterBest = bestCmd;
    let iterScore = -Infinity;
    let finished = true;
    const iterScores: Array<{ cmd: GameCommand; score: number }> = [];

    for (const { cmd, next } of searchPool) {
      if (ctx.nodes > ctx.budget) {
        ctx.exhausted = true;
        finished = false;
        break;
      }
      // No root alpha window: the opening policy bonus is added after the
      // search, so a fail-low score would otherwise be mistaken for a true
      // score. Deeper nodes still use alpha-beta.
      const score =
        search(next, depth - 1, -Infinity, Infinity, ctx) +
        rootPolicyBonus(state, player, cmd, opening, params);
      iterScores.push({ cmd, score });
      const keyCmp = commandKey(cmd).localeCompare(commandKey(iterBest));
      if (score > iterScore || (score === iterScore && keyCmp < 0)) {
        iterScore = score;
        iterBest = cmd;
      }
      if (ctx.exhausted) {
        finished = false;
        break;
      }
    }

    if (finished && !ctx.exhausted) {
      bestCmd = iterBest;
      completedDepth = depth;
      bestScores = iterScores;
    } else if (completedDepth === 0) {
      bestCmd = iterBest;
      bestScores = iterScores;
    }
  }

  if (options.seed !== undefined && bestScores.length > 1) {
    const finite = bestScores.filter((entry) => Number.isFinite(entry.score));
    if (finite.length > 1) {
      const bestScore = Math.max(...finite.map((entry) => entry.score));
      const pool = finite.filter(
        (entry) => entry.score >= bestScore - ROOT_TIE_EPSILON,
      );
      if (pool.length > 1) {
        const rng = mulberry32(options.seed);
        return pool[Math.floor(rng() * pool.length)]!.cmd;
      }
    }
  }

  return bestCmd;
}

/** Exposed for tests. */
export const __test = {
  commandKey,
  SEARCH_DEPTH,
  BEAM_WIDTH,
  NODE_BUDGET,
  QUIESCENCE_DEPTH,
  leavesOpponentMateInOne,
  captainIsAttackable,
  capturedUnits,
};
