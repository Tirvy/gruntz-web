# Implementation Plan

## Phase 0: Verify source
1. Compare rules with original rulebook.
2. Verify the 9×7 matrix against board artwork.
3. Record every flight-path edge and direction.
4. Resolve Captain drag, aircraft route/interception, and Anti-Air geometry.
5. Verify initial setup, inventories, attachment compatibility, scoring timing, and aircraft limit.
6. Update audit, open questions, and tests with evidence.

**Exit:** every rule that affects legal actions is source-verified or explicitly approved as a provisional digital interpretation.

## Phase 1: Data and engine
1. Set up pnpm workspace and strict TypeScript.
2. Create canonical `game-data` for map, flight graph, unit stats, inventory, attachment compatibility.
3. Add map-data validation.
4. Build pure `game-engine` state transitions.
5. Implement action sequence, deployment, ground movement/combat, scoring, HQ capture.
6. Implement aircraft and Captain drag only after their rules are resolved.
7. Add Vitest coverage for legal and rejected actions.

## Phase 2: Hotseat MVP
1. Build Vue board and separate visual layers.
2. Add selection, legal destinations, deployment, turn controls, reinforcements, attachments, scoring, and event log.
3. Add reset/game-over UI.
4. Run browser acceptance tests.

## Phase 3: Online PvP
1. Create/join rooms and assign seats.
2. Keep authoritative state on server.
3. Validate all commands through shared engine.
4. Broadcast accepted transitions.
5. Handle disconnect/reconnect and room expiry.
6. Test two browsers and invalid/malicious commands.

## Phase 4: Polish and deployment
Responsive layout, keyboard accessibility, logging, health checks, HTTPS/WebSocket hosting, and persistence only if required.

## Phase 5: Computer opponent
1. Expose `legalCommands` from the engine.
2. Add `@gruntz/game-ai` look-ahead chooser over legal commands.
3. Add opening strategies (Captain Blitz, Control Sweep, Armored Push, Air Superiority) with setup build order, first-turn pattern, and plan-specific evaluation.
4. Add a seeded self-play arena, opening matchup matrix, Defender counter-plans, and an offline weight-tuning CLI.
5. Local vs-computer mode in the lobby (Attacker or Defender) with an Adaptive/opening selector.
6. Online empty-seat computer played authoritatively by the server with a plan chosen per game and per rematch.
7. Acceptance coverage for local setup vs computer.

## MVP scope
Include hotseat, online rooms, computer opponent, two-player rules, event log, scoring, and HQ capture. Defer matchmaking, spectators, rankings, replays, and complex animation.
