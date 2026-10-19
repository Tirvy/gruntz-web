# Flight Paths Update

The TypeScript `FLIGHT_PATHS` array in `MAP_SPEC.md` is the canonical path geometry, confirmed against rulebook v14.

- 13 paths: 2 horizontal, 3 vertical, and 8 diagonal.
- Endpoints are the 10 `f` coordinates on the confirmed 9×7 map.
- Each path’s `intersectedGroundTiles` list is preserved exactly from the supplied code.
- Confirmed gameplay: paths are bidirectional; traversing one listed path is one aircraft Move action; eligible ground targets along the path are all destroyed; enemy Anti-Air on an intersected ground tile blocks the entire path; aircraft-vs-aircraft is resolved only at the destination air space.

Keep the implementation’s path data in `packages/game-data`; import it from both the rules engine and UI rather than duplicating the array.
