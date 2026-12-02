# Computer Opponent and Opening Strategies

**Status:** Implemented in `packages/game-ai`. The AI is a pure look-ahead chooser over legal engine commands. It never invents board geometry, movement, combat, or scoring rules: every candidate is validated by `applyCommand`, and every returned command comes from `legalCommands`.

## Opening strategies

Four coherent plans ship in `packages/game-ai/src/openings.ts`. The first three entries of each plan are the setup deployments; later entries describe the intended army composition. Normal-turn Deploy actions are chosen tactically, not forced from the build list.

| ID | Name | Setup order | First-turn pattern | Focus |
|---|---|---|---|---|
| `blitz` | Captain Blitz | Captain, Tank+Cannon, Grunt | 2M1D | Race the Captain at the enemy HQ behind a Grunt screen |
| `control` | Control Sweep | Grunt, Captain, Grunt | 1M2D | Take and defend two Control Points early |
| `armor` | Armored Push | Tank+Cannon, Truck+Transport, Grunt (via Transport); Captain on turn 1 | 2M1D | Deploy a Grunt forward through the Transport, then clear a lane with vehicles |
| `air` | Air Superiority | Fighter, Bomber, Captain | 2M1D | Use flyover damage to strip escorts, then slip the Captain through |

Each plan changes:

- the setup deployment order, attachments, and preferred Backline columns;
- the preferred first-turn pattern;
- the evaluation weights for HQ pressure, Control Point pressure, material, and aircraft;
- small scoreless-game progress terms so the plan plays like its stated idea.

The setup build is a policy bonus on the root choice only. It is large enough that the planned unit is deployed when legal and affordable, but it disappears once normal turns begin. All normal-turn decisions come from search and evaluation.

`OpeningDeploy.viaTransport` marks a build entry that should use the Transport-adjacent Grunt deployment. Armored Push uses it for its third setup unit, so the computer deploys that Grunt forward off the Backline instead of leaving it on the initial spawn line.

### Choosing a plan

- Local vs-computer: the lobby selector defaults to **Adaptive (recommended)**. Adaptive uses Control Sweep as the Attacker (the strongest plan in seeded self-play) and the counter-plan as the Defender. **Random (variety)** draws from a Control-weighted pool for either side and does not counter.
- Online computer seat: the server uses Adaptive (Control as Attacker, counter as Defender) and resolves the Defender counter once per game.
- Programmatic calls can pass `opening: OpeningId`, `counter: true`, and `params`.
- With no explicit plan, the AI infers one from the first deployed unit: Captain → Blitz, Grunt → Control, vehicle → Armor, aircraft → Air. With an empty board the Attacker defaults to Blitz and the Defender to Control.

**Important:** callers should resolve the counter plan once and persist it. Re-inferring from surviving units would let a destroyed first setup Grunt flip the plan midgame. `playSelfPlayGame`, the local session, and the server all persist the resolved plan.

### Defender counters

Seeded self-play at depth 3 (three seeds per cell) found Control Sweep the strongest plan on both sides. The Defender reads the Attacker's first setup unit and uses:

| Attacker plan | Defender counter | Defender win rate |
|---|---|---|
| Captain Blitz | Control Sweep | 100% |
| Control Sweep | Control Sweep (mirror) | 67% |
| Armored Push | Control Sweep | 100% (ties Blitz) |
| Air Superiority | Control Sweep | 100% |

The seeded matrix reproduces this table with `selfplay --mode matrix`. Control is best or tied-best in every Defender cell, so the adaptive Defender always uses it. `compareDefenderCounters` can compare against any fixed baseline; the mirror choice fixed a case where the earlier "Air vs Control" counter lost 33%.

## Search

`chooseCommand(state, options)` uses:

1. **Immediate win scan** before searching.
2. **Iterative deepening** up to `SEARCH_DEPTH` (8).
3. **Beam-limited alpha-beta** with `BEAM_WIDTH` (14) candidates per node.
4. **Capture-first move ordering** using the units actually removed by `applyCommand`, so aircraft flyovers and Captain-drag attacks are valued correctly.
5. **Quiescence search** over capture moves (`QUIESCENCE_DEPTH` 2).
6. **Node budget** of 8,000 nodes for UI responsiveness. The budget, depth, and beam can be overridden per call.

Root candidates are ordered from the player-to-move's point of view, so the opponent's replies are explored in the opponent's best order rather than the root player's.

### Tactical safety checks

Before searching, the chooser filters root moves that:

- hand the opponent an immediate win;
- leave the friendly HQ open to an adjacent enemy Captain;
- fail to escape when the friendly Captain is already attackable. Captain threat detection includes aircraft flyover attacks.

## Self-play arena and tuning

`packages/game-ai/src/tournament.ts` provides a deterministic arena:

- `playSelfPlayGame` plays one legal game between two profiles.
- `runDuel` plays all four combinations of side and opening assignment for each matchup, so identical profiles score exactly 50%.
- `runOpeningReport` aggregates opening performance by side.
- `runMatchupMatrix` includes mirror matchups and can derive Defender counters.
- `compareDefenderCounters` measures a fixed defense against the auto-counter.

By default the arena is fully deterministic. Passing `seeds` enables a deterministic PRNG that samples among root moves within a small epsilon of the best score, producing several near-equal games per cell without weakening normal play.

### CLI

```bash
# Compare a profile to the current default.
pnpm --filter @gruntz/game-ai selfplay --mode duel \
  --challenger tuned-profile.json \
  --search 'depth=3,beam=8,budget=1500' --seeds '1,2' --max-actions 160

# Opening totals, matchup matrix, or fixed-vs-auto Defender comparison.
pnpm --filter @gruntz/game-ai selfplay --mode report --seeds '1,2,3'
pnpm --filter @gruntz/game-ai selfplay --mode matrix --seeds '1,2,3'
pnpm --filter @gruntz/game-ai selfplay --mode counter --seeds '1,2,3'

# Hill-climb evaluation weights with held-out validation.
pnpm --filter @gruntz/game-ai tune --candidates 5 --generations 1 \
  --search 'depth=2,beam=6,budget=600' --matchups quick \
  --seeds '1,2' --validation-seeds '3,4'
```

`src/params.ts` exposes every tunable numeric weight. `tune.ts` mutates a deterministic subset, scores candidates against the champion, and only promotes a candidate that clears both the training threshold (default 55%) and a stronger validation search on held-out seeds (default 55%). Tuning runs found no weight change that survived held-out validation, so the hand-tuned defaults were retained; the high-value result was the opening and Defender-counter data above.

## Evaluation

`evaluate(state, perspective, opening?, params?)` scores a position from one side's view. The main terms are:

- Victory and Victory Stars.
- Control Point holding, including the two- and three-point scoring thresholds and the two-stars-plus-two-points win threat.
- Control Point race value from each side's nearest Grunt/Captain.
- Material and composition, with attachments and aircraft utility.
- Captain safety, attack options, and target values.
- HQ distance, imminent HQ capture, and HQ blocking.
- Anti-Air coverage of enemy flight paths.
- Plan-specific weights and small scoreless-game progress terms.

All positional terms are zero-sum: the same evaluation is used for both sides in search.

## Tests

- `packages/game-ai/src/ai.test.ts`: legality, determinism, immediate wins, HQ blocking, Control Point capture, Captain capture/safety, evaluation weights, opening build order, plan inference, first-turn pattern, Defender counters, and counter-plan persistence.
- `packages/game-ai/src/tournament.test.ts`: legal self-play, symmetric duels, opening reports, and mirror-based counter derivation.
- `packages/game-ai/src/selfplay.test.ts`: deterministic AI-vs-AI games that assert every command is legal and never a draw/rematch request.
