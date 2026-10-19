export type PlayerId = "P1" | "P2";

export type Terrain = "ground" | "air" | "inaccessible";

export type SpecialSpace =
  | "hq"
  | "control-point"
  | "backline"
  | null;

export type TileCode = "x" | "f" | "s" | "h" | "t" | "q" | "p" | "o";

export type UnitType =
  | "grunt"
  | "captain"
  | "tank"
  | "truck"
  | "fighter"
  | "bomber";

export type AttachmentType = "cannon" | "transport" | "anti-air";

export type FlightPathType = "HORIZONTAL" | "VERTICAL" | "DIAGONAL";

export interface Coord {
  x: number;
  y: number;
}

export interface BoardSpace {
  id: string;
  x: number;
  y: number;
  terrain: Terrain;
  special: SpecialSpace;
  owner: PlayerId | null;
  /** Players who may deploy ground units here as Backline (includes HQ). */
  deployableBy: PlayerId[];
  /** True for ground tiles that allow Transport-adjacent Grunt deployment when otherwise legal. */
  canDeployGruntViaTransport: boolean;
  tileCode: TileCode;
}

export interface AirSpace {
  id: string;
  x: number;
  y: number;
  deployableBy: PlayerId[];
}

export interface FlightPath {
  id: string;
  from: Coord;
  to: Coord;
  type: FlightPathType;
  intersectedGroundTiles: Coord[];
}

export interface InventoryCounts {
  grunt: number;
  captain: number;
  tank: number;
  truck: number;
  aircraft: number;
  cannon: number;
  transport: number;
  antiAir: number;
}

export type AttackTarget =
  | "grunt"
  | "captain"
  | "tank"
  | "truck"
  | "fighter"
  | "bomber";
