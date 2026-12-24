# Results

Made by `node scripts/measure.js`. Do not edit by hand.
100 games for each row, on Intel(R) Xeon(R) Processor @ 2.80GHz with Node v22.23.5.

## Level against level

The levels swap places every game.

| Match | First wins | Second wins | Draws | Average turns |
|---|---|---|---|---|
| easy vs medium | 28.0% | 72.0% | 0.0% | 14.7 |
| easy vs hard | 6.0% | 94.0% | 0.0% | 14.8 |
| medium vs hard | 18.0% | 82.0% | 0.0% | 14.4 |

## Is it fair?

Both players on the same level. Player 1 plays the digit 1 and starts.

| Level | Player 1 wins | Player 2 wins | Draws |
|---|---|---|---|
| easy | 62.0% | 38.0% | 0.0% |
| medium | 74.0% | 26.0% | 0.0% |
| hard | 75.0% | 25.0% | 0.0% |

A player had no gate for their own digit on any open column in 17 of 1,369 turns (1.2%), medium against medium.

## Search

40 positions from real games. "Positions" is the average number of boards the search looked at.

| Level | Turns ahead | Positions, plain minimax | Positions, alpha-beta | Slowest move |
|---|---|---|---|---|
| easy | 2 | 192 | 76 | 4 ms |
| medium | 3 | 2,230 | 444 | 21 ms |
| hard | 5 | not measured | 7,515 | 840 ms |
