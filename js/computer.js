// The computer player: minimax search with alpha-beta pruning.
// This file never touches the page.

import { COLUMNS, LINES, canDrop, drop, findWin, isFull, undo } from "./board.js";
import { otherPlayer, ownerOf } from "./game.js";
import { randomItem } from "./random.js";

// depth: how many turns ahead it looks.
// randomRate: how often it plays any move without thinking (0.3 = 30 %).
export const LEVELS = {
  easy: { depth: 2, randomRate: 0.3 },
  medium: { depth: 3, randomRate: 0.1 },
  hard: { depth: 5, randomRate: 0 },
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

// Returns { place, column, score, positions } for the player whose turn it is.
// "positions" counts every board the search looked at.
// usePruning = false gives plain minimax, only used to compare the two.
export function searchBestMove(game, depth, usePruning = true) {
  const { board, hands, player: me } = game;
  // Inputs that nobody can know yet are null.
  const inputs = [...game.inputs];
  const nextInputs = [...game.nextInputs];
  const used = { 1: hands[1].map((gate) => gate.used), 2: hands[2].map((gate) => gate.used) };
  let positions = 0;

  // Every move of a player: which gate, which column, and whose disc falls.
  function movesOf(player) {
    const places = [0, 1, 2].filter((place) => !used[player][place]);
    const columns = SEARCH_ORDER.filter((column) => canDrop(board, column));
    // The gates of the next round are not known yet, and neither are new
    // inputs. For those the search expects that everybody can drop their own disc anywhere.
    if (places.length === 0) return columns.map((column) => ({ column, owner: player }));
    return columns.flatMap((column) => {
      const isUnknown = inputs[column] === null || inputs[column + 1] === null;
      return places.map((place) => ({
        place,
        column,
        owner: isUnknown ? player : ownerOf(hands[player][place].type, inputs, column),
      }));
    });
  }

  function setInputs(column, [left, right, nextLeft, nextRight]) {
    inputs[column] = left;
    inputs[column + 1] = right;
    nextInputs[column] = nextLeft;
    nextInputs[column + 1] = nextRight;
  }

  // Tries every move of "player" and returns the best one with its score.
  // I pick the highest score, my opponent picks the lowest.
  //   alpha: the score I can already be sure of.
  //   beta:  the score my opponent can already hold me to.
  function minimax(player, depthLeft, alpha, beta) {
    const myTurn = player === me;
    let best = { score: myTurn ? -Infinity : Infinity };

    for (const { place, column, owner } of movesOf(player)) {
      drop(board, column, owner);
      const old = [inputs[column], inputs[column + 1], nextInputs[column], nextInputs[column + 1]];
      setInputs(column, [old[2], old[3], null, null]);
      if (place !== undefined) used[player][place] = true;
      const score = scoreAfterMove(column, owner, player, depthLeft - 1, alpha, beta);
      if (place !== undefined) used[player][place] = false;
      setInputs(column, old);
      undo(board, column);

      if (myTurn ? score > best.score : score < best.score) best = { place, column, score };
      if (myTurn) alpha = Math.max(alpha, score);
      else beta = Math.min(beta, score);

      // Somebody already has a better choice earlier in the game, so this
      // position will never be reached. The other moves can be skipped.
      if (usePruning && alpha >= beta) break;
    }
    return best;
  }

  // The score of the board just after a disc of "owner" fell in "column".
  function scoreAfterMove(column, owner, player, depthLeft, alpha, beta) {
    positions++;
    if (findWin(board, column)) {
      // Adding depthLeft makes a quick win better than a slow one.
      const score = WIN_SCORE + depthLeft;
      return owner === me ? score : -score;
    }
    if (isFull(board)) return 0;
    if (depthLeft === 0) return scoreBoard(board, me);
    return minimax(otherPlayer(player), depthLeft, alpha, beta).score;
  }

  const best = minimax(me, depth, -Infinity, Infinity);
  return { ...best, positions };
}

// Returns { place, column }: which gate goes on which column.
export function chooseMove(game, level) {
  const { depth, randomRate } = LEVELS[level];
  if (game.random() < randomRate) {
    const columns = Array.from({ length: COLUMNS }, (_, column) => column);
    return {
      place: randomItem(game.random, [0, 1, 2].filter((place) => !game.hands[game.player][place].used)),
      column: randomItem(game.random, columns.filter((column) => canDrop(game.board, column))),
    };
  }
  const { place, column } = searchBestMove(game, depth);
  return { place, column };
}
