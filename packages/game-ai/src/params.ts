/**
 * Numeric evaluation parameters. Defaults are the hand-tuned values used in
 * normal play. Self-play tuning can override any subset through `options.params`
 * without changing the rules or legal move set.
 */
export interface TuningParams {
  /** Value of one Victory Star in the static evaluation. */
  star: number;

  // Control Points
  cpBase: number;
  cpTwoBonus: number;
  cpThreeBonus: number;
  cpWinThreat: number;
  cpRaceWeight: number;
  cpContestBonus: number;

  // Captain and HQ pressure
  captainDanger: number;
  hqDistanceWeight: number;
  hqCaptureImminent: number;
  ownHqOccupiedBonus: number;
  captainPresence: number;

  // Combat threats
  attackOption: number;
  targetCaptain: number;
  targetVehicle: number;
  targetAircraft: number;
  targetGrunt: number;
  aaPathCover: number;

  // Composition
  aircraftCommitTax: number;

  // Opening-weight bases (focus multipliers stay fixed)
  materialWeight: number;
  hqWeight: number;
  cpWeight: number;
  airWeight: number;

  // Move-ordering / root policy bonuses
  attackOrderBonus: number;
  captainKillBonus: number;
  vehicleKillBonus: number;
  cpMoveBonus: number;
  freeCpBonus: number;
}

export const DEFAULT_TUNING_PARAMS: TuningParams = {
  star: 2_500,

  cpBase: 120,
  cpTwoBonus: 900,
  cpThreeBonus: 1_600,
  cpWinThreat: 600,
  cpRaceWeight: 6,
  cpContestBonus: 40,

  captainDanger: 160,
  hqDistanceWeight: 8,
  hqCaptureImminent: 900,
  ownHqOccupiedBonus: 10,
  captainPresence: 120,

  attackOption: 6,
  targetCaptain: 90,
  targetVehicle: 35,
  targetAircraft: 30,
  targetGrunt: 8,
  aaPathCover: 8,

  aircraftCommitTax: 12,

  materialWeight: 1,
  hqWeight: 1,
  cpWeight: 1,
  airWeight: 1,

  attackOrderBonus: 600,
  captainKillBonus: 500,
  vehicleKillBonus: 180,
  cpMoveBonus: 130,
  freeCpBonus: 60,
};

export type TuningParamKey = keyof TuningParams;

export const TUNING_PARAM_KEYS: readonly TuningParamKey[] = [
  "star",
  "cpBase",
  "cpTwoBonus",
  "cpThreeBonus",
  "cpWinThreat",
  "cpRaceWeight",
  "cpContestBonus",
  "captainDanger",
  "hqDistanceWeight",
  "hqCaptureImminent",
  "ownHqOccupiedBonus",
  "captainPresence",
  "attackOption",
  "targetCaptain",
  "targetVehicle",
  "targetAircraft",
  "targetGrunt",
  "aaPathCover",
  "aircraftCommitTax",
  "materialWeight",
  "hqWeight",
  "cpWeight",
  "airWeight",
  "attackOrderBonus",
  "captainKillBonus",
  "vehicleKillBonus",
  "cpMoveBonus",
  "freeCpBonus",
];

/** Safe bounds for mutation-based tuning. */
export const TUNING_PARAM_RANGES: Record<
  TuningParamKey,
  readonly [number, number]
> = {
  star: [1_000, 5_000],
  cpBase: [40, 300],
  cpTwoBonus: [300, 2_000],
  cpThreeBonus: [600, 4_000],
  cpWinThreat: [200, 2_000],
  cpRaceWeight: [0, 20],
  cpContestBonus: [0, 150],
  captainDanger: [40, 500],
  hqDistanceWeight: [2, 20],
  hqCaptureImminent: [300, 3_000],
  ownHqOccupiedBonus: [0, 100],
  captainPresence: [30, 400],
  attackOption: [0, 25],
  targetCaptain: [20, 300],
  targetVehicle: [5, 150],
  targetAircraft: [5, 150],
  targetGrunt: [0, 50],
  aaPathCover: [0, 40],
  aircraftCommitTax: [0, 60],
  materialWeight: [0.5, 2],
  hqWeight: [0.5, 2.5],
  cpWeight: [0.5, 2.5],
  airWeight: [0.5, 2.5],
  attackOrderBonus: [100, 1_500],
  captainKillBonus: [100, 1_500],
  vehicleKillBonus: [0, 800],
  cpMoveBonus: [0, 400],
  freeCpBonus: [0, 200],
};

export function withTuningParams(
  overrides?: Partial<TuningParams>,
): TuningParams {
  if (!overrides) return { ...DEFAULT_TUNING_PARAMS };
  return { ...DEFAULT_TUNING_PARAMS, ...overrides };
}

export interface EvalProfile {
  id: string;
  name: string;
  params: TuningParams;
}

export const DEFAULT_PROFILE: EvalProfile = {
  id: "default",
  name: "Default",
  params: { ...DEFAULT_TUNING_PARAMS },
};
