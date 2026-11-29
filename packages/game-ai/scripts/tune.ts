import { writeFileSync } from "node:fs";
import process from "node:process";
import {
  DEFAULT_TUNING_PARAMS,
  FAST_SELF_PLAY,
  QUICK_MATCHUPS,
  TUNING_MATCHUPS,
  TUNING_PARAM_KEYS,
  TUNING_PARAM_RANGES,
  VALIDATION_SELF_PLAY,
  runDuel,
  type OpeningMatchup,
  type SelfPlaySearch,
  type TuningParamKey,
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

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

const WEIGHT_KEYS = new Set<TuningParamKey>([
  "materialWeight",
  "hqWeight",
  "cpWeight",
  "airWeight",
]);

const TUNABLE_KEYS: readonly TuningParamKey[] = TUNING_PARAM_KEYS.filter(
  (key) => key !== "star",
);

function clampParam(key: TuningParamKey, value: number): number {
  const [min, max] = TUNING_PARAM_RANGES[key];
  const clamped = Math.min(max, Math.max(min, value));
  return WEIGHT_KEYS.has(key)
    ? Math.round(clamped * 100) / 100
    : Math.round(clamped);
}

function mutate(
  base: TuningParams,
  rng: () => number,
  magnitude: number,
): { params: TuningParams; changes: string[] } {
  const params = { ...base };
  const changes: string[] = [];
  const count = 2 + Math.floor(rng() * 4); // 2-5 parameters
  const keys = shuffle(TUNABLE_KEYS, rng).slice(0, count);

  for (const key of keys) {
    const before = params[key];
    const [min, max] = TUNING_PARAM_RANGES[key];
    let next: number;
    if (rng() < 0.2) {
      // Occasional larger exploratory jump.
      next = before + (rng() * 2 - 1) * (max - min) * 0.12;
    } else {
      const factor = 1 + (rng() * 2 - 1) * magnitude;
      next = before * factor;
    }
    next = clampParam(key, next);
    if (next !== before) {
      params[key] = next;
      changes.push(`${key} ${before} -> ${next}`);
    }
  }

  return { params, changes };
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

function parseSeeds(value: string | undefined, fallback: number[]): number[] {
  if (!value) return fallback;
  const seeds = value
    .split(",")
    .map((part) => Number(part.trim()))
    .filter((number) => Number.isFinite(number))
    .map((number) => number >>> 0);
  return seeds.length > 0 ? seeds : fallback;
}

function formatParams(params: TuningParams): string {
  return JSON.stringify(params, null, 2);
}

const { values } = parseArgs(process.argv);
if (values.has("help")) {
  console.log(`Usage:
  pnpm --filter @gruntz/game-ai tune [options]

Options:
  --candidates <n>       candidates per generation (default 6)
  --generations <n>      generations (default 2)
  --seed <n>             deterministic mutation seed (default 12345)
  --magnitude <n>        mutation strength (default 0.18)
  --min-training <n>     training win-rate threshold (default 0.55)
  --min-validation <n>   held-out validation threshold (default 0.55)
  --search <k=v,...>     candidate search settings (default fast)
  --matchups quick|tuning|all
                         candidate evaluation matchups (default quick)
  --seeds <n,n,...>      seeded near-tie sampling (default 1,2)
  --validation-seeds <n,n,...>
                         held-out seeds for validation (default 3,4)
  --max-actions <n>      action cap per game (default 220)
  --out <file>           write the winning params JSON (default tuned-profile.json)
  --no-validate          skip the stronger validation duel
`);
  process.exit(0);
}

const candidateCount = Math.max(1, Number(values.get("candidates") ?? 6));
const generations = Math.max(1, Number(values.get("generations") ?? 2));
const seed = Number(values.get("seed") ?? 12345);
const magnitude = Math.max(0.02, Number(values.get("magnitude") ?? 0.18));
const minTraining = Math.max(0.5, Number(values.get("min-training") ?? 0.55));
const minValidation = Math.max(
  0.5,
  Number(values.get("min-validation") ?? 0.55),
);
const search = {
  ...FAST_SELF_PLAY,
  ...parseSearch(values.get("search")),
};
const maxActions = Math.max(10, Number(values.get("max-actions") ?? 220));
const matchupMode = values.get("matchups") ?? "quick";
const matchups: readonly OpeningMatchup[] =
  matchupMode === "all"
    ? DUEL_MATCHUPS
    : matchupMode === "tuning"
      ? TUNING_MATCHUPS
      : QUICK_MATCHUPS;
const seeds = parseSeeds(values.get("seeds"), [1, 2]);
const validationSeeds = parseSeeds(values.get("validation-seeds"), [3, 4]);
const outPath = values.get("out") ?? "tuned-profile.json";
const validate = !values.has("no-validate");

if (
  !Number.isFinite(candidateCount) ||
  !Number.isFinite(generations) ||
  !Number.isFinite(seed) ||
  !Number.isFinite(magnitude) ||
  !Number.isFinite(minTraining) ||
  !Number.isFinite(minValidation) ||
  !Number.isFinite(maxActions)
) {
  throw new Error("Numeric options must be finite numbers");
}

const rng = mulberry32(seed);
let champion: TuningParams = { ...DEFAULT_TUNING_PARAMS };
let championLabel = "default";
let bestValidation = 0.5;

console.log("Self-play tuning");
console.log(
  `  candidates/gen=${candidateCount} generations=${generations}` +
    ` seed=${seed} magnitude=${magnitude}`,
);
console.log(
  `  thresholds: training=${(minTraining * 100).toFixed(0)}%` +
    ` validation=${(minValidation * 100).toFixed(0)}%`,
);
console.log(`  search=${JSON.stringify(search)} matchups=${matchups.length}`);
console.log(
  `  seeds=${seeds.join(",")} validation-seeds=${validationSeeds.join(",")}` +
    ` max-actions=${maxActions} validate=${validate}`,
);
console.log();

for (let generation = 1; generation <= generations; generation++) {
  const candidates: Array<{
    id: string;
    params: TuningParams;
    changes: string[];
  }> = [];

  // A control candidate makes generation-to-generation regressions visible.
  candidates.push({
    id: `g${generation}-control`,
    params: { ...champion },
    changes: [],
  });

  for (let index = 1; index < candidateCount; index++) {
    const mutated = mutate(champion, rng, magnitude);
    candidates.push({
      id: `g${generation}-c${index}`,
      params: mutated.params,
      changes: mutated.changes,
    });
  }

  const scored: Array<{
    id: string;
    params: TuningParams;
    changes: string[];
    score: number;
    detail: string;
  }> = [];

  for (const candidate of candidates) {
    const started = Date.now();
    const duel = runDuel(candidate.params, champion, {
      matchups,
      search,
      maxActions,
      seeds,
    });
    const detail =
      `${duel.aWins}W ${duel.bWins}L ` +
      `${duel.draws}D ${duel.stalemates}S`;
    const seconds = ((Date.now() - started) / 1000).toFixed(1);
    console.log(
      `  ${candidate.id.padEnd(14)} score=${(duel.scoreA * 100).toFixed(1)}% ` +
        `(${detail}) ${seconds}s` +
        (candidate.changes.length > 0
          ? `  [${candidate.changes.join(", ")}]`
          : "  [control]"),
    );
    scored.push({
      id: candidate.id,
      params: candidate.params,
      changes: candidate.changes,
      score: duel.scoreA,
      detail,
    });
  }

  scored.sort((a, b) => b.score - a.score);
  const best = scored[0]!;

  if (best.score < minTraining) {
    console.log(
      `  generation ${generation}: no improvement (best ${best.id} ` +
        `${(best.score * 100).toFixed(1)}% < ` +
        `${(minTraining * 100).toFixed(0)}%)`,
    );
    console.log();
    continue;
  }

  if (validate) {
    console.log(
      `  validating ${best.id} against default with stronger search...`,
    );
    const validation = runDuel(best.params, DEFAULT_TUNING_PARAMS, {
      matchups: TUNING_MATCHUPS,
      search: VALIDATION_SELF_PLAY,
      maxActions,
      seeds: validationSeeds,
    });
    const detail =
      `${validation.aWins}W ${validation.bWins}L ` +
      `${validation.draws}D ${validation.stalemates}S`;
    console.log(
      `  validation: ${(validation.scoreA * 100).toFixed(1)}% (${detail})`,
    );
    if (validation.scoreA < minValidation) {
      console.log(
        `  validation rejected the candidate ` +
          `(${(validation.scoreA * 100).toFixed(1)}% < ` +
          `${(minValidation * 100).toFixed(0)}%); keeping champion.`,
      );
      console.log();
      continue;
    }
    bestValidation = validation.scoreA;
  }

  champion = best.params;
  championLabel = best.id;
  console.log(
    `  generation ${generation}: promoted ${best.id} ` +
      `(tuning ${(best.score * 100).toFixed(1)}%)`,
  );
  console.log();
}

console.log("Final champion:", championLabel);
if (championLabel === "default") {
  console.log("  no candidate beat the current default.");
}
console.log(formatParams(champion));

if (championLabel !== "default") {
  writeFileSync(
    outPath,
    JSON.stringify(
      { profile: championLabel, validationScore: bestValidation, params: champion },
      null,
      2,
    ) + "\n",
    "utf8",
  );
  console.log(`Wrote ${outPath}`);
}
