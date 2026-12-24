import test from "node:test";
import assert from "node:assert/strict";
import { GATES, INPUT_PAIRS, dealHand, dealInputs, inputsOfColumn } from "../js/gates.js";
import { createRandom } from "../js/random.js";

test("every gate has the right truth table", () => {
  const outputs = (type) => INPUT_PAIRS.map((pair) => GATES[type](...pair)).join("");
  // For the inputs 00, 01, 10, 11.
  assert.deepEqual(Object.keys(GATES).map((type) => [type, outputs(type)]), [
    ["AND", "0001"], ["NAND", "1110"], ["OR", "0111"],
    ["NOR", "1000"], ["XOR", "0110"], ["XNOR", "1001"],
  ]);
});

test("a hand has 3 different gates, and all gates are about as common", () => {
  const random = createRandom(1);
  const counts = {};
  for (let i = 0; i < 6000; i++) {
    const types = dealHand(random).map((gate) => gate.type);
    assert.equal(new Set(types).size, 3);
    for (const type of types) counts[type] = (counts[type] ?? 0) + 1;
  }
  for (const type of Object.keys(GATES)) assert.ok(Math.abs(counts[type] - 3000) < 200, type);
});

test("there are always four 0s and four 1s", () => {
  const random = createRandom(2);
  for (let i = 0; i < 100; i++) {
    assert.deepEqual(dealInputs(random).sort(), [0, 0, 0, 0, 1, 1, 1, 1]);
  }
});

test("a column uses the inputs on its left and right", () => {
  const inputs = [0, 1, 1, 0, 0, 1, 0, 1];
  assert.deepEqual(inputsOfColumn(inputs, 0), [0, 1]);
  assert.deepEqual(inputsOfColumn(inputs, 6), [0, 1]);
  assert.deepEqual(inputsOfColumn(inputs, 3), [0, 0]);
});
