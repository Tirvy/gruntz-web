# Open Rules and Product Questions

Resolve each question by checking the source or recording an explicit product decision. Keep evidence and update rules, map, tests, and code together.

| ID | Question | Why it matters | Safe interim approach | Status |
|---|---|---|---|---|
| R-01 | How do Captain-dragged Gruntz move when blocked? | Legal moves and occupancy | Isolate drag resolution; don't invent behavior | Open |
| R-02 | Can dragged Gruntz attack, and under what exact conditions? | Combat outcomes | No drag attacks until confirmed | Open |
| R-03 | Does traversing one complete listed flight path consume one Move action? | Reachability and action economy | Treat path geometry as supplied; keep action semantics configurable until confirmed | Open |
| R-04 | How are multiple targets along `intersectedGroundTiles` resolved, and can aircraft pass targets they cannot attack? | Aircraft combat | Use supplied intersection lists; do not invent interception ordering | Open |
| R-11 | Are flight paths bidirectional, and does one listed path equal one aircraft Move action? | Aircraft action legality | Keep direction and action-cost policy unconfirmed | Open |
| R-05 | Does Anti-Air block a listed path when its ground tile is in `intersectedGroundTiles`, and are there endpoint exceptions? | Legal aircraft moves | Use path intersection data but keep the blocking policy isolated pending confirmation | Open |
| R-06 | Is the three-aircraft cap per-game deployments or simultaneous units? Does destruction free allowance? | Inventory accounting | Track deployments separately from on-board aircraft | Open |
| R-07 | Which vehicle/attachment combinations are legal? | Deployment legality | Explicit allow-list populated from source | Open |
| R-08 | Are three starting units deployed per player, and does Attacker deploy first? | Initial state | Keep setup configurable | Open |
| R-09 | What counts as holding a Control Point at scoring time? | Victory Stars | Score eligible occupants at end of turn provisionally | Open |
| R-10 | Is there an official turn limit or other draw condition? | Endgame | Do not invent a turn limit; mutual draw is digital-only unless confirmed | Open |
| M-01 | Is the 9×7 matrix exact? | Board legality | Treat as provisional | Open |
| M-02 | Are the 13 supplied flight paths bidirectional, and is the supplied list complete? | Aircraft movement | Use only the 13 supplied paths; do not infer extra edges | Partially specified: geometry supplied, direction/completeness to verify |
| M-03 | Which air spaces are each player's Backline Air Spaces? | Aircraft deployment | Explicit per-node metadata | Open |
| M-04 | Is each HQ also its owner's Backline for deployment? | Deployment legality | Draft says yes; verify source | Open |
| I-01 | Are spectators, reconnects, rematches needed in v1? | Product scope | No spectators by default; plan reconnect support | Open |
| I-02 | Must games survive server restart? | Persistence design | In-memory rooms for prototype | Open |
| I-03 | Are turn timers required? | UX and edge cases | No timer unless requested | Open |

## Decision log template
- **ID:**
- **Decision:**
- **Evidence:** rulebook page/section, board-image reference, or explicit product decision
- **Date / owner:**
- **Files updated:** rules, map, tests, engine data, UI
