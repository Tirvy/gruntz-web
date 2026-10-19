# AI Coding Agent Guidelines

Read `docs/GAME_RULES.md`, `docs/MAP_SPEC.md`, `docs/RULEBOOK_AUDIT.md`, `docs/OPEN_QUESTIONS.md`, and `docs/ACCEPTANCE_TESTS.md` before coding.

- Do not invent board geometry, flight paths, movement exceptions, setup rules, or combat targets.
- Treat Open/Needs confirmation items as unresolved. Ask for source verification or an explicit decision if they block implementation.
- When resolving a rule, update documentation, tests, engine data, and UI together.
- Vehicle and attached equipment are permanently removed together when a vehicle is destroyed.
- Do not enforce the unsupported maximum of two active attachments per type.
- Only Gruntz and Captains score Control Points. Only a Captain entering enemy HQ triggers immediate HQ-capture victory.
- Never infer flight paths from grid adjacency.
- Keep `packages/game-engine` pure TypeScript and independent of UI/network/database.
- Keep canonical map and unit data in `packages/game-data`.
- Hotseat and online play use the same engine. The online server is authoritative.
- Never trust client-supplied state. Validate commands server-side and serialize actions per room.
- Use strict TypeScript, stable IDs, small pure functions, structured errors, and tests for valid and invalid actions.
- Inspect existing conventions first. Run relevant tests/typechecks/builds and report what actually ran. Do not claim checks passed unless executed.
