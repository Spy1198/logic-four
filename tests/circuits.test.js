import test from "node:test";
import assert from "node:assert/strict";
import { createRandom } from "../js/random.js";
import {
  GATES, DIFFICULTIES, allSettings, evaluate, evaluateWires,
  generateCircuit, inputMatters, settingsFor, simplestSetting,
} from "../js/circuits.js";

// Outputs for the inputs 00, 01, 10, 11 (for NOT: 0, 1).
const TRUTH_TABLES = {
  AND: [0, 0, 0, 1],
  OR: [0, 1, 1, 1],
  NOT: [1, 0],
  NAND: [1, 1, 1, 0],
  NOR: [1, 0, 0, 0],
  XOR: [0, 1, 1, 0],
  XNOR: [1, 0, 0, 1],
};

for (const [type, expected] of Object.entries(TRUTH_TABLES)) {
  test(`${type} has the right truth table`, () => {
    const inputCount = GATES[type].length;
    const outputs = allSettings(inputCount).map((bits) => GATES[type](...bits));
    assert.deepEqual(outputs, expected);
  });
}

test("every gate has a truth table test", () => {
  assert.deepEqual(Object.keys(GATES).sort(), Object.keys(TRUTH_TABLES).sort());
});

// (NOT A) AND B
const example = {
  inputCount: 2,
  gates: [{ type: "NOT", from: [0] }, { type: "AND", from: [2, 1] }],
};

test("evaluateWires gives the value of every wire", () => {
  assert.deepEqual(evaluateWires(example, [0, 1]), [0, 1, 1, 1]);
  assert.deepEqual(evaluateWires(example, [1, 1]), [1, 1, 0, 0]);
  assert.equal(evaluate(example, [0, 1]), 1);
});

test("the simplest setting gives the wanted digit with the fewest 1s", () => {
  assert.deepEqual(simplestSetting(example, 1), [0, 1]);
  assert.deepEqual(simplestSetting(example, 0), [0, 0]);
  const xnor = { inputCount: 2, gates: [{ type: "XNOR", from: [0, 1] }] };
  assert.deepEqual(simplestSetting(xnor, 1), [0, 0]);
  assert.deepEqual(simplestSetting(xnor, 0), [0, 1]);
});

test("the same seed gives the same circuit", () => {
  const first = generateCircuit(createRandom(5), "centre");
  const second = generateCircuit(createRandom(5), "centre");
  assert.deepEqual(first, second);
});

const GATE_LIMITS = { outer: [1, 2], middle: [2, 3], centre: [4, 5] };
const INPUTS = { outer: 2, middle: 3, centre: 4 };

for (const difficulty of Object.keys(DIFFICULTIES)) {
  test(`1,000 ${difficulty} circuits follow the rules`, () => {
    const random = createRandom(2024);
    const [fewest, most] = GATE_LIMITS[difficulty];
    const typesSeen = new Set();

    for (let i = 0; i < 1000; i++) {
      const circuit = generateCircuit(random, difficulty);
      const message = JSON.stringify(circuit);
      const total = 2 ** circuit.inputCount;
      const ones = settingsFor(circuit, 1).length;
      const zeros = settingsFor(circuit, 0).length;

      assert.equal(circuit.inputCount, INPUTS[difficulty], message);
      assert.ok(circuit.gates.length >= fewest, message);
      assert.ok(circuit.gates.length <= most, message);
      assert.ok(ones >= total / 4 && ones <= (3 * total) / 4, message);
      assert.ok(zeros >= total / 4, message);
      for (let input = 0; input < circuit.inputCount; input++) {
        assert.ok(inputMatters(circuit, input), message);
      }
      circuit.gates.forEach((gate) => typesSeen.add(gate.type));
    }
    assert.equal(typesSeen.size, 7, "all seven gate types should appear");
  });
}

for (const difficulty of Object.keys(DIFFICULTIES)) {
  test(`${difficulty} circuits output 1 and 0 about equally often`, () => {
    let ones = 0;
    let settings = 0;
    for (let seed = 1; seed <= 3000; seed++) {
      const circuit = generateCircuit(createRandom(seed), difficulty);
      ones += settingsFor(circuit, 1).length;
      settings += 2 ** circuit.inputCount;
    }
    const share = ones / settings;
    assert.ok(share > 0.48 && share < 0.52, `share of 1s: ${share}`);
  });
}
