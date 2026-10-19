# Flight Paths Update

The supplied TypeScript `FLIGHT_PATHS` array has been incorporated into `MAP_SPEC.md` as the working canonical path geometry.

- 13 paths are listed: 2 horizontal, 3 vertical, and 8 diagonal.
- The endpoints use 10 coordinates that correspond to the `f` cells in the provisional 9×7 map.
- Each path's `intersectedGroundTiles` list is preserved exactly from the supplied code.
- The path array defines geometry, but does not alone resolve bidirectionality, action cost, target order, pass-through behavior, or exact Anti-Air blocking rules.

Keep the implementation's path data in `packages/game-data`; import it from both the rules engine and UI rather than duplicating the array.
