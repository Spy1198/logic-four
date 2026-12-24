// The six logic gates, and the random gates and inputs of a round.
// This file never touches the page.

import { randomInt } from "./random.js";

export const GATES = {
  AND: (a, b) => a & b,
  NAND: (a, b) => 1 - (a & b),
  OR: (a, b) => a | b,
  NOR: (a, b) => 1 - (a | b),
  XOR: (a, b) => a ^ b,
  XNOR: (a, b) => 1 - (a ^ b),
};

export const HAND_SIZE = 3;

// Every possible pair of inputs, counting up in binary.
export const INPUT_PAIRS = [[0, 0], [0, 1], [1, 0], [1, 1]];

// Takes random items out of a list until "count" are picked.
function pick(random, list, count) {
  const left = [...list];
  return Array.from({ length: count }, () =>
    left.splice(randomInt(random, 0, left.length - 1), 1)[0]);
}

// A hand is 3 different gates.
export function dealHand(random) {
  return pick(random, Object.keys(GATES), HAND_SIZE).map((type) => ({ type, used: false }));
}

// The eight inputs at the start, in a random order. Always four 0s and four
// 1s, so neither player gets the better inputs.
export function dealInputs(random) {
  return pick(random, [0, 0, 0, 0, 1, 1, 1, 1], 8);
}

// One new input, for the top row.
export const dealInput = (random) => randomInt(random, 0, 1);

// Column 0 uses inputs 0 and 1, column 1 uses inputs 1 and 2, and so on.
export function inputsOfColumn(inputs, column) {
  return [inputs[column], inputs[column + 1]];
}
