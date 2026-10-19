# Gruntz (browser PvP)

Digital two-player implementation of Gruntz. Hotseat and online rooms share one pure rules engine. The online server is authoritative.

## Stack

- **pnpm** workspace, strict TypeScript
- **`packages/game-data`** — map, flight paths, inventories
- **`packages/game-engine`** — pure state transitions
- **`apps/web`** — Vue 3 + Vite (SVG board)
- **`apps/server`** — Node + Socket.IO (in-memory rooms)
- **Vitest** + **Playwright**

## Prerequisites

- Node.js 20+
- [pnpm](https://pnpm.io/) 9+

## Setup

```bash
pnpm install
```

## Scripts

```bash
# typecheck all packages
pnpm typecheck

# engine / data unit tests
pnpm test

# start API (default http://localhost:3001)
pnpm --filter @gruntz/server dev

# start web (default http://localhost:5173, proxies /socket.io)
pnpm --filter @gruntz/web dev

# Playwright hotseat smoke (server + web must be buildable)
pnpm --filter @gruntz/web test:e2e
```

## Play

1. Open the web app.
2. **Hotseat** — both seats on one browser; engine runs locally.
3. **Online** — create a room, share the 4-character code; join on a second browser. Reconnect with the seat token shown after join.

## Docs

| File | Contents |
|---|---|
| [docs/GAME_RULES.md](docs/GAME_RULES.md) | Confirmed rules |
| [docs/MAP_SPEC.md](docs/MAP_SPEC.md) | Board and flight paths |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Stack and authority model |
| [docs/UI_SPEC.md](docs/UI_SPEC.md) | Screens and board UX |
| [docs/ACCEPTANCE_TESTS.md](docs/ACCEPTANCE_TESTS.md) | Acceptance checklist |
| [AGENTS.md](AGENTS.md) | Agent coding guidelines |

## v1 scope

Includes hotseat, online rooms, reconnect, rematch, mutual draw, Skip action, scoring, and HQ capture. No AI, matchmaking, spectators, timers, persistence, or replays.
