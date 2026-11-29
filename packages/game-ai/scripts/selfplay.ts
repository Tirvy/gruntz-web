import { readFileSync } from "node:fs";
import process from "node:process";
import {
  DEFAULT_TUNING_PARAMS,
  DUEL_MATCHUPS,
  TUNING_MATCHUPS,
  VALIDATION_SELF_PLAY,
  compareDefenderCounters,
  deriveDefenderCounters,
  isOpeningId,
  runDuel,
  runMatchupMatrix,
  runOpeningReport,
  withTuningParams,
  type OpeningId,
  type OpeningMatchup,
  type SelfPlaySearch,
  type TuningParams,
} from "../src/index.js";

interface Args {
  values: Map<string, string>;
}

function parseArgs(argv: string[]): Args {
  const values = new Map<string, string>();
  for (let i = 2; i < argv.length; i++) {
    const item = argv[i];
    if (!item?.startsWith("--")) continue;
    const key = item.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith("--")) {
      values.set(key, next);
      i += 1;
    } else {
      values.set(key, "true");
    }
  }
  return { values };
}

function readParams(path: string): TuningParams {
  const raw = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
  // Accept either a bare params object or { params: {...} }.
  const candidate =
    typeof raw.params === "object" && raw.params !== null
      ? (raw.params as Record<string, unknown>)
      : raw;
  return withTuningParams(candidate as Partial<TuningParams>);
}

function parseSearch(value: string | undefined): Partial<SelfPlaySearch> {
  if (!value) return {};
  const search: Partial<SelfPlaySearch> = {};
  for (const part of value.split(",")) {
    const [key, raw] = part.split("=");
    if (!key || raw === undefined) continue;
    const number = Number(raw);
    if (!Number.isFinite(number)) {
      throw new Error(`Invalid search value: ${part}`);
    }
    if (key === "depth") search.depth = Math.max(1, Math.round(number));
    else if (key === "beam") search.beam = Math.max(1, Math.round(number));
    else if (key === "budget") {
      search.nodeBudget = Math.max(50, Math.round(number));
    }
  }
  return search;
}

function parseSeeds(value: string | undefined): number[] | undefined {
  if (!value) return undefined;
  const seeds = value
    .split(",")
    .map((part) => Number(part.trim()))
    .filter((number) => Number.isFinite(number))
    .map((number) => number >>> 0);
  return seeds.length > 0 ? seeds : undefined;
}

function printDuel(
  challenger: TuningParams,
  baseline: TuningParams,
  search: Partial<SelfPlaySearch>,
  matchups: readonly OpeningMatchup[],
  maxActions: number,
  seeds: number[] | undefined,
  verbose: boolean,
): void {
  const result = runDuel(challenger, baseline, {
    matchups,
    search,
    maxActions,
    seeds,
  });

  if (verbose) {
    result.results.forEach((game, index) => {
      console.log(
        `game ${index + 1}: ${game.winner} in ${game.actions} actions ` +
          `(stars ${game.stars.P1}-${game.stars.P2}, ${game.phase})`,
      );
    });
  }

  console.log("Self-play duel: challenger (A) vs default (B)");
  console.log(`  games:      ${result.games}`);
  console.log(`  A wins:     ${result.aWins}`);
  console.log(`  B wins:     ${result.bWins}`);
  console.log(`  draws:      ${result.draws}`);
  console.log(`  stalemates: ${result.stalemates}`);
  console.log(`  score A:    ${(result.scoreA * 100).toFixed(1)}%`);
}

function printReport(
  params: TuningParams,
  search: Partial<SelfPlaySearch>,
  maxActions: number,
  seeds: number[] | undefined,
): void {
  const report = runOpeningReport(params, { search, maxActions, seeds });
  const rows = Object.keys(report.asP1).map((opening) => {
    const p1 = report.asP1[opening as keyof typeof report.asP1];
    const p2 = report.asP2[opening as keyof typeof report.asP2];
    return {
      opening,
      "P1 W-L-D-S": `${p1.wins}-${p1.losses}-${p1.draws}-${p1.stalemates}`,
      "P2 W-L-D-S": `${p2.wins}-${p2.losses}-${p2.draws}-${p2.stalemates}`,
    };
  });
  console.table(rows);
}

function winRate(cell: { wins: number; games: number; draws: number; stalemates: number }): string {
  if (cell.games === 0) return "-";
  const score = (cell.wins + 0.5 * (cell.draws + cell.stalemates)) / cell.games;
  return `${(score * 100).toFixed(0)}%`;
}

function percent(score: number): string {
  return `${(score * 100).toFixed(0)}%`;
}

function printCounterComparison(
  params: TuningParams,
  search: Partial<SelfPlaySearch>,
  maxActions: number,
  seeds: number[] | undefined,
  baselineOpening: OpeningId,
): void {
  const rows = compareDefenderCounters(params, {
    search,
    maxActions,
    seeds,
    baselineOpening,
  });
  console.table(
    rows.map((row) => ({
      "attacker opening": row.attacker,
      "fixed defense": percent(row.baselineScore),
      "auto counter": percent(row.counterScore),
      delta: `${((row.counterScore - row.baselineScore) * 100).toFixed(0)}pp`,
      games: row.games,
    })),
  );
}

function printMatrix(
  params: TuningParams,
  search: Partial<SelfPlaySearch>,
  maxActions: number,
  seeds: number[] | undefined,
): void {
  const matrix = runMatchupMatrix(params, { search, maxActions, seeds });
  const openings: OpeningId[] = ["blitz", "control", "armor", "air"];

  for (const side of ["asP1", "asP2"] as const) {
    const rows = openings.map((own) => {
      const row: Record<string, string> = { [side === "asP1" ? "own (P1)" : "own (P2)"]: own };
      for (const opponent of openings) {
        const cell = matrix[side][own]?.[opponent];
        row[`vs ${opponent}`] = cell ? winRate(cell) : "-";
      }
      return row;
    });
    console.log(`\n${side === "asP1" ? "Attacker (P1) win rate" : "Defender (P2) win rate"}`);
    console.table(rows);
  }

  const counters = deriveDefenderCounters(matrix);
  console.log("\nDerived Defender counters");
  console.table(
    openings.map((attacker) => ({
      "attacker opening": attacker,
      "best defense": counters[attacker]?.opening ?? "-",
      score: counters[attacker]
        ? `${(counters[attacker].score * 100).toFixed(0)}%`
        : "-",
    })),
  );
}

const { values } = parseArgs(process.argv);
if (values.has("help")) {
  console.log(`Usage:
  pnpm --filter @gruntz/game-ai selfplay [options]

Options:
  --mode duel|report|matrix|counter
                           duel (default) compares a challenger to the default,
                           report summarizes openings, matrix shows counters,
                           counter compares fixed vs auto Defenders
  --challenger <file>      JSON with Partial<TuningParams> or { params: ... }
  --search <k=v,...>       depth=3,beam=8,budget=1500
  --matchups all|tuning    all (default) or the smaller tuning set
  --max-actions <n>        action cap per game (default 240)
  --seeds <n,n,...>        sample near-equal moves instead of one deterministic game
  --baseline <opening>     fixed Defender plan for --mode counter (default control)
  --verbose                print each game result
`);
  process.exit(0);
}

const mode = values.get("mode") ?? "duel";
const search = parseSearch(values.get("search"));
const seeds = parseSeeds(values.get("seeds"));
const maxActions = Number(values.get("max-actions") ?? 240);
const matchups =
  values.get("matchups") === "tuning" ? TUNING_MATCHUPS : DUEL_MATCHUPS;
const challengerPath = values.get("challenger");
const challenger = challengerPath
  ? readParams(challengerPath)
  : DEFAULT_TUNING_PARAMS;
const baselineOpening = values.get("baseline") ?? "control";
if (!isOpeningId(baselineOpening)) {
  throw new Error(`Unknown baseline opening: ${baselineOpening}`);
}

if (!Number.isFinite(maxActions) || maxActions < 10) {
  throw new Error("--max-actions must be at least 10");
}

console.log(
  `Search: ${JSON.stringify({ ...VALIDATION_SELF_PLAY, ...search })}`,
);

if (mode === "report") {
  printReport(challenger, search, maxActions, seeds);
} else if (mode === "matrix") {
  printMatrix(challenger, search, maxActions, seeds);
} else if (mode === "counter") {
  printCounterComparison(
    challenger,
    search,
    maxActions,
    seeds,
    baselineOpening,
  );
} else if (mode === "duel") {
  printDuel(
    challenger,
    DEFAULT_TUNING_PARAMS,
    search,
    matchups,
    maxActions,
    seeds,
    values.has("verbose"),
  );
} else {
  throw new Error(`Unknown mode: ${mode}`);
}
