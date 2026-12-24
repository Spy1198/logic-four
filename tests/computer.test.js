import test from "node:test";
import assert from "node:assert/strict";
import { createBoard, drop } from "../js/board.js";
import { evaluate, generateCircuit } from "../js/circuits.js";
import { createGame, digitOf, otherPlayer, takeTurn } from "../js/game.js";
import { LEVELS, chooseColumn, chooseInputs, searchBestMove } from "../js/computer.js";
import { createRandom, randomInt } from "../js/random.js";

// Drops discs in turn: player 1 first, then player 2, and so on.
function boardAfter(columns) {
  const board = createBoard();
  columns.forEach((column, turn) => drop(board, column, 1 + (turn % 2)));
  return board;
}

for (const level of Object.keys(LEVELS)) {
  test(`${level} takes a win in one move`, () => {
    // Upright: player 1 has three in column 0.
    assert.equal(chooseColumn(boardAfter([0, 1, 0, 1, 0, 2]), 1, level), 0);
    // Flat: player 1 has columns 0, 1 and 2 on the bottom row.
    assert.equal(chooseColumn(boardAfter([0, 0, 1, 1, 2, 2]), 1, level), 3);
  });

  test(`${level} blocks a loss in one move`, () => {
    assert.equal(chooseColumn(boardAfter([0, 1, 0, 1, 0]), 2, level), 0);
    assert.equal(chooseColumn(boardAfter([0, 0, 1, 1, 2]), 2, level), 3);
  });

  test(`${level} prefers its own win to a block`, () => {
    // Both players have three in a column. Player 1 is to move.
    assert.equal(chooseColumn(boardAfter([5, 1, 5, 1, 5, 1]), 1, level), 5);
  });

  test(`${level} aims for its own digit and misses as often as its setting says`, () => {
    const random = createRandom(11);
    const circuit = generateCircuit(random, "centre");
    for (const player of [1, 2]) {
      let mistakes = 0;
      for (let i = 0; i < 5000; i++) {
        const inputs = chooseInputs(circuit, player, level, random);
        if (evaluate(circuit, inputs) !== digitOf(player)) mistakes++;
      }
      assert.ok(Math.abs(mistakes / 5000 - LEVELS[level].mistakeRate) < 0.03);
    }
  });
}

test("alpha-beta picks the same move as plain minimax, with fewer positions", () => {
  const random = createRandom(99);
  for (let i = 0; i < 25; i++) {
    const board = createBoard();
    for (let turn = 0; turn < 10; turn++) {
      const column = randomInt(random, 0, 6);
      if (board[column].length < 6) drop(board, column, 1 + (turn % 2));
    }
    const plain = searchBestMove(board, 1, 4, false);
    const pruned = searchBestMove(board, 1, 4, true);
    assert.equal(pruned.column, plain.column);
    assert.equal(pruned.score, plain.score);
    assert.ok(pruned.positions < plain.positions);
  }
});

test("neither digit has an advantage: swapping who starts mirrors the game", () => {
  function playEasyGame(seed, starter) {
    const game = createGame(seed, starter);
    while (!game.isOver) {
      const column = chooseColumn(game.board, game.player, "easy");
      const circuit = game.circuits[column];
      takeTurn(game, column, chooseInputs(circuit, game.player, "easy", game.random));
    }
    return game;
  }
  for (let seed = 1; seed <= 20; seed++) {
    const first = playEasyGame(seed, 1);
    const second = playEasyGame(seed, 2);
    assert.deepEqual(second.board, first.board.map((discs) => discs.map(otherPlayer)));
  }
});

test("the search leaves the board as it found it", () => {
  const board = boardAfter([3, 3, 2, 4]);
  const before = structuredClone(board);
  searchBestMove(board, 1, 5);
  assert.deepEqual(board, before);
});

test("hard answers in under 1 second", () => {
  for (const moves of [[], [3], [3, 3, 2, 4], [3, 3, 3, 2, 4, 2, 1, 5]]) {
    const start = performance.now();
    chooseColumn(boardAfter(moves), 1 + (moves.length % 2), "hard");
    assert.ok(performance.now() - start < 1000);
  }
});
