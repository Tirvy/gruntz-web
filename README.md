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
3. **Vs computer** — play either side and choose the computer's opening (or leave it Adaptive: Control Sweep as Attacker, best counter as Defender; Random gives weighted variety).
4. **Online** — create a room, share the 4-character code; join on a second browser. Reconnect with the seat token shown after join.

## Docs

| File | Contents |
|---|---|
| [docs/GAME_RULES.md](docs/GAME_RULES.md) | Confirmed rules |
| [docs/MAP_SPEC.md](docs/MAP_SPEC.md) | Board and flight paths |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Stack and authority model |
| [docs/AI_SPEC.md](docs/AI_SPEC.md) | Computer opponent, opening strategies, and search |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Free hosting and production deployment |
| [docs/UI_SPEC.md](docs/UI_SPEC.md) | Screens and board UX |
| [docs/ACCEPTANCE_TESTS.md](docs/ACCEPTANCE_TESTS.md) | Acceptance checklist |
| [AGENTS.md](AGENTS.md) | Agent coding guidelines |

## Deploy

The production server bundles the engine/AI and serves the built web app from the same origin, so one Node service is enough:

```bash
pnpm install --frozen-lockfile --prod=false
pnpm build
PORT=3001 node apps/server/dist/server.js
# or:
pnpm start
```

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for free hosting options (Render, Koyeb, Fly.io, Oracle Cloud Always Free) and a Dockerfile.

## Tuning the AI

The AI ships with a seeded self-play arena and an offline tuning CLI:

```bash
# Compare a candidate profile with the default.
pnpm --filter @gruntz/game-ai selfplay --mode duel \
  --challenger tuned-profile.json --seeds '1,2' --max-actions 160

# Opening report, matchup matrix, or fixed-vs-auto Defender comparison.
pnpm --filter @gruntz/game-ai selfplay --mode report --seeds '1,2,3'
pnpm --filter @gruntz/game-ai selfplay --mode matrix --seeds '1,2,3'
pnpm --filter @gruntz/game-ai selfplay --mode counter --seeds '1,2,3'

# Hill-climb evaluation weights; candidates must survive held-out validation.
pnpm --filter @gruntz/game-ai tune --candidates 5 --generations 1 \
  --matchups quick --seeds '1,2' --validation-seeds '3,4'
```

## v1 scope

Includes hotseat, online rooms, reconnect, rematch, mutual draw, Skip action, scoring, HQ capture, and a computer opponent with four opening strategies. No matchmaking, spectators, timers, persistence, or replays.
