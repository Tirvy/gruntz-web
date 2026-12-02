# Open Rules and Product Questions

Resolve each question by checking the source or recording an explicit product decision. Keep evidence and update rules, map, tests, and code together.

| ID | Question | Why it matters | Safe interim approach | Status |
|---|---|---|---|---|
| R-01 | How do Captain-dragged Gruntz move when blocked? | Legal moves and occupancy | N/A — resolved | **Resolved:** same-direction one-space move if legal; otherwise stay (`GAME_RULES.md`, pg. 6) |
| R-02 | Can dragged Gruntz attack, and under what exact conditions? | Combat outcomes | N/A — resolved | **Resolved:** yes, by entering eligible enemy spaces (Grunt/Captain/Truck) during the drag (`GAME_RULES.md`, pg. 6) |
| R-03 | Does traversing one complete listed flight path consume one Move action? | Reachability and action economy | N/A — resolved | **Resolved:** yes; one path to the connected endpoint = one Move (pg. 8) |
| R-04 | How are multiple targets along `intersectedGroundTiles` resolved, and can aircraft pass targets they cannot attack? | Aircraft combat | N/A — resolved | **Resolved:** destroy every eligible ground target along the path; pass through non-targets; finish at destination (pg. 8) |
| R-05 | Does Anti-Air block a listed path when its ground tile is in `intersectedGroundTiles`, and are there endpoint exceptions? | Legal aircraft moves | N/A — resolved | **Resolved:** yes, full-path block via intersection; endpoints are air spaces so no endpoint exception (pg. 8) |
| R-06 | Is the three-aircraft cap per-game deployments or simultaneous units? Does destruction free allowance? | Inventory accounting | N/A — resolved | **Resolved:** 3 total deployments per game; destruction does not free allowance (pg. 5) |
| R-07 | Which vehicle/attachment combinations are legal? | Deployment legality | N/A — resolved | **Resolved:** any available attachment on Tank or Truck; no further matrix (pg. 5–7) |
| R-08 | Are three starting units deployed per player, and does Attacker deploy first? | Initial state | N/A — resolved | **Resolved:** Attacker deploys all 3, then Defender all 3; Attacker takes first turn (pg. 3) |
| R-09 | What counts as holding a Control Point at scoring time? | Victory Stars | N/A — resolved | **Resolved:** your Grunt or Captain occupies it after Deploy actions; stars cumulative (pg. 2, end-of-turn) |
| R-10 | Is there an official turn limit or other draw condition? | Endgame | N/A — resolved | **Resolved:** no turn limit or rulebook draw; mutual draw is digital-only |
| R-11 | Are flight paths bidirectional, and does one listed path equal one aircraft Move action? | Aircraft action legality | N/A — resolved | **Resolved:** bidirectional; one path = one Move (pg. 8, `MAP_SPEC.md`) |
| R-12 | What happens when a player has fewer than three legal Move/Deploy actions? | Forced turn completion | N/A — resolved | **Resolved:** if no legal action of the required slot type exists, the only option is Skip action (product decision 2026-10-19) |
| R-13 | Does the Transport-adjacent Grunt deployment exception apply during initial setup? | Setup placement | Restrict setup to Backline | **Resolved:** no; initial setup is Backline-only, including the friendly HQ. The Transport-adjacent exception applies only during normal Deploy actions (product decision 2026-12-02) |
| R-14 | Can a Captain move onto a friendly Grunt’s space? | Captain movement and drag | Allow only when the drag moves that Grunt | **Resolved:** yes, if the Grunt can move or attack one space in the same direction; a blocked Grunt makes the move illegal (product decision 2026-12-02) |
| M-01 | Is the 9×7 matrix exact? | Board legality | N/A — resolved | **Resolved:** yes; confirmed against v14 artwork (`MAP_SPEC.md`) |
| M-02 | Are the 13 supplied flight paths bidirectional, and is the supplied list complete? | Aircraft movement | N/A — resolved | **Resolved:** 13 paths complete; bidirectional traversal |
| M-03 | Which air spaces are each player's Backline Air Spaces? | Aircraft deployment | N/A — resolved | **Resolved:** back-edge only — P1 `(2,0)(4,0)(6,0)`; P2 `(2,6)(4,6)(6,6)` (product decision 2026-10-19) |
| M-04 | Is each HQ also its owner's Backline for deployment? | Deployment legality | N/A — resolved | **Resolved:** yes (pg. 5) |
| I-01 | Are spectators, reconnects, rematches needed in v1? | Product scope | N/A — resolved | **Resolved:** no spectators; reconnect with per-seat secret + state snapshot; rematch starts a new game in the same room |
| I-02 | Must games survive server restart? | Persistence design | N/A — resolved | **Resolved:** in-memory rooms only; server restart ends active games |
| I-03 | Are turn timers required? | UX and edge cases | N/A — resolved | **Resolved:** no turn timer in v1 |

## Decision log

- **ID:** R-01, R-02  
  **Decision:** Dragged Gruntz move one space in the Captain’s direction if legal; otherwise stay. They may attack eligible enemies by entering their space. Illegal if a Grunt remains on the Captain’s destination.  
  **Evidence:** Rulebook v14 pg. 6 (Captain).  
  **Date / owner:** 2026-10-19 / specs pass  
  **Files updated:** `GAME_RULES.md`, `ACCEPTANCE_TESTS.md`, `RULEBOOK_AUDIT.md`

- **ID:** R-03, R-04, R-05, R-11, M-02  
  **Decision:** One bidirectional flight path per Move; destroy every eligible ground target along `intersectedGroundTiles`; Anti-Air blocks the whole path via intersection; air-vs-air only at destination endpoint.  
  **Evidence:** Rulebook v14 pg. 8 (Air Movement, Fighter, Bomber).  
  **Date / owner:** 2026-10-19 / specs pass  
  **Files updated:** `GAME_RULES.md`, `MAP_SPEC.md`, `FLIGHT_PATHS_UPDATE.md`, `ACCEPTANCE_TESTS.md`

- **ID:** R-06  
  **Decision:** Shared pool of 3 aircraft deployments per player per game; choose Fighter or Bomber at deploy; destruction does not refund.  
  **Evidence:** Rulebook v14 pg. 5 (Deploying Aircraft).  
  **Date / owner:** 2026-10-19 / specs pass  
  **Files updated:** `GAME_RULES.md`, `ACCEPTANCE_TESTS.md`

- **ID:** R-07  
  **Decision:** Any available Cannon, Transport, or Anti-Air may attach to Tank or Truck. No active-type cap beyond physical inventory.  
  **Evidence:** Rulebook v14 pg. 5–7.  
  **Date / owner:** 2026-10-19 / specs pass  
  **Files updated:** `GAME_RULES.md`, `RULEBOOK_AUDIT.md`

- **ID:** R-08, M-04  
  **Decision:** Attacker deploys all 3 units first, then Defender; HQ counts as Backline for ground deployment; Attacker takes first turn.  
  **Evidence:** Rulebook v14 pg. 3 (Setup), pg. 5 (Deployment Rules).  
  **Date / owner:** 2026-10-19 / specs pass  
  **Files updated:** `GAME_RULES.md`, `MAP_SPEC.md`, `ACCEPTANCE_TESTS.md`

- **ID:** R-09, R-10  
  **Decision:** Hold = own Grunt/Captain on CP after Deploy; stars cumulative; no turn limit; no rulebook draw.  
  **Evidence:** Rulebook v14 pg. 2 and end-of-turn panel.  
  **Date / owner:** 2026-10-19 / specs pass  
  **Files updated:** `GAME_RULES.md`, `ACCEPTANCE_TESTS.md`

- **ID:** M-01  
  **Decision:** 9×7 matrix with the listed tile codes is canonical.  
  **Evidence:** Board artwork in rulebook v14 compared to `MAP_SPEC.md`.  
  **Date / owner:** 2026-10-19 / specs pass  
  **Files updated:** `MAP_SPEC.md`, `RULEBOOK_AUDIT.md`

- **ID:** M-03  
  **Decision:** Backline air spaces are only the three clouds on each player’s back edge. Flank clouds are not deployable.  
  **Evidence:** Explicit product decision (2026-10-19); grounded in “Backline air spaces” wording (pg. 5) and shaded Backline legend.  
  **Date / owner:** 2026-10-19 / user  
  **Files updated:** `MAP_SPEC.md`, `GAME_RULES.md`, `ACCEPTANCE_TESTS.md`

- **ID:** R-12  
  **Decision:** When the current action slot has no legal Move or Deploy of the required type, the player’s only option is Skip action. Skip is unavailable if a legal action of that type exists. Skip does not change slot type.  
  **Evidence:** Explicit product decision (2026-10-19); fills a gap left by rulebook v14.  
  **Date / owner:** 2026-10-19 / user  
  **Files updated:** `GAME_RULES.md`, `ACCEPTANCE_TESTS.md`, `RULEBOOK_AUDIT.md`

- **ID:** R-13  
  **Decision:** Initial setup is Backline-only (including the friendly HQ). The Transport-adjacent Grunt deployment exception applies only during normal Deploy actions, not before the first turn.  
  **Evidence:** Explicit product decision (2026-12-02); setup placement follows the Backline deployment rule.  
  **Date / owner:** 2026-12-02 / user  
  **Files updated:** `GAME_RULES.md`, `ACCEPTANCE_TESTS.md`, `AI_SPEC.md`, `RULEBOOK_AUDIT.md`

- **ID:** R-14  
  **Decision:** A Captain may move onto a friendly Grunt’s space when the drag moves that Grunt (or lets it attack) one space in the same direction. The Captain occupies the Grunt’s old space. If the Grunt is blocked, the Captain move is illegal.  
  **Evidence:** Explicit product decision (2026-12-02); extends the Captain drag rule (pg. 6).  
  **Date / owner:** 2026-12-02 / user  
  **Files updated:** `GAME_RULES.md`, `ACCEPTANCE_TESTS.md`

- **ID:** I-01, I-02, I-03  
  **Decision:** No spectators. Reconnect with a per-seat secret and full state snapshot. Rematch starts a new game in the same room. Rooms are in-memory only (restart ends games). No turn timer.  
  **Evidence:** Explicit product decision (2026-10-19) for v1 scope.  
  **Date / owner:** 2026-10-19 / user  
  **Files updated:** `OPEN_QUESTIONS.md`, `ARCHITECTURE.md`, `UI_SPEC.md`, `README.md`
