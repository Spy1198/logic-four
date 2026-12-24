// Shared by the tests: lets a test decide which disc falls.

import { takeTurn } from "../js/game.js";

// Changes the next gate so that it gives this digit on this column.
// Returns the move. NAND of the same digit twice gives the other digit.
export function forceMove(game, column, digit) {
  const place = game.hands[game.player].findIndex((gate) => !gate.used);
  game.hands[game.player][place].type = "NAND";
  game.inputs[column] = 1 - digit;
  game.inputs[column + 1] = 1 - digit;
  return { type: "move", turn: game.turn, place, column };
}

export function playDigit(game, column, digit) {
  const { place } = forceMove(game, column, digit);
  return takeTurn(game, place, column);
}
