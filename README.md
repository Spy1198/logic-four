# Logic Four

A browser game that mixes four in a row with logic gates. Player 1 plays the
digit 1 and player 2 plays the digit 0. Every column has a small logic circuit,
and the output of that circuit is the disc that falls.

It is plain HTML, CSS and JavaScript. There is no framework and no build step.
The only library is PeerJS, used for online games and saved in `vendor/`.

I built this project with the help of Claude Code.

## How to play

1. Pick a column. Its circuit appears on the screen.
2. Set the inputs to 0 or 1 so that the output is your digit.
3. Press Drop. The output is the disc that falls, so a wrong answer drops your
   opponent's disc. Then every wire shows its 0 or 1.
4. Four 1s in a row win for player 1 and four 0s win for player 2, whoever
   dropped the last disc.

The outer columns (1, 2, 6, 7) have 2 inputs, columns 3 and 5 have 3 inputs, and
the centre column has 4. After each turn the column gets a new circuit.

You can play against the computer, with two players on one screen, or with a
friend online. For an online game, one player creates a room and sends the link
or the code to the other.

Keyboard: 1 to 7 or the arrow keys pick a column, A to D flip an input, and
Enter drops.

## Run it

```
python3 -m http.server 8000
```

Then open http://localhost:8000. Opening `index.html` directly does not work,
because browsers only load JavaScript modules from a web server.

Run the tests with `node --test`. Run the measurements with
`node scripts/measure.js` (this takes several minutes).

## The files

| File | What it does |
|---|---|
| `js/random.js` | Random numbers from a seed |
| `js/circuits.js` | Evaluates and generates circuits |
| `js/board.js` | Drops discs and finds four in a row |
| `js/game.js` | One turn: circuit, disc, winner, next player |
| `js/computer.js` | The computer player |
| `js/online.js` | Online messages and their checks |
| `js/draw.js` | Draws circuits, discs and the board as SVG |
| `js/main.js` | The game page: buttons, keys and messages |
| `js/gates-page.js` | The page with the truth tables |

## How the circuits are made

The generator starts with the inputs as loose wires. It joins two neighbouring
wires with a random gate until one wire is left, and adds a few NOT gates on the
way. Then it tries every setting. If a 1 or a 0 comes out of fewer than a quarter
of the settings, or if an input never matters, it throws the circuit away and
tries again.

## How the computer thinks

The computer uses minimax. It tries a move, then every answer to it, then every
answer to that, up to a fixed number of discs. It picks the move that is best for
it if the opponent also plays as well as possible. When it stops looking, it
guesses who is ahead by counting lines of four that are still open.

Alpha-beta pruning skips moves that cannot change the answer. If one reply
already makes a move worse than a move it has found before, there is no need to
look at the other replies. The result is the same, with much less work.

The computer could solve every circuit, so each level gets some wrong on purpose:

| Level | Looks ahead | Circuits wrong on purpose |
|---|---|---|
| easy | 2 discs | 40.0% |
| medium | 4 discs | 20.0% |
| hard | 6 discs | 5.0% |

## Results

These tables come from `scripts/measure.js`. The full output is in
[results.md](results.md).

The levels against each other. They swap places every game:

| Match | Games | Wins of the first | Wins of the second | Draws | Average turns |
|---|---|---|---|---|---|
| easy vs medium | 200 | 32 (16.0%) | 168 (84.0%) | 0 | 13.1 |
| easy vs hard | 200 | 4 (2.0%) | 196 (98.0%) | 0 | 11.2 |
| medium vs hard | 200 | 28 (14.0%) | 169 (84.5%) | 3 | 19.6 |

Two computers of the same level. Player 1 always starts, so this shows how much
starting helps. It does not show that one digit is better than the other:

| Level | Games | Player 1 wins | Player 2 wins | Draws |
|---|---|---|---|---|
| easy | 200 | 117 (58.5%) | 83 (41.5%) | 0 |
| medium | 200 | 108 (54.0%) | 90 (45.0%) | 2 |
| hard | 200 | 148 (74.0%) | 50 (25.0%) | 2 |

Positions visited for one move, with and without alpha-beta:

| Level | Depth | Plain minimax | With alpha-beta | Saved | Same move |
|---|---|---|---|---|---|
| easy | 2 | 56 | 27 | 51.3% | 100 of 100 |
| medium | 4 | 2,704 | 354 | 86.9% | 100 of 100 |
| hard | 6 | 126,310 | 4,041 | 96.8% | 100 of 100 |

The slowest single move. This depends on the computer it runs on:

| Level | Plain minimax | With alpha-beta |
|---|---|---|
| easy | 1 ms | 1 ms |
| medium | 26 ms | 5 ms |
| hard | 1258 ms | 102 ms |

## Online games

- The two browsers connect directly to each other, so the players can see each
  other's IP address. Only play with people you trust with that.
- Some networks, for example at schools or companies, block direct connections.
  Then an online game may not work.
- There is no server of our own. PeerJS's free public server helps the players
  find each other, so new games cannot start if it is down. PeerJS also uses a
  Google server to find a route, and it can try its own public relay servers
  when a direct route fails.
- If the guest reloads the page, the game continues. If the host closes or
  reloads the page, the room is gone.

## Limits

- The computer plans as if nobody ever gets a circuit wrong. It does not prepare
  for its own mistakes, or hope for yours.
- It never drops the opponent's digit as a trick, even when that would help.
- Each wire goes to only one gate, so there are no circuits with split wires.
- There is no clock, so a player can take as long as they want to work out a
  circuit.

## Licence

MIT, see [LICENSE](LICENSE). PeerJS has its own MIT licence in
`vendor/peerjs/LICENSE`.
