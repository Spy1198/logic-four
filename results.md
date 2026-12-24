# Results

Made by `node scripts/measure.js`. Do not edit by hand.

## The levels

| Level | Looks ahead | Circuits wrong on purpose |
|---|---|---|
| easy | 2 discs | 40.0% |
| medium | 4 discs | 20.0% |
| hard | 6 discs | 5.0% |

## Level against level

200 seeded games for each pair. Player 1 starts, and the levels swap places
every game. Every turn drops one disc, so turns and discs are the same number.

| Match | Games | Wins of the first | Wins of the second | Draws | Average turns |
|---|---|---|---|---|---|
| easy vs medium | 200 | 32 (16.0%) | 168 (84.0%) | 0 | 13.1 |
| easy vs hard | 200 | 4 (2.0%) | 196 (98.0%) | 0 | 11.2 |
| medium vs hard | 200 | 28 (14.0%) | 169 (84.5%) | 3 | 19.6 |

## Player 1 against player 2 at equal skill

Both players use the same level, and player 1 (digit 1) always starts.
This shows the effect of starting, not of the digit: the computer misses equally
often for a 1 and for a 0, so if player 2 starts, the same games are played with
the digits swapped. A test checks this.

| Level | Games | Player 1 wins | Player 2 wins | Draws |
|---|---|---|---|---|
| easy | 200 | 117 (58.5%) | 83 (41.5%) | 0 |
| medium | 200 | 108 (54.0%) | 90 (45.0%) | 2 |
| hard | 200 | 148 (74.0%) | 50 (25.0%) | 2 |

## Positions visited, with and without alpha-beta

Average for one move, over 100 seeded boards with 0 to 12 random discs.

| Level | Depth | Plain minimax | With alpha-beta | Saved | Same move |
|---|---|---|---|---|---|
| easy | 2 | 56 | 27 | 51.3% | 100 of 100 |
| medium | 4 | 2,704 | 354 | 86.9% | 100 of 100 |
| hard | 6 | 126,310 | 4,041 | 96.8% | 100 of 100 |

## Slowest single move

Over the same boards. These times change from run to run.
Measured with Node v26.15.1 on AMD Ryzen 7 5800H with Radeon Graphics.

| Level | Plain minimax | With alpha-beta |
|---|---|---|
| easy | 1 ms | 1 ms |
| medium | 26 ms | 5 ms |
| hard | 1258 ms | 102 ms |
