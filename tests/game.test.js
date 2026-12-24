import test from "node:test";
import assert from "node:assert/strict";
import { allSettings, correctSettings, evaluate } from "../js/circuits.js";
import { createGame, takeTurn } from "../js/game.js";

const right = (game, column) => correctSettings(game.circuits[column])[0];
const wrong = (game, column) =>
  allSettings(game.circuits[column].inputCount).find(
    (setting) => evaluate(game.circuits[column], setting) === 0
  );

test("output 1 drops the disc and passes the turn", () => {
  const game = createGame(1);
  const result = takeTurn(game, 3, right(game, 3));
  assert.equal(result.success, true);
  assert.equal(result.row, 0);
  assert.deepEqual(game.board[3], [1]);
  assert.equal(game.player, 2);
});

test("output 0 loses the turn and drops nothing", () => {
  const game = createGame(1);
  const result = takeTurn(game, 3, wrong(game, 3));
  assert.equal(result.success, false);
  assert.equal(result.row, null);
  assert.deepEqual(game.board[3], []);
  assert.equal(game.player, 2);
});

test("the tried column gets a new circuit, the others keep theirs", () => {
  for (const choose of [right, wrong]) {
    const game = createGame(7);
    const before = [...game.circuits];
    takeTurn(game, 2, choose(game, 2));
    game.circuits.forEach((circuit, column) => {
      if (column === 2) assert.notEqual(circuit, before[column]);
      else assert.equal(circuit, before[column]);
    });
  }
});

test("four in a row ends the game", () => {
  const game = createGame(3);
  for (const column of [0, 1, 0, 1, 0, 1, 0]) {
    takeTurn(game, column, right(game, column));
  }
  assert.equal(game.winner, 1);
  assert.equal(game.isOver, true);
  assert.equal(game.winningCells.length, 4);
  assert.throws(() => takeTurn(game, 2, right(game, 2)), /over/);
});

test("a full board without four in a row is a draw", () => {
  const game = createGame(4);
  // Filling the columns in this order never makes four in a row.
  const order = [0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1,
    2, 3, 2, 3, 3, 2, 3, 2, 2, 3, 2, 3,
    4, 5, 4, 5, 5, 4, 5, 4, 4, 5, 4, 5,
    6, 6, 6, 6, 6, 6];
  for (const column of order) takeTurn(game, column, right(game, column));
  assert.equal(game.isOver, true);
  assert.equal(game.winner, null);
});
