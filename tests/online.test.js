import test from "node:test";
import assert from "node:assert/strict";
import { settingsFor } from "../js/circuits.js";
import { createGame, digitOf, takeTurn } from "../js/game.js";
import { cleanCode, gameFromStart, isValidMove, makeCode } from "../js/online.js";

// A move that is correct for the player whose turn it is.
function goodMove(game, column) {
  const inputs = settingsFor(game.circuits[column], digitOf(game.player))[0];
  return { type: "move", turn: game.turn, column, inputs };
}

test("a good move is accepted", () => {
  const game = createGame(1);
  assert.equal(isValidMove(game, goodMove(game, 3), 1), true);
});

test("bad moves are ignored", () => {
  const game = createGame(1); // player 1 starts, column 0 has 2 inputs
  const good = goodMove(game, 0);
  const bad = {
    "wrong turn number": { ...good, turn: 1 },
    "no turn number": { ...good, turn: undefined },
    "column too high": { ...good, column: 7 },
    "column below zero": { ...good, column: -1 },
    "column is text": { ...good, column: "0" },
    "column is a fraction": { ...good, column: 0.5 },
    "too few inputs": { ...good, inputs: [1] },
    "too many inputs": { ...good, inputs: [1, 0, 1] },
    "input is 2": { ...good, inputs: [1, 2] },
    "input is text": { ...good, inputs: ["1", "0"] },
    "input is true": { ...good, inputs: [true, false] },
    "inputs is not a list": { ...good, inputs: "10" },
    "no inputs": { ...good, inputs: undefined },
    "nothing": null,
    "just a number": 5,
  };
  for (const [name, move] of Object.entries(bad)) {
    assert.equal(isValidMove(game, move, 1), false, name);
  }
});

test("a move from the player who is not on turn is ignored", () => {
  const game = createGame(1);
  assert.equal(isValidMove(game, goodMove(game, 3), 2), false);
});

test("a move sent twice is only accepted once", () => {
  const game = createGame(1);
  const move = goodMove(game, 3);
  takeTurn(game, move.column, move.inputs);
  assert.equal(isValidMove(game, move, 1), false);
  assert.equal(isValidMove(game, move, 2), false);
});

test("a move in a full column is ignored", () => {
  const game = createGame(1);
  // 1 0 0 1 1 0 from the bottom up: full, and nobody wins.
  for (const digit of [1, 0, 0, 1, 1, 0]) {
    takeTurn(game, 0, settingsFor(game.circuits[0], digit)[0]);
  }
  assert.equal(isValidMove(game, goodMove(game, 0), 1), false);
  assert.equal(isValidMove(game, goodMove(game, 1), 1), true);
});

test("no move is accepted after the game is over", () => {
  const game = createGame(1);
  for (let i = 0; i < 4; i++) {
    takeTurn(game, 0, settingsFor(game.circuits[0], 1)[0]);
  }
  assert.equal(game.isOver, true);
  assert.equal(isValidMove(game, goodMove(game, 1), game.player), false);
});

test("the same seed and moves give the same game on both sides", () => {
  for (const starter of [1, 2]) {
    const host = createGame(1234, starter);
    assert.equal(host.player, starter);
    const moves = [];
    for (const column of [3, 3, 2, 5, 6, 0]) {
      const move = goodMove(host, column);
      moves.push(move);
      takeTurn(host, move.column, move.inputs);
    }
    const guest = gameFromStart({ type: "start", seed: 1234, starter, moves }).game;
    assert.deepEqual(guest.board, host.board);
    assert.deepEqual(guest.circuits, host.circuits);
    assert.equal(guest.player, host.player);
  }
});

test("a bad start message is refused", () => {
  const good = { type: "start", seed: 5, starter: 1, moves: [] };
  assert.ok(gameFromStart(good));
  assert.equal(gameFromStart({ ...good, seed: "5" }), null);
  assert.equal(gameFromStart({ ...good, starter: 3 }), null);
  assert.equal(gameFromStart({ ...good, moves: null }), null);
  assert.equal(gameFromStart({ ...good, moves: [{ turn: 0, column: 9, inputs: [] }] }), null);
});

test("room codes survive typing in small letters with spaces", () => {
  const code = makeCode();
  assert.equal(cleanCode(` ${code.toLowerCase()} `), code);
  assert.equal(cleanCode("ABC"), null);
  assert.equal(cleanCode("ABCD0"), null); // 0 is never used
  assert.equal(cleanCode(""), null);
});
