import test from "node:test";
import assert from "node:assert/strict";
import { createGame, takeTurn } from "../js/game.js";
import { createMatch } from "../js/match.js";
import { cleanName, gameFromStart, isValidMove } from "../js/online.js";
import { cleanCode, makeCode } from "../js/rooms.js";
import { forceMove } from "./helpers.js";

const goodMove = (game, column) => ({
  type: "move", turn: game.turn, column,
  place: game.hands[game.player].findIndex((gate) => !gate.used),
});

const play = (game, move) => takeTurn(game, move.place, move.column);

test("a good move is accepted", () => {
  const game = createGame(1);
  assert.equal(isValidMove(game, goodMove(game, 3), 1), true);
});

test("bad moves are ignored", () => {
  const game = createGame(1); // player 1 starts
  game.hands[1][1].used = true;
  const good = goodMove(game, 0);
  assert.equal(isValidMove(game, good, 1), true);
  const bad = {
    "wrong turn number": { ...good, turn: 1 },
    "no turn number": { ...good, turn: undefined },
    "column too high": { ...good, column: 7 },
    "column below zero": { ...good, column: -1 },
    "column is text": { ...good, column: "0" },
    "column is a fraction": { ...good, column: 0.5 },
    "gate too high": { ...good, place: 3 },
    "gate below zero": { ...good, place: -1 },
    "gate is text": { ...good, place: "0" },
    "gate is the name of something else": { ...good, place: "length" },
    "no gate": { ...good, place: undefined },
    "used gate": { ...good, place: 1 },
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
  play(game, move);
  assert.equal(isValidMove(game, move, 1), false);
  assert.equal(isValidMove(game, move, 2), false);
});

test("a move in a full column is ignored", () => {
  const game = createGame(1);
  // 1 0 0 1 1 0 from the bottom up: full, and nobody wins.
  for (const digit of [1, 0, 0, 1, 1, 0]) {
    play(game, forceMove(game, 0, digit));
  }
  assert.equal(isValidMove(game, goodMove(game, 0), 1), false);
  assert.equal(isValidMove(game, goodMove(game, 1), 1), true);
});

test("no move is accepted after the game is over", () => {
  const game = createGame(1);
  for (let i = 0; i < 4; i++) {
    play(game, forceMove(game, 0, 1));
  }
  assert.equal(game.isOver, true);
  assert.equal(isValidMove(game, goodMove(game, 1), game.player), false);
});

test("the same seed and moves give the same game on both sides", () => {
  for (const starter of [1, 2]) {
    const host = createGame(1234, starter);
    assert.equal(host.player, starter);
    const moves = [];
    for (const column of [0, 2, 4, 6, 1, 3, 5, 0]) {
      if (host.isOver) break;
      const move = goodMove(host, column);
      moves.push(move);
      play(host, move);
    }
    const guest = gameFromStart({ type: "start", seed: 1234, starter, moves, match: createMatch(20, 1) }).game;
    assert.deepEqual(guest.board, host.board);
    assert.deepEqual(guest.hands, host.hands);
    assert.deepEqual(guest.inputs, host.inputs);
    assert.equal(guest.player, host.player);
  }
});

test("a bad start message is refused", () => {
  const good = { type: "start", seed: 5, starter: 1, moves: [], match: createMatch(20, 3) };
  assert.ok(gameFromStart(good));
  assert.equal(gameFromStart({ ...good, seed: "5" }), null);
  assert.equal(gameFromStart({ ...good, starter: 3 }), null);
  assert.equal(gameFromStart({ ...good, moves: null }), null);
  assert.equal(gameFromStart({ ...good, match: undefined }), null);
  assert.equal(gameFromStart({ ...good, moves: [{ turn: 0, place: 0, column: 9 }] }), null);
});

test("room codes survive typing in small letters with spaces", () => {
  const code = makeCode();
  assert.equal(cleanCode(` ${code.toLowerCase()} `), code);
  assert.equal(cleanCode("ABC"), null);
  assert.equal(cleanCode("ABCD0"), null); // 0 is never used
  assert.equal(cleanCode(""), null);
});

test("names are cut and cleaned", () => {
  assert.equal(cleanName("  Sam   B "), "Sam B");
  assert.equal(cleanName("a".repeat(50)).length, 12);
  assert.equal(cleanName({ evil: true }), "");
});
