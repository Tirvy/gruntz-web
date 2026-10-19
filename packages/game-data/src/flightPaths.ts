import type { FlightPath } from "./types.js";

/** Canonical 13 bidirectional flight paths. Do not infer extra edges. */
export const FLIGHT_PATHS: readonly FlightPath[] = [
  {
    id: "path-0,2-8,2",
    type: "HORIZONTAL",
    from: { x: 0, y: 2 },
    to: { x: 8, y: 2 },
    intersectedGroundTiles: [
      { x: 1, y: 2 },
      { x: 2, y: 2 },
      { x: 3, y: 2 },
      { x: 4, y: 2 },
      { x: 5, y: 2 },
      { x: 6, y: 2 },
      { x: 7, y: 2 },
    ],
  },
  {
    id: "path-0,4-8,4",
    type: "HORIZONTAL",
    from: { x: 0, y: 4 },
    to: { x: 8, y: 4 },
    intersectedGroundTiles: [
      { x: 1, y: 4 },
      { x: 2, y: 4 },
      { x: 3, y: 4 },
      { x: 4, y: 4 },
      { x: 5, y: 4 },
      { x: 6, y: 4 },
      { x: 7, y: 4 },
    ],
  },
  {
    id: "path-2,0-2,6",
    type: "VERTICAL",
    from: { x: 2, y: 0 },
    to: { x: 2, y: 6 },
    intersectedGroundTiles: [
      { x: 2, y: 1 },
      { x: 2, y: 2 },
      { x: 2, y: 3 },
      { x: 2, y: 4 },
      { x: 2, y: 5 },
    ],
  },
  {
    id: "path-4,0-4,6",
    type: "VERTICAL",
    from: { x: 4, y: 0 },
    to: { x: 4, y: 6 },
    intersectedGroundTiles: [
      { x: 4, y: 1 },
      { x: 4, y: 2 },
      { x: 4, y: 3 },
      { x: 4, y: 4 },
      { x: 4, y: 5 },
    ],
  },
  {
    id: "path-6,0-6,6",
    type: "VERTICAL",
    from: { x: 6, y: 0 },
    to: { x: 6, y: 6 },
    intersectedGroundTiles: [
      { x: 6, y: 1 },
      { x: 6, y: 2 },
      { x: 6, y: 3 },
      { x: 6, y: 4 },
      { x: 6, y: 5 },
    ],
  },
  {
    id: "path-2,0-0,2",
    type: "DIAGONAL",
    from: { x: 2, y: 0 },
    to: { x: 0, y: 2 },
    intersectedGroundTiles: [{ x: 1, y: 1 }],
  },
  {
    id: "path-6,0-8,2",
    type: "DIAGONAL",
    from: { x: 6, y: 0 },
    to: { x: 8, y: 2 },
    intersectedGroundTiles: [{ x: 7, y: 1 }],
  },
  {
    id: "path-0,4-2,6",
    type: "DIAGONAL",
    from: { x: 0, y: 4 },
    to: { x: 2, y: 6 },
    intersectedGroundTiles: [{ x: 1, y: 5 }],
  },
  {
    id: "path-8,4-6,6",
    type: "DIAGONAL",
    from: { x: 8, y: 4 },
    to: { x: 6, y: 6 },
    intersectedGroundTiles: [{ x: 7, y: 5 }],
  },
  {
    id: "path-0,2-4,6",
    type: "DIAGONAL",
    from: { x: 0, y: 2 },
    to: { x: 4, y: 6 },
    intersectedGroundTiles: [
      { x: 1, y: 3 },
      { x: 2, y: 4 },
      { x: 3, y: 5 },
    ],
  },
  {
    id: "path-8,2-4,6",
    type: "DIAGONAL",
    from: { x: 8, y: 2 },
    to: { x: 4, y: 6 },
    intersectedGroundTiles: [
      { x: 7, y: 3 },
      { x: 6, y: 4 },
      { x: 5, y: 5 },
    ],
  },
  {
    id: "path-0,4-4,0",
    type: "DIAGONAL",
    from: { x: 0, y: 4 },
    to: { x: 4, y: 0 },
    intersectedGroundTiles: [
      { x: 1, y: 3 },
      { x: 2, y: 2 },
      { x: 3, y: 1 },
    ],
  },
  {
    id: "path-8,4-4,0",
    type: "DIAGONAL",
    from: { x: 8, y: 4 },
    to: { x: 4, y: 0 },
    intersectedGroundTiles: [
      { x: 7, y: 3 },
      { x: 6, y: 2 },
      { x: 5, y: 1 },
    ],
  },
];

export const FLIGHT_PATH_BY_ID: ReadonlyMap<string, FlightPath> = new Map(
  FLIGHT_PATHS.map((p) => [p.id, p]),
);

export function pathsFrom(x: number, y: number): FlightPath[] {
  return FLIGHT_PATHS.filter(
    (p) =>
      (p.from.x === x && p.from.y === y) || (p.to.x === x && p.to.y === y),
  );
}

export function otherEndpoint(
  path: FlightPath,
  x: number,
  y: number,
): { x: number; y: number } {
  if (path.from.x === x && path.from.y === y) return path.to;
  if (path.to.x === x && path.to.y === y) return path.from;
  throw new Error(`(${x},${y}) is not an endpoint of ${path.id}`);
}
