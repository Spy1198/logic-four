# Logic Four

**[Play it here](https://spy1198.github.io/logic-four/)** on a computer or a phone. No account needed.

![The board, with inputs above it and the gates of both players](docs/screenshot.png)

Four in a row with logic gates. Player 1 plays the digit 1 and player 2 plays the
digit 0. Your gate decides which digit falls.

It is plain HTML, CSS and JavaScript. There is no framework and no build step.
There are no libraries either.

I built this project with the help of Claude Code.

## How to play

1. Above the board are eight inputs. Every column uses the two next to it.
2. Pick one of your 3 gates and click a column. The gate combines its two inputs.
3. The answer is the disc that falls. A wrong gate drops your opponent's disc.
4. Four 1s in a row win for player 1 and four 0s win for player 2, whoever
   dropped the last disc.

After every turn, the two used inputs are replaced by the two above them, and two
new ones come in at the top. Each gate works once. After 6 turns, both players
get 3 new gates. You choose the time for a turn (5 to 60
seconds, or no limit) and the length of the match (1 game, or first to 2, 3 or 5).

You can play against the computer, with two players on one screen, or with a
friend online. For an online game, one player creates a room and sends the link
or the code to the other. The player who creates the room picks the time and the
match. You can enter a name and send short ready-made messages.

Keyboard: G goes to the next gate, and 1 to 7 play in a column.

## Run it

```
python3 -m http.server 8000
```

Then open http://localhost:8000. Opening `index.html` directly does not work,
because browsers only load JavaScript modules from a web server.

Run the tests with `node --test`. Run the measurements with
`node scripts/measure.js` (this takes a few minutes).

The game can be installed as an app: use "Install the app" in the start window,
or "Add to Home screen" in the browser menu. Playing the computer works offline.

After changing the game, run `node scripts/update-files.js`. It writes a new file
list into `sw.js`, so players get the new version. The tests fail if you forget.

## The files

| File | What it does |
|---|---|
| `js/random.js` | Random numbers from a seed |
| `js/gates.js` | The six gates, and dealing gates and inputs |
| `js/board.js` | Drops discs and finds four in a row |
| `js/game.js` | One turn: gate, disc, winner, next player |
| `js/computer.js` | The computer player |
| `js/rooms.js` | Room codes, shared with the server |
| `server/worker.js` | The server for online games |
| `js/online.js` | Online messages and their checks |
| `js/match.js` | Time for a turn, wins needed and the score |
| `js/sounds.js` | Short sounds, made in the browser |
| `js/draw.js` | Draws gates, inputs, discs and the board as SVG |
| `js/app.js` | Installing the game, and new versions |
| `sw.js` | Keeps a copy, so the game opens without internet |
| `js/main.js` | The game page: buttons, keys and messages |
| `js/gates-page.js` | The page with the truth tables |

## How the computer thinks

The computer uses minimax. It tries every gate on every column, then every answer
to that, up to a fixed number of turns. It picks the move that is best for it if
the opponent also plays as well as possible. When it stops looking, it guesses who
is ahead by counting lines of four that are still open.

Alpha-beta pruning skips moves that cannot change the answer. If one reply
already makes a move worse than a move it has found before, there is no need to
look at the other replies. The result is the same, with much less work.

The computer sees the same as you: the gates of this round and the two rows of
inputs. For gates and inputs that nobody knows yet, it expects that both players
can drop their own disc.

The easy level looks 2 turns ahead and plays 30% of its moves at random. Medium
looks 3 turns ahead with 10% random moves. Hard looks 5 turns ahead and never
plays at random. How often each level wins is in [results.md](results.md).

## Online games

- The messages go through a small server on Cloudflare Workers, in `server/`. It
  passes them on and stores nothing. Each browser checks every message itself.
- The first version connected the two browsers directly with PeerJS. That failed
  between a laptop and a phone: its free relay servers were gone.
- After a lost connection both sides try again for 90 seconds. The host has the
  full list of moves and sends it again, so both boards are the same.
- If the guest reloads the page, the game continues. If the host closes or
  reloads the page, the room is gone.

To run your own server, change the addresses in `server/worker.js` and
`js/online.js`, and run `npx wrangler deploy` in `server/`.

## Limits

- Starting helps: between equal computer players, the first player won 61% to 79%
  of the games. So the players take turns starting when you play again.
- In an online game each browser runs its own clock for its own turns. If a
  phone puts the page to sleep, that player's time does not run out.

## Licence

MIT, see [LICENSE](LICENSE).
