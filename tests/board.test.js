import test from "node:test";
import assert from "node:assert/strict";
import {
  COLUMNS, LINES, ROWS, canDrop, createBoard, drop, findWin, isFull, undo,
} from "../js/board.js";

// Builds a board from a picture. "." is empty, the top row comes first.
function boardFrom(picture) {
  const board = createBoard();
  for (const line of [...picture].reverse()) {
    [...line].forEach((cell, column) => {
      if (cell !== ".") board[column].push(Number(cell));
    });
  }
  return board;
}

test("discs stack from the bottom", () => {
  const board = createBoard();
  assert.equal(drop(board, 3, 1), 0);
  assert.equal(drop(board, 3, 2), 1);
  assert.deepEqual(board[3], [1, 2]);
});

test("undo takes the last disc away", () => {
  const board = createBoard();
  drop(board, 3, 1);
  drop(board, 3, 2);
  undo(board, 3);
  assert.deepEqual(board[3], [1]);
});

test("a full column refuses more discs", () => {
  const board = createBoard();
  for (let i = 0; i < ROWS; i++) drop(board, 0, 1 + (i % 2));
  assert.equal(canDrop(board, 0), false);
  assert.equal(canDrop(board, 1), true);
  assert.throws(() => drop(board, 0, 1), /full/);
});

test("a horizontal line wins", () => {
  const board = boardFrom(["1111..."]);
  assert.deepEqual(findWin(board, 0), [[0, 0], [1, 0], [2, 0], [3, 0]]);
  assert.ok(findWin(board, 2), "also when the last disc is in the middle");
});

test("a vertical line wins", () => {
  const board = boardFrom(["2......", "2......", "2......", "2......"]);
  assert.ok(findWin(board, 0));
});

test("a rising diagonal wins", () => {
  const board = boardFrom(["...1...", "..12...", ".122...", "1212..."]);
  assert.ok(findWin(board, 3));
});

test("a falling diagonal wins", () => {
  const board = boardFrom(["...1...", "...21..", "...221.", "...1221"]);
  assert.ok(findWin(board, 3));
});

test("three in a row, or a broken four, does not win", () => {
  assert.equal(findWin(boardFrom(["111...."]), 2), null);
  assert.equal(findWin(boardFrom(["1112111"]), 6), null);
  assert.equal(findWin(createBoard(), 0), null);
});

test("every possible line wins when it is filled", () => {
  // 24 horizontal + 21 vertical + 12 rising + 12 falling
  assert.equal(LINES.length, 69);
  for (const line of LINES) {
    // Fill the board with a disc that belongs to nobody, then add the line.
    const board = Array.from({ length: COLUMNS }, () => Array(ROWS).fill(0));
    for (const [column, row] of line) board[column][row] = 1;
    // Cut the last column so the line's highest disc is on top.
    const [column, row] = line[3];
    board[column].length = row + 1;
    assert.ok(findWin(board, column), JSON.stringify(line));
  }
});
