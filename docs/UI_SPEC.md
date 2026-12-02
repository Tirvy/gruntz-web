# UI Specification

## Screens
- **Home/lobby:** create room, join by code/link, start hotseat, play vs computer (Attacker or Defender) with a computer-opening selector (Adaptive recommended; Random variety; Captain Blitz, Control Sweep, Armored Push, Air Superiority), show connection and player-seat status. No spectator seats.
- **Online:** a seated human may add a computer opponent to an empty seat; the server plays that seat.
- **Game:** board, current player, remaining action slots, pattern choice (1M2D / 2M1D), reinforcements, attachment choices, Control Points, Victory Stars, event log, propose/accept draw, and game-over state. No turn timer. While the computer acts, show “Computer is thinking…” and disable human controls.
- **End state:** clear winner/draw result and rematch (same room, new game) / return-to-lobby action.

## Board interaction
- Render ground spaces, air spaces, and confirmed flight paths distinctly.
- Selecting a unit shows owner, type, movement, and attachment.
- Highlight only legal destinations derived from confirmed rules.
- Distinguish movement destinations from attack targets.
- Do not draw inferred aircraft links.
- Explain rejected moves where practical.
- Communicate Captain drag consequences only to the extent confirmed by the rules.

## Deployment
- Show only available units and source-confirmed attachment combinations.
- Highlight legal deployment spaces, including Transport-adjacent Grunt spaces during setup.
- During setup, allow a Grunt to deploy off the Backline when it is adjacent to a friendly Transport.
- Never permit direct deployment onto Control Points.
- Transport-based Grunt deployment must be adjacent to a friendly Transport and use a legal non-Control-Point ground space.

## Feedback and accessibility
- Display the three-action structure and Move-before-Deploy ordering.
- Show Control Point scoring and Victory Star changes at end of turn.
- HQ capture victory triggers only when a Captain enters enemy HQ.
- Disable gameplay after game over.
- Use text/icons as well as color for ownership and legal moves; provide keyboard focus, accessible labels, and responsive desktop/mobile layouts.
