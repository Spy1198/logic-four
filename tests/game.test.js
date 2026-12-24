import test from "node:test";
import assert from "node:assert/strict";
import { createGame, takeTurn } from "../js/game.js";
import { playDigit as play } from "./helpers.js";

test("the output is the disc, whoever's turn it is", () => {
  const game = createGame(1);
  assert.equal(play(game, 3, 1).owner, 1); // player 1 drops a 1
  assert.equal(play(game, 3, 0).owner, 2); // player 2 drops a 0
  assert.equal(play(game, 3, 0).owner, 2); // player 1 drops a 0
  assert.equal(play(game, 3, 1).owner, 1); // player 2 drops a 1
  assert.deepEqual(game.board[3], [1, 2, 2, 1]);
});

test("the turn always passes to the other player", () => {
  const game = createGame(1);
  play(game, 3, 0);
  assert.equal(game.player, 2);
  play(game, 3, 1);
  assert.equal(game.player, 1);
});

test("the result says what happened", () => {
  const game = createGame(2);
  const result = play(game, 5, 0);
  assert.equal(result.player, 1);
  assert.equal(result.owner, 2);
  assert.equal(result.output, 0);
  assert.equal(result.row, 0);
});

test("the gate combines the two inputs above its column", () => {
  const game = createGame(7);
  game.inputs = [0, 1, 1, 0, 0, 1, 0, 1];
  game.hands[1][2].type = "XOR";
  game.hands[2][0].type = "AND";
  const first = takeTurn(game, 2, 4); // 0 XOR 1
  assert.deepEqual([first.type, first.inputs, first.output], ["XOR", [0, 1], 1]);
  const second = takeTurn(game, 0, 1); // 1 AND 1
  assert.deepEqual([second.type, second.inputs, second.output], ["AND", [1, 1], 1]);
});

test("a gate can be used once, in any order", () => {
  const game = createGame(7);
  takeTurn(game, 1, 0);
  takeTurn(game, 0, 1);
  assert.throws(() => takeTurn(game, 1, 2), /used/);
});

test("the two used inputs are replaced by the ones above them", () => {
  const game = createGame(7);
  game.inputs = [0, 0, 1, 0, 0, 1, 1, 1];
  game.nextInputs = [1, 1, 0, 1, 1, 0, 0, 0];
  const result = takeTurn(game, 0, 0);
  assert.deepEqual(game.inputs, [1, 1, 1, 0, 0, 1, 1, 1]);
  assert.deepEqual(game.nextInputs.slice(2), [0, 1, 1, 0, 0, 0]);
  assert.ok(game.nextInputs.every((input) => input === 0 || input === 1));
  // The page still needs to show how it was.
  assert.deepEqual(result.before.inputs, [0, 0, 1, 0, 0, 1, 1, 1]);
  assert.deepEqual(result.before.nextInputs, [1, 1, 0, 1, 1, 0, 0, 0]);
});

test("after 6 turns both players get new gates", () => {
  const game = createGame(7);
  const { hands } = game;
  const over = [0, 1, 2, 4, 5, 6].map((column, turn) =>
    takeTurn(game, Math.floor(turn / 2), column).isRoundOver);
  assert.deepEqual(over, [false, false, false, false, false, true]);
  assert.notEqual(game.hands, hands);
  assert.ok([...game.hands[1], ...game.hands[2]].every((gate) => !gate.used));
});

test("four 1s in a row win for player 1", () => {
  const game = createGame(3);
  // Player 1 fills column 0 with 1s, player 2 fills column 1 with 0s.
  for (const digit of [1, 0, 1, 0, 1, 0, 1]) play(game, 1 - digit, digit);
  assert.equal(game.winner, 1);
  assert.equal(game.isOver, true);
  assert.equal(game.winningCells.length, 4);
  assert.throws(() => play(game, 2, 1), /over/);
});

test("a player can lose by dropping the opponent's last disc", () => {
  const game = createGame(3);
  // Player 1 gets three 1s in column 0, then player 2 drops the fourth.
  for (const [column, digit] of [[0, 1], [1, 0], [0, 1], [2, 0], [0, 1]]) {
    play(game, column, digit);
  }
  const result = play(game, 0, 1);
  assert.equal(result.player, 2);
  assert.equal(game.winner, 1);
});

test("four 0s in a row win for player 2, also when player 1 drops the last", () => {
  const game = createGame(3);
  for (let i = 0; i < 4; i++) play(game, 0, 0);
  assert.equal(game.winner, 2);
  const other = createGame(3);
  for (const [column, digit] of [[6, 1], [0, 0], [0, 0], [0, 0]]) play(other, column, digit);
  const result = play(other, 0, 0);
  assert.equal(result.player, 1);
  assert.equal(other.winner, 2);
});

test("a full board without four in a row is a draw", () => {
  const game = createGame(4);
  // Filling the columns in this order never makes four in a row.
  const order = [0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1,
    2, 3, 2, 3, 3, 2, 3, 2, 2, 3, 2, 3,
    4, 5, 4, 5, 5, 4, 5, 4, 4, 5, 4, 5,
    6, 6, 6, 6, 6, 6];
  order.forEach((column, turn) => play(game, column, turn % 2 === 0 ? 1 : 0));
  assert.equal(game.isOver, true);
  assert.equal(game.winner, null);
});
