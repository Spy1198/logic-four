// The computer player: minimax search with alpha-beta pruning.
// This file never touches the page.

import { settingsFor } from "./circuits.js";
import { LINES, canDrop, drop, findWin, isFull, undo } from "./board.js";
import { digitOf, otherPlayer } from "./game.js";
import { randomItem } from "./random.js";

// depth: how many discs ahead it looks.
// mistakeRate: how often it gets a circuit wrong (0.4 = 40 % of its tries).
// A mistake drops the opponent's digit.
export const LEVELS = {
  easy: { depth: 2, mistakeRate: 0.4 },
  medium: { depth: 4, mistakeRate: 0.2 },
  hard: { depth: 6, mistakeRate: 0.05 },
};

// Centre columns are part of more lines, so they are often better.
// Trying good moves first lets alpha-beta skip more.
const SEARCH_ORDER = [3, 2, 4, 1, 5, 0, 6];

const WIN_SCORE = 1000000;
const LINE_SCORES = [0, 1, 10, 50]; // for 0, 1, 2 or 3 own discs in a line

// A guess of how good the board is for "me", used when we stop looking ahead.
// A line only counts if just one player has discs in it.
export function scoreBoard(board, me) {
  let score = 0;
  for (const line of LINES) {
    let mine = 0;
    let theirs = 0;
    for (const [column, row] of line) {
      if (row >= board[column].length) continue; // empty cell
      if (board[column][row] === me) mine++;
      else theirs++;
    }
    if (theirs === 0) score += LINE_SCORES[mine];
    if (mine === 0) score -= LINE_SCORES[theirs];
  }
  return score;
}

// Returns { column, score, positions }.
// "positions" counts every board the search looked at.
// usePruning = false gives plain minimax, only used to compare the two.
export function searchBestMove(board, me, depth, usePruning = true) {
  let positions = 0;

  // Tries every column for "player" and returns the best column and score.
  // I pick the highest score, my opponent picks the lowest.
  //   alpha: the score I can already be sure of.
  //   beta:  the score my opponent can already hold me to.
  function minimax(player, depthLeft, alpha, beta) {
    const myTurn = player === me;
    let best = { column: null, score: myTurn ? -Infinity : Infinity };

    for (const column of SEARCH_ORDER) {
      if (!canDrop(board, column)) continue;

      drop(board, column, player);
      const score = scoreAfterDrop(column, player, depthLeft - 1, alpha, beta);
      undo(board, column);

      if (myTurn && score > best.score) best = { column, score };
      if (!myTurn && score < best.score) best = { column, score };

      if (myTurn) alpha = Math.max(alpha, score);
      else beta = Math.min(beta, score);

      // Somebody already has a better choice earlier in the game, so this
      // position will never be reached. The other columns can be skipped.
      if (usePruning && alpha >= beta) break;
    }
    return best;
  }

  // The score of the board just after "player" dropped a disc in "column".
  function scoreAfterDrop(column, player, depthLeft, alpha, beta) {
    positions++;
    if (findWin(board, column)) {
      // Adding depthLeft makes a quick win better than a slow one.
      const score = WIN_SCORE + depthLeft;
      return player === me ? score : -score;
    }
    if (isFull(board)) return 0;
    if (depthLeft === 0) return scoreBoard(board, me);
    return minimax(otherPlayer(player), depthLeft, alpha, beta).score;
  }

  const best = minimax(me, depth, -Infinity, Infinity);
  return { ...best, positions };
}

export function chooseColumn(board, me, level) {
  return searchBestMove(board, me, LEVELS[level].depth).column;
}

// The search above expects every player to get their own digit.
// The computer could always solve a circuit by trying every setting.
// To be a fair opponent, it sometimes picks a wrong setting on purpose.
export function chooseInputs(circuit, me, level, random) {
  const makesMistake = random() < LEVELS[level].mistakeRate;
  const digit = digitOf(makesMistake ? otherPlayer(me) : me);
  return randomItem(random, settingsFor(circuit, digit));
}
