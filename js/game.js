// One game: the board, the seven circuits and whose turn it is.
// Player 1 plays the digit 1 and player 2 plays the digit 0.
// This file never touches the page.

import { createRandom } from "./random.js";
import { COLUMN_DIFFICULTY, evaluateWires, generateCircuit } from "./circuits.js";
import { canDrop, createBoard, drop, findWin, isFull } from "./board.js";

// starter: the player who moves first. In a local game that is player 1.
export function createGame(seed, starter = 1) {
  const random = createRandom(seed);
  return {
    random,
    board: createBoard(),
    circuits: COLUMN_DIFFICULTY.map((level) => generateCircuit(random, level)),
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

// One full turn. The output of the circuit IS the disc that falls: a 1 is a
// disc for player 1 and a 0 is a disc for player 2, whoever's turn it is.
// Returns what happened, so it can be shown.
export function takeTurn(game, column, inputs) {
  if (game.isOver) throw new Error("The game is over");
  if (!canDrop(game.board, column)) throw new Error(`Column ${column} is full`);

  const player = game.player;
  const circuit = game.circuits[column];
  const wires = evaluateWires(circuit, inputs);
  const output = wires.at(-1);

  const owner = output === digitOf(player) ? player : otherPlayer(player);
  const row = drop(game.board, column, owner);
  game.winningCells = findWin(game.board, column);
  if (game.winningCells) game.winner = owner;
  game.isOver = game.winner !== null || isFull(game.board);

  // The column gets a new circuit after every turn.
  game.circuits[column] = generateCircuit(game.random, COLUMN_DIFFICULTY[column]);
  game.turn++;
  if (!game.isOver) game.player = otherPlayer(player);

  return {
    player, // who pressed Drop
    owner, // whose disc fell
    success: owner === player,
    column, row, circuit, inputs: [...inputs], wires, output,
  };
}
