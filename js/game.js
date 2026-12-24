// One game: the board, the inputs, the gates of both players and whose turn
// it is. Player 1 plays the digit 1 and player 2 plays the digit 0.
// This file never touches the page.

import { canDrop, createBoard, drop, findWin, isFull } from "./board.js";
import { GATES, dealHand, dealInput, dealInputs, inputsOfColumn } from "./gates.js";
import { createRandom } from "./random.js";

// Two players need the same rules. Add 1 when a change here, in board.js,
// gates.js or random.js makes the same moves give another game.
export const RULES = 1;

// starter: the player who moves first. In a local game that is player 1.
export function createGame(seed, starter = 1) {
  const random = createRandom(seed);
  return {
    random,
    board: createBoard(),
    inputs: dealInputs(random), // the 8 inputs above the board
    nextInputs: dealInputs(random), // the row above them, which moves down
    hands: { 1: dealHand(random), 2: dealHand(random) },
    player: starter, // whose turn it is: 1 or 2
    turn: 0, // how many turns have been played
    winner: null, // 1 or 2 when somebody has won
    winningCells: null, // the four winning cells
    isOver: false,
  };
}

export function otherPlayer(player) {
  return player === 1 ? 2 : 1;
}

// The digit a player needs: 1 for player 1, 0 for player 2.
export function digitOf(player) {
  return player === 1 ? 1 : 0;
}

// Whose disc falls if this gate is put on this column: the output of the
// gate IS the disc, whoever's turn it is.
export function ownerOf(type, inputs, column) {
  return GATES[type](...inputsOfColumn(inputs, column)) === 1 ? 1 : 2;
}

// One full turn. place: which of the 3 gates in the hand, 0 to 2.
// Returns what happened, so it can be shown.
export function takeTurn(game, place, column) {
  const { player, hands } = game;
  const gate = hands[player][place];
  if (game.isOver) throw new Error("The game is over");
  if (!canDrop(game.board, column)) throw new Error(`Column ${column} is full`);
  if (gate.used) throw new Error(`Gate ${place} was already used`);

  const inputs = [...game.inputs];
  const nextInputs = [...game.nextInputs];
  gate.used = true;
  const owner = ownerOf(gate.type, inputs, column);
  const row = drop(game.board, column, owner);
  game.winningCells = findWin(game.board, column);
  if (game.winningCells) game.winner = owner;
  game.isOver = game.winner !== null || isFull(game.board);
  game.turn++;
  if (!game.isOver) game.player = otherPlayer(player);

  const isRoundOver = !game.isOver && [...hands[1], ...hands[2]].every((other) => other.used);
  if (!game.isOver) {
    // The two used inputs are replaced by the ones above them, and two new
    // ones come in at the top.
    for (const index of [column, column + 1]) {
      game.inputs[index] = nextInputs[index];
      game.nextInputs[index] = dealInput(game.random);
    }
  }
  if (isRoundOver) game.hands = { 1: dealHand(game.random), 2: dealHand(game.random) };

  return {
    player, // whose turn it was
    owner, // whose disc fell
    type: gate.type,
    column,
    row,
    inputs: inputsOfColumn(inputs, column),
    output: digitOf(owner),
    isRoundOver, // true if both players got new gates
    before: { inputs, nextInputs, hands }, // how it looked during this turn
  };
}
