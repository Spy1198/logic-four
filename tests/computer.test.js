import test from "node:test";
import assert from "node:assert/strict";
import { canDrop, drop, findWin } from "../js/board.js";
import { LEVELS, chooseMove, searchBestMove } from "../js/computer.js";
import { createGame, ownerOf, takeTurn } from "../js/game.js";
import { createRandom, randomInt } from "../js/random.js";

// A game with these discs already on the board. columns[i] is played by
// player 1, 2, 1, 2 and so on. All inputs and gates can be set.
function gameWith(columns, { inputs, gates, player = 1 }) {
  const game = createGame(1);
  columns.forEach((column, turn) => drop(game.board, column, 1 + (turn % 2)));
  game.inputs = inputs;
  game.player = player;
  for (const side of [1, 2]) game.hands[side] = gates.map((type) => ({ type, used: false }));
  return game;
}
const best = (game, level) => searchBestMove(game, LEVELS[level].depth);
const ownerOfMove = (game, { place, column }) =>
  ownerOf(game.hands[game.player][place].type, game.inputs, column);

for (const level of Object.keys(LEVELS)) {
  test(`${level} takes a win with the one gate that gives its digit`, () => {
    // Player 1 has three in column 0, where both inputs are 1.
    const game = gameWith([0, 1, 0, 1, 0, 2],
      { inputs: [1, 1, 0, 0, 1, 0, 1, 0], gates: ["NAND", "AND", "XOR"] });
    const move = best(game, level);
    assert.deepEqual([move.place, move.column], [1, 0]);
  });

  test(`${level} blocks a loss, and never drops the losing disc itself`, () => {
    // Player 1 has three in column 0. Player 2 needs a 0 there.
    const game = gameWith([0, 1, 0, 1, 0],
      { inputs: [1, 0, 0, 1, 1, 0, 1, 0], gates: ["OR", "XOR", "AND"], player: 2 });
    const move = best(game, level);
    assert.deepEqual([move.place, move.column], [2, 0]);
  });

  test(`${level} plays only allowed moves until the end`, () => {
    for (let seed = 1; seed <= 5; seed++) {
      const game = createGame(seed);
      while (!game.isOver) {
        const { place, column } = chooseMove(game, level);
        takeTurn(game, place, column); // throws if it is not allowed
      }
    }
  });
}

test("the computer sees which inputs move down", () => {
  // Player 2 has three in column 0, and all gates are AND. Column 0 gives a 1
  // now, but playing column 1 brings a 0 down next to it, and player 2 wins.
  const game = gameWith([1, 0, 2, 0, 5, 0], { inputs: [1, 1, 1, 1, 1, 1, 1, 1], gates: ["AND", "AND", "AND"] });
  game.nextInputs = [1, 0, 1, 1, 1, 1, 1, 1];
  const after = structuredClone({ ...game, random: null });
  after.random = game.random;
  takeTurn(after, 0, 1);
  after.hands[2].forEach((gate, place) => { gate.used = place > 0; });
  const answer = searchBestMove(after, 1);
  assert.deepEqual([after.inputs[1], answer.column], [0, 0]);
  assert.notEqual(searchBestMove(game, 2).column, 1);
});

// A game after some random moves, where nobody has won.
function randomGame(seed, turns) {
  const random = createRandom(seed);
  const game = createGame(seed);
  while (game.turn < turns && !game.isOver) {
    const place = randomInt(random, 0, 2);
    const column = randomInt(random, 0, 6);
    if (game.hands[game.player][place].used || !canDrop(game.board, column)) continue;
    takeTurn(game, place, column);
  }
  return game;
}

test("alpha-beta picks the same move as plain minimax, with fewer positions", () => {
  for (let seed = 1; seed <= 20; seed++) {
    const game = randomGame(seed, seed % 8);
    if (game.isOver) continue;
    const plain = searchBestMove(game, 3, false);
    const pruned = searchBestMove(game, 3, true);
    assert.deepEqual([pruned.place, pruned.column, pruned.score], [plain.place, plain.column, plain.score]);
    assert.ok(pruned.positions < plain.positions);
  }
});

test("a win that is there is always found", () => {
  let wins = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const game = randomGame(seed, 14);
    if (game.isOver) continue;
    const canWin = [0, 1, 2].some((place) => !game.hands[game.player][place].used &&
      [0, 1, 2, 3, 4, 5, 6].some((column) => {
        if (!canDrop(game.board, column)) return false;
        const owner = ownerOfMove(game, { place, column });
        drop(game.board, column, owner);
        const isWin = owner === game.player && findWin(game.board, column) !== null;
        game.board[column].pop();
        return isWin;
      }));
    if (!canWin) continue;
    wins++;
    const { player } = game;
    const { place, column } = best(game, "medium");
    takeTurn(game, place, column);
    assert.equal(game.winner, player);
  }
  assert.ok(wins > 20);
});

test("the search leaves the game as it found it", () => {
  const game = randomGame(4, 5);
  const before = structuredClone({ ...game, random: null });
  searchBestMove(game, 4);
  assert.deepEqual({ ...game, random: null }, before);
});

test("hard answers in under 1.5 seconds", () => {
  for (let seed = 1; seed <= 12; seed++) {
    const game = randomGame(seed, seed);
    if (game.isOver) continue;
    const begin = performance.now();
    chooseMove(game, "hard");
    assert.ok(performance.now() - begin < 1500);
  }
});
