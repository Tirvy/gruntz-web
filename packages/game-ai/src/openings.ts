import type {
  AttachmentType,
  PlayerId,
  UnitType,
} from "@gruntz/game-data";
import type { GameState, TurnPattern } from "@gruntz/game-engine";

export type OpeningId = "blitz" | "control" | "armor" | "air";

export type OpeningFocus = "hq" | "control" | "armor" | "air";

export interface OpeningDeploy {
  unitType: UnitType;
  attachment?: AttachmentType;
  /** Preferred Backline column (0-8); the AI still prefers a legal space near it. */
  column?: number;
  /**
   * Prefer an unoccupied non-Backline space adjacent to a friendly Transport.
   * Used by the Armored Push setup to deploy its Grunt forward through the
   * Transport instead of leaving it on the initial spawn line.
   */
  viaTransport?: boolean;
}

export interface Opening {
  id: OpeningId;
  name: string;
  description: string;
  /**
   * Desired deployment order. The first three entries are the setup
   * deployments; later entries describe the intended army composition.
   * Entries are skipped automatically when inventory or space is unavailable.
   */
  build: readonly OpeningDeploy[];
  /** Preferred first-turn pattern while the game is still scoreless. */
  pattern: TurnPattern;
  focus: OpeningFocus;
}

/**
 * Four coherent plans. Every plan uses only legal engine commands; they change
 * move ordering and evaluation weights, never the rules or legal move set.
 */
export const OPENINGS: readonly Opening[] = [
  {
    id: "blitz",
    name: "Captain Blitz",
    description:
      "Captain first, then a cannon Tank and a Grunt screen. Race the Captain at the enemy HQ and use the two-Move turn to keep it moving.",
    build: [
      { unitType: "captain", column: 4 },
      { unitType: "tank", attachment: "cannon", column: 3 },
      { unitType: "grunt", column: 5 },
      { unitType: "grunt", column: 4 },
      { unitType: "truck", attachment: "cannon", column: 5 },
      { unitType: "grunt", column: 3 },
    ],
    pattern: "2M1D",
    focus: "hq",
  },
  {
    id: "control",
    name: "Control Sweep",
    description:
      "Two Gruntz and the Captain fan out toward the three Control Points. Take two points early, then defend the star lead.",
    build: [
      { unitType: "grunt", column: 2 },
      { unitType: "captain", column: 4 },
      { unitType: "grunt", column: 6 },
      { unitType: "grunt", column: 5 },
      { unitType: "truck", attachment: "transport", column: 3 },
      { unitType: "grunt", column: 1 },
    ],
    pattern: "1M2D",
    focus: "control",
  },
  {
    id: "armor",
    name: "Armored Push",
    description:
      "Lead with a cannon Tank, add a Transport Truck, deploy a Grunt forward through the Transport, then bring the Captain. Clear a lane and grind forward behind vehicle fire.",
    build: [
      { unitType: "tank", attachment: "cannon", column: 3 },
      { unitType: "truck", attachment: "transport", column: 5 },
      {
        unitType: "grunt",
        column: 4,
        viaTransport: true,
      },
      { unitType: "captain", column: 4 },
      { unitType: "truck", attachment: "cannon", column: 3 },
      { unitType: "tank", attachment: "cannon", column: 5 },
    ],
    pattern: "2M1D",
    focus: "armor",
  },
  {
    id: "air",
    name: "Air Superiority",
    description:
      "Open with a Fighter and Bomber. Use flyover damage to strip ground escorts, then slip the Captain through the opened lane.",
    build: [
      { unitType: "fighter", column: 4 },
      { unitType: "bomber", column: 2 },
      { unitType: "captain", column: 4 },
      { unitType: "fighter", column: 6 },
      { unitType: "grunt", column: 5 },
      { unitType: "grunt", column: 3 },
    ],
    pattern: "2M1D",
    focus: "air",
  },
];

/** Openings used when a caller asks for variety but does not name one. */
export const DEFAULT_OPENING_IDS: readonly OpeningId[] = [
  "blitz",
  "control",
  "armor",
  "air",
];

/**
 * Weighted pool for the optional Random variety mode. Seeded self-play found
 * Control Sweep strongest on both sides, so it gets half the weight; the
 * other three plans keep variety.
 */
export const RANDOM_OPENING_POOL: readonly OpeningId[] = [
  "control",
  "control",
  "control",
  "blitz",
  "armor",
  "air",
];

/**
 * Defender counter-plans derived from seeded self-play at depth 3.
 * The Attacker deploys all three setup units first, so the Defender can read
 * the Attacker's plan from its first unit before choosing its own setup.
 *
 * Seeded self-play confirms Control Sweep is the strongest plan on both
 * sides. It is best or tied-best in every Defender cell, so the adaptive
 * Defender uses it against every Attacker plan. Blitz ties Control at 100%
 * against Armored Push in the sampled matrix, but Control is more consistent
 * across seeds and search depths.
 *
 * Matrix (Defender win rate) from `selfplay --mode matrix`:
 *   vs blitz   -> control (100%)
 *   vs control -> control (67%, mirror; air only 33%)
 *   vs armor   -> control (100%, ties blitz)
 *   vs air     -> control (100%)
 */
export const DEFENDER_COUNTERS: Record<OpeningId, OpeningId> = {
  blitz: "control",
  control: "control",
  armor: "control",
  air: "control",
};

const OPENING_BY_ID: ReadonlyMap<OpeningId, Opening> = new Map(
  OPENINGS.map((opening) => [opening.id, opening]),
);

export function openingById(id: OpeningId): Opening {
  const opening = OPENING_BY_ID.get(id);
  if (!opening) throw new Error(`Unknown opening: ${id}`);
  return opening;
}

export function isOpeningId(value: string): value is OpeningId {
  return OPENING_BY_ID.has(value as OpeningId);
}

function unitSequence(unitId: string): number {
  const dash = unitId.lastIndexOf("-");
  if (dash < 0) return Number.MAX_SAFE_INTEGER;
  const seq = Number(unitId.slice(dash + 1));
  return Number.isFinite(seq) ? seq : Number.MAX_SAFE_INTEGER;
}

/**
 * Read a plan back from the board. The first deployed unit is chosen so that
 * the setup plans are distinguishable: Captain = blitz, Grunt = control,
 * vehicle = armor, aircraft = air.
 */
export function inferOpening(
  state: GameState,
  player: PlayerId,
): OpeningId | null {
  const own = state.units.filter((unit) => unit.owner === player);
  if (own.length === 0) return null;
  const first = [...own].sort(
    (a, b) => unitSequence(a.id) - unitSequence(b.id),
  )[0]!;

  switch (first.type) {
    case "captain":
      return "blitz";
    case "grunt":
      return "control";
    case "tank":
    case "truck":
      return "armor";
    case "fighter":
    case "bomber":
      return "air";
    default:
      return null;
  }
}

/**
 * Defender counter-plan for the current setup, or null when the AI is not a
 * Defender that has not deployed yet.
 */
export function counterOpeningFor(
  state: GameState,
  player: PlayerId,
): OpeningId | null {
  if (player !== "P2") return null;
  if (state.phase !== "setup-p2") return null;
  const own = state.units.filter((unit) => unit.owner === player);
  if (own.length > 0) return null;
  const attackerOpening = inferOpening(state, "P1");
  if (!attackerOpening) return null;
  return DEFENDER_COUNTERS[attackerOpening];
}

export interface ResolveOpeningOptions {
  /** Let the Defender counter the Attacker's revealed setup plan. */
  counter?: boolean;
}

/**
 * Resolve the plan for the active player.
 *
 * With `counter`, the Defender's first setup deployment uses the counter-plan
 * for the Attacker's revealed opening. Callers should persist the returned
 * plan and pass it as `requested` for the rest of the game: re-inferring from
 * surviving units would let a destroyed first Grunt flip the plan midgame.
 * Without `counter`, an explicit request wins, then inference from deployed
 * units, then the seat default (Attacker Blitz, Defender Control).
 */
export function resolveOpening(
  state: GameState,
  requested?: OpeningId | null,
  options: ResolveOpeningOptions = {},
): Opening {
  if (options.counter) {
    const counter = counterOpeningFor(state, state.activePlayer);
    if (counter) return openingById(counter);
  }

  if (requested) return openingById(requested);
  const inferred = inferOpening(state, state.activePlayer);
  if (inferred) return openingById(inferred);
  return openingById(state.activePlayer === "P1" ? "blitz" : "control");
}
