import {
  applyCommand,
  createGame,
  type PlayerId,
} from "@gruntz/game-engine";
import { chooseCommand } from "./choose.js";
import { resolveOpening, type OpeningId } from "./openings.js";
import type { TuningParams } from "./params.js";

export interface SelfPlaySearch {
  depth: number;
  beam: number;
  nodeBudget: number;
}

/** Fast settings for broad tuning sweeps. */
export const FAST_SELF_PLAY: SelfPlaySearch = {
  depth: 2,
  beam: 6,
  nodeBudget: 600,
};

/** Stronger settings for validating a tuned profile. */
export const VALIDATION_SELF_PLAY: SelfPlaySearch = {
  depth: 3,
  beam: 8,
  nodeBudget: 1_500,
};

export interface SelfPlaySide {
  params: TuningParams;
  opening: OpeningId;
  /** Use the self-play-derived Defender counter-plan. */
  counter?: boolean;
}

export interface SelfPlayGameOptions {
  p1: SelfPlaySide;
  p2: SelfPlaySide;
  search?: Partial<SelfPlaySearch>;
  maxActions?: number;
  /** Optional deterministic seed for near-equal root-move sampling. */
  seed?: number;
}

function seedForAction(
  baseSeed: number | undefined,
  player: PlayerId,
  actions: number,
): number | undefined {
  if (baseSeed === undefined) return undefined;
  const offset = actions * 2 + (player === "P1" ? 0 : 1);
  return (baseSeed + offset * 2654435761) >>> 0;
}

export type SelfPlayOutcome = PlayerId | "draw" | "stalemate";

export interface SelfPlayResult {
  winner: SelfPlayOutcome;
  actions: number;
  stars: Record<PlayerId, number>;
  phase: string;
}

export class SelfPlayError extends Error {
  readonly actions: number;

  constructor(message: string, actions: number) {
    super(message);
    this.name = "SelfPlayError";
    this.actions = actions;
  }
}

function mergeSearch(search?: Partial<SelfPlaySearch>): SelfPlaySearch {
  return { ...FAST_SELF_PLAY, ...search };
}

/**
 * Play one complete self-play game. The AI only emits legal engine commands;
 * an illegal or missing command is treated as a harness bug and throws.
 */
export function playSelfPlayGame(
  options: SelfPlayGameOptions,
): SelfPlayResult {
  const search = mergeSearch(options.search);
  const maxActions = options.maxActions ?? 240;
  let state = createGame();
  let actions = 0;
  const plans: Record<PlayerId, OpeningId | null> = { P1: null, P2: null };

  while (state.phase !== "game-over" && actions < maxActions) {
    const player = state.activePlayer;
    const side = player === "P1" ? options.p1 : options.p2;

    // Resolve the counter once, then persist it so losing the first setup unit
    // cannot change the plan later.
    let plan = plans[player];
    if (!plan) {
      plan = resolveOpening(state, side.opening, {
        counter: side.counter,
      }).id;
      plans[player] = plan;
    }

    const command = chooseCommand(state, {
      opening: plan,
      params: side.params,
      depth: search.depth,
      beam: search.beam,
      nodeBudget: search.nodeBudget,
      seed: seedForAction(options.seed, player, actions),
    });
    if (!command) {
      throw new SelfPlayError(
        `No legal command for ${player} at action ${actions}`,
        actions,
      );
    }

    const result = applyCommand(state, player, command);
    if (!result.ok) {
      throw new SelfPlayError(
        `Illegal self-play command for ${player}: ${result.error?.message ?? "unknown"}`,
        actions,
      );
    }

    state = result.state;
    actions += 1;
  }

  const winner: SelfPlayOutcome =
    state.phase === "game-over"
      ? (state.winner ?? "draw")
      : "stalemate";

  return {
    winner,
    actions,
    stars: { ...state.stars },
    phase: state.phase,
  };
}

export type OpeningMatchup = readonly [OpeningId, OpeningId];

/**
 * A broad set of asymmetric opening matchups. Each matchup is played twice
 * with the two profiles on opposite sides.
 */
export const DUEL_MATCHUPS: readonly OpeningMatchup[] = [
  ["blitz", "control"],
  ["control", "blitz"],
  ["armor", "air"],
  ["air", "armor"],
  ["blitz", "armor"],
  ["armor", "blitz"],
  ["control", "air"],
  ["air", "control"],
  ["blitz", "air"],
  ["air", "blitz"],
  ["armor", "control"],
  ["control", "armor"],
];

/** Smaller set for fast weight-search generations. */
export const TUNING_MATCHUPS: readonly OpeningMatchup[] = [
  ["blitz", "control"],
  ["control", "armor"],
  ["armor", "air"],
  ["air", "blitz"],
  ["blitz", "armor"],
  ["control", "air"],
];

/** Four pairs covering every opening, for seeded quick sweeps. */
export const QUICK_MATCHUPS: readonly OpeningMatchup[] = [
  ["blitz", "control"],
  ["control", "armor"],
  ["armor", "air"],
  ["air", "blitz"],
];

export interface DuelOptions {
  matchups?: readonly OpeningMatchup[];
  search?: Partial<SelfPlaySearch>;
  maxActions?: number;
  /** Play each side/opening assignment once per seed. */
  seeds?: readonly number[];
}

export interface DuelResult {
  games: number;
  aWins: number;
  bWins: number;
  draws: number;
  stalemates: number;
  /** 1 for an A win, 0.5 for a draw/stalemate, 0 for a B win. */
  scoreA: number;
  results: SelfPlayResult[];
}

/**
 * Compare two profiles across asymmetric opening matchups. Each matchup is
 * played in all four combinations of side and opening assignment:
 *
 *   A(P1, opA) vs B(P2, opB)
 *   B(P1, opA) vs A(P2, opB)
 *   A(P1, opB) vs B(P2, opA)
 *   B(P1, opB) vs A(P2, opA)
 *
 * This makes identical profiles score exactly 50%: every board/opening
 * assignment is played once with A on each side. Without the opening swap,
 * P1/opening strength leaks into the tuning score as fake improvement.
 */
export function runDuel(
  a: TuningParams,
  b: TuningParams,
  options: DuelOptions = {},
): DuelResult {
  const matchups = options.matchups ?? DUEL_MATCHUPS;
  const results: SelfPlayResult[] = [];
  let aWins = 0;
  let bWins = 0;
  let draws = 0;
  let stalemates = 0;

  const tally = (result: SelfPlayResult, aIsP1: boolean) => {
    results.push(result);
    if (result.winner === "stalemate") {
      stalemates += 1;
      return;
    }
    if (result.winner === "draw") {
      draws += 1;
      return;
    }
    const aWon = (result.winner === "P1") === aIsP1;
    if (aWon) aWins += 1;
    else bWins += 1;
  };

  const seeds = options.seeds ?? [undefined];

  const play = (
    p1: TuningParams,
    openingP1: OpeningId,
    p2: TuningParams,
    openingP2: OpeningId,
    aIsP1: boolean,
    seed: number | undefined,
  ) => {
    tally(
      playSelfPlayGame({
        p1: { params: p1, opening: openingP1 },
        p2: { params: p2, opening: openingP2 },
        search: options.search,
        maxActions: options.maxActions,
        seed,
      }),
      aIsP1,
    );
  };

  for (const [openingA, openingB] of matchups) {
    for (const seed of seeds) {
      play(a, openingA, b, openingB, true, seed);
      play(b, openingA, a, openingB, false, seed);
      play(a, openingB, b, openingA, true, seed);
      play(b, openingB, a, openingA, false, seed);
    }
  }

  const games = results.length;
  const scoreA =
    games === 0 ? 0 : (aWins + 0.5 * (draws + stalemates)) / games;

  return {
    games,
    aWins,
    bWins,
    draws,
    stalemates,
    scoreA,
    results,
  };
}

export interface OpeningStats {
  games: number;
  wins: number;
  losses: number;
  draws: number;
  stalemates: number;
}

export interface OpeningReport {
  asP1: Record<OpeningId, OpeningStats>;
  asP2: Record<OpeningId, OpeningStats>;
}

const EMPTY_STATS = (): OpeningStats => ({
  games: 0,
  wins: 0,
  losses: 0,
  draws: 0,
  stalemates: 0,
});

/**
 * Round-robin report for one profile: how each opening performs as P1 and P2
 * against every other opening. Useful for finding weak plans.
 */
export function runOpeningReport(
  params: TuningParams,
  options: {
    openings?: readonly OpeningId[];
    search?: Partial<SelfPlaySearch>;
    maxActions?: number;
    seeds?: readonly number[];
  } = {},
): OpeningReport {
  const openings =
    options.openings ?? (["blitz", "control", "armor", "air"] as const);
  const asP1 = {} as Record<OpeningId, OpeningStats>;
  const asP2 = {} as Record<OpeningId, OpeningStats>;
  for (const opening of openings) {
    asP1[opening] = EMPTY_STATS();
    asP2[opening] = EMPTY_STATS();
  }
  const seeds = options.seeds ?? [undefined];

  for (const ownOpening of openings) {
    for (const opponentOpening of openings) {
      if (ownOpening === opponentOpening) continue;

      for (const seed of seeds) {
        const first = playSelfPlayGame({
          p1: { params, opening: ownOpening },
          p2: { params, opening: opponentOpening },
          search: options.search,
          maxActions: options.maxActions,
          seed,
        });
        recordOpening(asP1[ownOpening]!, first, "P1");

        const second = playSelfPlayGame({
          p1: { params, opening: opponentOpening },
          p2: { params, opening: ownOpening },
          search: options.search,
          maxActions: options.maxActions,
          seed,
        });
        recordOpening(asP2[ownOpening]!, second, "P2");
      }
    }
  }

  return { asP1, asP2 };
}

function recordOpening(
  stats: OpeningStats,
  result: SelfPlayResult,
  side: PlayerId,
): void {
  stats.games += 1;
  if (result.winner === "stalemate") {
    stats.stalemates += 1;
    return;
  }
  if (result.winner === "draw") {
    stats.draws += 1;
    return;
  }
  if (result.winner === side) stats.wins += 1;
  else stats.losses += 1;
}

export interface MatchupCell {
  games: number;
  wins: number;
  losses: number;
  draws: number;
  stalemates: number;
}

export interface MatchupMatrix {
  /** own opening vs opponent opening, with own side as P1. */
  asP1: Record<OpeningId, Partial<Record<OpeningId, MatchupCell>>>;
  /** own opening vs opponent opening, with own side as P2. */
  asP2: Record<OpeningId, Partial<Record<OpeningId, MatchupCell>>>;
}

function emptyCell(): MatchupCell {
  return { games: 0, wins: 0, losses: 0, draws: 0, stalemates: 0 };
}

function recordCell(
  cell: MatchupCell,
  result: SelfPlayResult,
  side: PlayerId,
): void {
  cell.games += 1;
  if (result.winner === "stalemate") {
    cell.stalemates += 1;
    return;
  }
  if (result.winner === "draw") {
    cell.draws += 1;
    return;
  }
  if (result.winner === side) cell.wins += 1;
  else cell.losses += 1;
}

/**
 * Full opening matchup matrix, including both colors. Use this to derive
 * Defender counter-plans: the Attacker deploys all three setup units first,
 * so the Defender can see the Attacker's plan before choosing its own.
 */
export function runMatchupMatrix(
  params: TuningParams,
  options: {
    openings?: readonly OpeningId[];
    search?: Partial<SelfPlaySearch>;
    maxActions?: number;
    seeds?: readonly number[];
  } = {},
): MatchupMatrix {
  const openings =
    options.openings ?? (["blitz", "control", "armor", "air"] as const);
  const asP1 = {} as Record<OpeningId, Partial<Record<OpeningId, MatchupCell>>>;
  const asP2 = {} as Record<OpeningId, Partial<Record<OpeningId, MatchupCell>>>;
  for (const opening of openings) {
    asP1[opening] = {};
    asP2[opening] = {};
  }
  const seeds = options.seeds ?? [undefined];

  for (const ownOpening of openings) {
    for (const opponentOpening of openings) {
      if (ownOpening === opponentOpening) {
        // Mirror matchup: the same game is recorded from both perspectives.
        const mirrorAsP1 = emptyCell();
        const mirrorAsP2 = emptyCell();
        for (const seed of seeds) {
          const mirror = playSelfPlayGame({
            p1: { params, opening: ownOpening },
            p2: { params, opening: ownOpening },
            search: options.search,
            maxActions: options.maxActions,
            seed,
          });
          recordCell(mirrorAsP1, mirror, "P1");
          recordCell(mirrorAsP2, mirror, "P2");
        }
        asP1[ownOpening]![ownOpening] = mirrorAsP1;
        asP2[ownOpening]![ownOpening] = mirrorAsP2;
        continue;
      }

      const ownAsP1 = emptyCell();
      const ownAsP2 = emptyCell();
      for (const seed of seeds) {
        recordCell(
          ownAsP1,
          playSelfPlayGame({
            p1: { params, opening: ownOpening },
            p2: { params, opening: opponentOpening },
            search: options.search,
            maxActions: options.maxActions,
            seed,
          }),
          "P1",
        );
        recordCell(
          ownAsP2,
          playSelfPlayGame({
            p1: { params, opening: opponentOpening },
            p2: { params, opening: ownOpening },
            search: options.search,
            maxActions: options.maxActions,
            seed,
          }),
          "P2",
        );
      }
      asP1[ownOpening]![opponentOpening] = ownAsP1;
      asP2[ownOpening]![opponentOpening] = ownAsP2;
    }
  }

  return { asP1, asP2 };
}

export interface CounterComparisonRow {
  attacker: OpeningId;
  games: number;
  baselineWins: number;
  counterWins: number;
  /** Defender score in [0,1], counting draws/stalemates as 0.5. */
  baselineScore: number;
  counterScore: number;
}

/**
 * Compare a fixed Defender plan with the auto-counter logic against each
 * Attacker opening. Both sides use the same evaluation params.
 */
export function compareDefenderCounters(
  params: TuningParams,
  options: {
    attackerOpenings?: readonly OpeningId[];
    baselineOpening?: OpeningId;
    search?: Partial<SelfPlaySearch>;
    maxActions?: number;
    seeds?: readonly number[];
  } = {},
): CounterComparisonRow[] {
  const attackers =
    options.attackerOpenings ??
    (["blitz", "control", "armor", "air"] as const);
  const baselineOpening = options.baselineOpening ?? "control";
  const seeds = options.seeds ?? [undefined];
  const rows: CounterComparisonRow[] = [];

  for (const attacker of attackers) {
    let baselineWins = 0;
    let counterWins = 0;
    let baselinePoints = 0;
    let counterPoints = 0;
    let gamesPerMode = 0;

    for (const seed of seeds) {
      const baseline = playSelfPlayGame({
        p1: { params, opening: attacker },
        p2: { params, opening: baselineOpening, counter: false },
        search: options.search,
        maxActions: options.maxActions,
        seed,
      });
      const counter = playSelfPlayGame({
        p1: { params, opening: attacker },
        p2: { params, opening: baselineOpening, counter: true },
        search: options.search,
        maxActions: options.maxActions,
        seed,
      });

      gamesPerMode += 1;
      baselinePoints += defenderPoints(baseline);
      counterPoints += defenderPoints(counter);
      if (baseline.winner === "P2") baselineWins += 1;
      if (counter.winner === "P2") counterWins += 1;
    }

    rows.push({
      attacker,
      games: gamesPerMode * 2,
      baselineWins,
      counterWins,
      baselineScore:
        gamesPerMode === 0 ? 0 : baselinePoints / gamesPerMode,
      counterScore:
        gamesPerMode === 0 ? 0 : counterPoints / gamesPerMode,
    });
  }

  return rows;
}

function defenderPoints(result: SelfPlayResult): number {
  if (result.winner === "P2") return 1;
  if (result.winner === "P1") return 0;
  return 0.5;
}

export interface CounterPlan {
  opening: OpeningId;
  score: number;
  cell: MatchupCell;
}

/**
 * Best Defender response to each Attacker opening, by win rate. Ties are
 * broken by the opening order, then by the lower opening id for determinism.
 */
export function deriveDefenderCounters(
  matrix: MatchupMatrix,
): Record<OpeningId, CounterPlan> {
  const openings: OpeningId[] = ["blitz", "control", "armor", "air"];
  const counters = {} as Record<OpeningId, CounterPlan>;

  for (const attacker of openings) {
    let best: CounterPlan | null = null;
    for (const own of openings) {
      const cell = matrix.asP2[own]?.[attacker];
      if (!cell || cell.games === 0) continue;
      const score = (cell.wins + 0.5 * (cell.draws + cell.stalemates)) /
        cell.games;
      if (
        !best ||
        score > best.score ||
        // Prefer Control on ties: it is the most consistent plan across seeds.
        (score === best.score && own === "control")
      ) {
        best = { opening: own, score, cell };
      }
    }
    if (best) counters[attacker] = best;
  }

  return counters;
}
