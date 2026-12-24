// One game: the board, the seven circuits and whose turn it is.
// This file never touches the page.

import { createRandom } from "./random.js";
import { COLUMN_DIFFICULTY, evaluateWires, generateCircuit } from "./circuits.js";
import { canDrop, createBoard, drop, findWin, isFull } from "./board.js";

export function createGame(seed) {
  const random = createRandom(seed);
  return {
    random,
    board: createBoard(),
    circuits: COLUMN_DIFFICULTY.map((level) => generateCircuit(random, level)),
    player: 1, // whose turn it is: 1 or 2
    winner: null, // 1 or 2 when somebody has won
    winningCells: null, // the four winning cells
    isOver: false,
  };
}

export function otherPlayer(player) {
  return player === 1 ? 2 : 1;
}

// One full turn: test the inputs on the column's circuit and, if the
// output is 1, drop the disc. Returns what happened, so it can be shown.
export function takeTurn(game, column, inputs) {
  if (game.isOver) throw new Error("The game is over");
  if (!canDrop(game.board, column)) throw new Error(`Column ${column} is full`);

  const player = game.player;
  const circuit = game.circuits[column];
  const wires = evaluateWires(circuit, inputs);
  const success = wires.at(-1) === 1;

  let row = null;
  if (success) {
    row = drop(game.board, column, player);
    game.winningCells = findWin(game.board, column);
    if (game.winningCells) game.winner = player;
    game.isOver = game.winner !== null || isFull(game.board);
  }

  // The column gets a new circuit after every try, right or wrong.
  game.circuits[column] = generateCircuit(game.random, COLUMN_DIFFICULTY[column]);
  if (!game.isOver) game.player = otherPlayer(player);

  return { player, column, row, circuit, inputs: [...inputs], wires, success };
}
