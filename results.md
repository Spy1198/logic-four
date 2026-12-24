# Results

Made by `node scripts/measure.js`. Do not edit by hand.
100 games for each row, on Intel(R) Xeon(R) Processor @ 2.80GHz with Node v22.23.5.

## Level against level

The levels swap places every game.

| Match | First wins | Second wins | Draws | Average turns |
|---|---|---|---|---|
| easy vs medium | 21.0% | 79.0% | 0.0% | 13.5 |
| easy vs hard | 6.0% | 94.0% | 0.0% | 13.8 |
| medium vs hard | 21.0% | 79.0% | 0.0% | 13.5 |

## Is it fair?

Both players on the same level. Player 1 plays the digit 1 and starts.

| Level | Player 1 wins | Player 2 wins | Draws |
|---|---|---|---|
| easy | 61.0% | 39.0% | 0.0% |
| medium | 63.0% | 37.0% | 0.0% |
| hard | 79.0% | 21.0% | 0.0% |

A player had no gate for their own digit on any open column in 42 of 1,384 turns (3.0%), medium against medium.

## Search

40 positions from real games. "Positions" is the average number of boards the search looked at.

| Level | Turns ahead | Positions, plain minimax | Positions, alpha-beta | Slowest move |
|---|---|---|---|---|
| easy | 2 | 203 | 73 | 3 ms |
| medium | 3 | 2,392 | 411 | 15 ms |
| hard | 5 | not measured | 5,403 | 349 ms |
