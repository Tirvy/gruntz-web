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
    ├── game-ai/
    └── game-data/
```

## Responsibilities
- `packages/game-engine`: pure state transitions, legal moves, combat, deployment, inventory, scoring, victory, structured errors/events.
- `packages/game-data`: canonical map, flight graph, units, inventories, attachment compatibility, confirmed rules.
- `packages/game-ai`: pure look-ahead opponent that selects legal `GameCommand` values via `applyCommand`; does not invent rules. Uses iterative deepening with a tactical evaluation (CP pressure, HQ threats, attack mobility, Anti-Air cover) and capture extensions. Ships four opening strategies (Captain Blitz, Control Sweep, Armored Push, Air Superiority), adaptive Defender counters, a seeded self-play arena, and an offline weight-tuning CLI; see `AI_SPEC.md`.
- `apps/server`: room lifecycle, player assignment, authoritative validation, broadcast, reconnect, computer seat turns, input validation and rate limiting.
- `apps/web`: lobby, board, legal-action affordances, action submission, log, hotseat, local vs-computer.

## Suggested engine API
```ts
type GameCommand =
  | { type: "DEPLOY"; unitType: UnitType; destinationId: string; attachment?: AttachmentType }
  | { type: "CHOOSE_PATTERN"; pattern: "1M2D" | "2M1D" }
  | { type: "MOVE"; unitId: string; destinationId: string }
  | { type: "SKIP" }
  | { type: "PROPOSE_DRAW" }
  | { type: "ACCEPT_DRAW" };

interface CommandResult {
  ok: boolean;
  state: GameState;
  events: GameEvent[];
  error?: { code: string; message: string };
}
function applyCommand(state: GameState, playerId: PlayerId, command: GameCommand): CommandResult;
function legalCommands(state: GameState): GameCommand[];
```
Do not mutate input state. Invalid commands return the unchanged state. `legalCommands` enumerates active-player gameplay options for UI and `@gruntz/game-ai`.

## Authority and security
Original rulebook and board artwork take precedence for tabletop rules. Explicit product decisions govern digital-only features. Draft specs and tests do not override source evidence. Server owns online state, verifies turn and player identity, validates every command, applies actions serially, then broadcasts accepted transitions. Clients never submit authoritative state.

## Persistence and v1 product decisions
- Rooms are **in-memory only**. A server restart ends active games (I-02).
- **No spectators.** Each seat has a reconnect secret; reconnect restores the full authoritative state snapshot. Rematch starts a new game in the same room (I-01).
- **No turn timer** (I-03).
- **Computer opponent** selects only legal engine commands (local game or online empty seat). Matchmaking, rankings, replays, and complex animation remain out of scope.
