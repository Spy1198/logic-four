// Logic circuits: how to evaluate them and how to generate random ones.
// This file never touches the page.
//
// A circuit looks like this:
//   { inputCount: 2, gates: [ { type: "NOT", from: [0] },
//                             { type: "AND", from: [2, 1] } ] }
//
// Every wire has a number. The inputs are wires 0, 1, 2, ...
// and then each gate's output is the next wire number.
// In the example: wires 0 and 1 are inputs, wire 2 is the NOT output,
// wire 3 is the AND output. The last wire is the output of the circuit.

import { randomInt, randomItem } from "./random.js";

export const GATES = {
  AND: (a, b) => a & b,
  OR: (a, b) => a | b,
  NOT: (a) => 1 - a,
  NAND: (a, b) => 1 - (a & b),
  NOR: (a, b) => 1 - (a | b),
  XOR: (a, b) => a ^ b,
  XNOR: (a, b) => 1 - (a ^ b),
};

const TWO_INPUT_GATES = ["AND", "OR", "NAND", "NOR", "XOR", "XNOR"];

// A circuit with n inputs needs n - 1 two-input gates to join them all.
// The extra gates are NOT gates.
export const DIFFICULTIES = {
  outer: { inputCount: 2, minNots: 0, maxNots: 1 }, // 1 or 2 gates
  middle: { inputCount: 3, minNots: 0, maxNots: 1 }, // 2 or 3 gates
  centre: { inputCount: 4, minNots: 1, maxNots: 2 }, // 4 or 5 gates
};

// Which difficulty each of the 7 columns has.
export const COLUMN_DIFFICULTY = [
  "outer", "outer", "middle", "centre", "middle", "outer", "outer",
];

// ---------- Evaluating ----------

// Returns the value (0 or 1) of every wire, in wire order.
export function evaluateWires(circuit, inputs) {
  const wires = [...inputs];
  for (const gate of circuit.gates) {
    const gateInputs = gate.from.map((wire) => wires[wire]);
    wires.push(GATES[gate.type](...gateInputs));
  }
  return wires;
}

// Returns only the output of the circuit.
export function evaluate(circuit, inputs) {
  return evaluateWires(circuit, inputs).at(-1);
}

// Every possible setting, counting up in binary: 00, 01, 10, 11.
export function allSettings(inputCount) {
  const settings = [];
  for (let number = 0; number < 2 ** inputCount; number++) {
    const bits = number.toString(2).padStart(inputCount, "0");
    settings.push([...bits].map(Number));
  }
  return settings;
}

// Every setting that makes the circuit output the wanted digit (0 or 1).
export function settingsFor(circuit, digit) {
  return allSettings(circuit.inputCount).filter(
    (setting) => evaluate(circuit, setting) === digit
  );
}

// The simplest setting that outputs the wanted digit.
// "Simplest" means the fewest inputs set to 1.
// If two settings are equal, the first one in binary order is used.
export function simplestSetting(circuit, digit) {
  const countOnes = (setting) => setting.filter((bit) => bit === 1).length;
  return settingsFor(circuit, digit).reduce((best, setting) =>
    countOnes(setting) < countOnes(best) ? setting : best
  );
}

// ---------- Checking ----------

// An input matters if flipping it changes the output for some setting.
export function inputMatters(circuit, input) {
  return allSettings(circuit.inputCount).some((setting) => {
    const flipped = [...setting];
    flipped[input] = 1 - flipped[input];
    return evaluate(circuit, setting) !== evaluate(circuit, flipped);
  });
}

// The rules every circuit in the game must follow. One player needs a 1 and
// the other needs a 0, so each digit must come from at least a quarter of
// the settings. (Then neither can come from more than three quarters.)
export function isFair(circuit) {
  const quarter = 2 ** circuit.inputCount / 4;
  if (settingsFor(circuit, 1).length < quarter) return false;
  if (settingsFor(circuit, 0).length < quarter) return false;

  for (let input = 0; input < circuit.inputCount; input++) {
    if (!inputMatters(circuit, input)) return false;
  }
  return true;
}

// ---------- Generating ----------

// Build one random circuit. It may be unfair.
function buildCircuit(random, { inputCount, minNots, maxNots }) {
  const gates = [];

  // Loose ends are wires that do not go anywhere yet. At first: the inputs.
  const looseEnds = allInputs(inputCount);

  // Make a shuffled to-do list of gates. "JOIN" is any two-input gate.
  const plan = [
    ...Array(inputCount - 1).fill("JOIN"),
    ...Array(randomInt(random, minNots, maxNots)).fill("NOT"),
  ];
  shuffle(random, plan);

  for (const step of plan) {
    const newWire = inputCount + gates.length;
    if (step === "NOT") {
      const place = randomInt(random, 0, looseEnds.length - 1);
      gates.push({ type: "NOT", from: [looseEnds[place]] });
      looseEnds[place] = newWire;
    } else {
      // Join two neighbours into one wire. Using neighbours means
      // the wires never cross in the drawing.
      const place = randomInt(random, 0, looseEnds.length - 2);
      const from = [looseEnds[place], looseEnds[place + 1]];
      gates.push({ type: randomItem(random, TWO_INPUT_GATES), from });
      looseEnds.splice(place, 2, newWire);
    }
  }
  return { inputCount, gates };
}

function allInputs(inputCount) {
  return Array.from({ length: inputCount }, (_, index) => index);
}

// Fisher-Yates shuffle: swap each item with a random earlier one.
function shuffle(random, list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = randomInt(random, 0, i);
    [list[i], list[j]] = [list[j], list[i]];
  }
}

// Two NOT gates in a row cancel out, so they only add clutter.
function hasDoubleNot({ inputCount, gates }) {
  return gates.some((gate) => {
    const source = gates[gate.from[0] - inputCount];
    return gate.type === "NOT" && source?.type === "NOT";
  });
}

// Generate and test: keep building until a circuit passes the rules.
export function generateCircuit(random, difficulty) {
  while (true) {
    const circuit = buildCircuit(random, DIFFICULTIES[difficulty]);
    if (isFair(circuit) && !hasDoubleNot(circuit)) return circuit;
  }
}
