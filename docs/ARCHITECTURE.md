# Architecture

## Recommended stack
- Frontend: Vue 3 + TypeScript + Vite.
- Board rendering: SVG or HTML/CSS grid, with separate ground/air layers if needed.
- Backend: Node.js + TypeScript.
- Realtime: Socket.IO.
- Workspace: pnpm.
- Tests: Vitest for engine/unit tests; Playwright for browser acceptance.
- Persistence: in-memory rooms for the first prototype; SQLite if persistence is required; PostgreSQL only when warranted.

A physics engine is unnecessary for a turn-based grid game.

## Repository layout
```text
gruntz/
├── AGENTS.md
├── docs/
│   ├── GAME_RULES.md
│   ├── MAP_SPEC.md
│   ├── RULEBOOK_AUDIT.md
│   ├── OPEN_QUESTIONS.md
│   ├── ACCEPTANCE_TESTS.md
│   ├── ARCHITECTURE.md
│   ├── UI_SPEC.md
│   └── IMPLEMENTATION_PLAN.md
├── apps/web/
├── apps/server/
└── packages/
    ├── game-engine/
    └── game-data/
```

## Responsibilities
- `packages/game-engine`: pure state transitions, legal moves, combat, deployment, inventory, scoring, victory, structured errors/events.
- `packages/game-data`: canonical map, flight graph, units, inventories, attachment compatibility, confirmed rules.
- `apps/server`: room lifecycle, player assignment, authoritative validation, broadcast, reconnect, input validation and rate limiting.
- `apps/web`: lobby, board, legal-action affordances, action submission, log, hotseat.

## Suggested engine API
```ts
type GameCommand =
  | { type: "MOVE"; unitId: string; destinationId: string }
  | { type: "DEPLOY"; unitType: UnitType; destinationId: string; attachment?: AttachmentType };

interface CommandResult {
  ok: boolean;
  state: GameState;
  events: GameEvent[];
  error?: { code: string; message: string };
}
function applyCommand(state: GameState, playerId: PlayerId, command: GameCommand): CommandResult;
```
Proposal only; adapt to actual types. Do not mutate input state.

## Authority and security
Original rulebook and board artwork take precedence for tabletop rules. Explicit product decisions govern digital-only features. Draft specs and tests do not override source evidence. Server owns online state, verifies turn and player identity, validates every command, applies actions serially, then broadcasts accepted transitions. Clients never submit authoritative state.

## Persistence and v1 exclusions
Start in memory unless restart persistence is required. Exclude AI, matchmaking, spectators, rankings, replays, and complex animation from the first playable version.
