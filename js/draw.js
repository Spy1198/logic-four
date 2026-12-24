// Drawing: turns circuits, gates, discs and the board into SVG text.
// Nothing here changes the game. Each function takes data, returns a string.

import { COLUMNS, ROWS } from "./board.js";
import { digitOf } from "./game.js";

export const INPUT_NAMES = ["A", "B", "C", "D"];

// ---------- Gates ----------

// Each shape starts at x = 0 and is centred on y = 0.
// tip: where the shape ends on the right. port: where input wires touch it.
const AND_SHAPE = { path: "M0,-20 H22 A20,20 0 0 1 22,20 H0 Z", tip: 42, port: 0 };
const OR_SHAPE = { path: "M0,-20 Q10,0 0,20 Q28,20 44,0 Q28,-20 0,-20 Z", tip: 44, port: 4 };
// XOR is OR with a second curve in front of it.
const XOR_SHAPE = { path: OR_SHAPE.path + " M-7,-20 Q3,0 -7,20", tip: 44, port: -3 };
const NOT_SHAPE = { path: "M4,-15 L32,0 L4,15 Z", tip: 32, port: 4 };

// A bubble on the tip means "the opposite", so NAND is AND with a bubble.
const GATE_SHAPES = {
  AND: { ...AND_SHAPE, bubble: false },
  NAND: { ...AND_SHAPE, bubble: true },
  OR: { ...OR_SHAPE, bubble: false },
  NOR: { ...OR_SHAPE, bubble: true },
  XOR: { ...XOR_SHAPE, bubble: false },
  XNOR: { ...XOR_SHAPE, bubble: true },
  NOT: { ...NOT_SHAPE, bubble: true },
};
const BUBBLE_SIZE = 8;

function gateEnd(type) {
  const shape = GATE_SHAPES[type];
  return shape.tip + (shape.bubble ? BUBBLE_SIZE : 0);
}

function gateSvg(type, x, y) {
  const shape = GATE_SHAPES[type];
  const bubble = shape.bubble
    ? `<circle cx="${shape.tip + BUBBLE_SIZE / 2}" cy="0" r="${BUBBLE_SIZE / 2}"/>`
    : "";
  return `<g class="gate" transform="translate(${x} ${y})">
    <path d="${shape.path}"/>${bubble}
    <text x="22" y="${type === "NOT" ? -20 : -26}">${type}</text>
  </g>`;
}

// ---------- Circuits ----------

const ROW_HEIGHT = 56; // between two inputs
const TOP = 44; // y of input A
const INPUT_END = 52; // right side of the input boxes
const FIRST_GATE = 88; // x of the gates in stage 1
const STAGE_WIDTH = 92; // between two stages of gates

// Decides where every wire starts. Inputs are stage 0. A gate goes one stage
// after its latest input, at the average height of its inputs.
function layoutWires(circuit) {
  const places = [];
  for (let i = 0; i < circuit.inputCount; i++) {
    places.push({ stage: 0, endX: INPUT_END, y: TOP + i * ROW_HEIGHT });
  }
  for (const gate of circuit.gates) {
    const sources = gate.from.map((wire) => places[wire]);
    const stage = 1 + Math.max(...sources.map((source) => source.stage));
    const x = FIRST_GATE + (stage - 1) * STAGE_WIDTH;
    const y = sources.reduce((sum, source) => sum + source.y, 0) / sources.length;
    places.push({ stage, x, y, endX: x + gateEnd(gate.type) });
  }
  return places;
}

// Before Drop the value is undefined, and all wires look the same.
function wireClass(value) {
  if (value === undefined) return "wire";
  return value === 1 ? "wire wire-1" : "wire wire-0";
}

function wireLabel(value, x, y) {
  if (value === undefined) return "";
  return `<g class="wire-label label-${value}">
    <rect x="${x - 9}" y="${y - 11}" width="18" height="22" rx="${value === 1 ? 9 : 2}"/>
    <text x="${x}" y="${y + 5}">${value}</text>
  </g>`;
}

// inputs: the switch positions, shown in the input boxes.
// wires: the value of every wire. Leave it out before Drop is pressed.
export function circuitSvg(circuit, inputs, wires = []) {
  const places = layoutWires(circuit);
  const last = places.at(-1);
  const lampX = last.endX + 48;
  const width = lampX + 24;
  const height = TOP + (circuit.inputCount - 1) * ROW_HEIGHT + 32;
  let lines = "";
  let shapes = "";
  let labels = "";

  circuit.gates.forEach((gate, index) => {
    const place = places[circuit.inputCount + index];
    gate.from.forEach((wire, port) => {
      const source = places[wire];
      // Two inputs arrive a little above and below the middle.
      const targetY = gate.from.length === 1 ? place.y : place.y + (port === 0 ? -10 : 10);
      const targetX = place.x + GATE_SHAPES[gate.type].port;
      lines += `<path class="${wireClass(wires[wire])}"
        d="M${source.endX},${source.y} H${place.x - 11} V${targetY} H${targetX}"/>`;
    });
    shapes += gateSvg(gate.type, place.x, place.y);
  });

  lines += `<path class="${wireClass(wires.at(-1))}"
    d="M${last.endX},${last.y} H${lampX - 17}"/>`;

  places.forEach((place, wire) => {
    labels += wireLabel(wires[wire], place.endX + 13, place.y);
  });

  for (let i = 0; i < circuit.inputCount; i++) {
    shapes += `<g class="input-box" data-input="${i}">
      <rect x="2" y="${places[i].y - 16}" width="${INPUT_END - 2}" height="32" rx="4"/>
      <text x="27" y="${places[i].y + 6}">${INPUT_NAMES[i]}=${inputs[i]}</text>
    </g>`;
  }

  const output = wires.at(-1);
  shapes += `<g class="lamp ${output === undefined ? "" : `lamp-${output}`}">
    <text class="lamp-name" x="${lampX}" y="${last.y - 25}">OUT</text>
    <circle cx="${lampX}" cy="${last.y}" r="17"/>
    <text x="${lampX}" y="${last.y + 6}">${output ?? "?"}</text>
  </g>`;

  return `<svg class="circuit" viewBox="0 0 ${width} ${height}" width="${width}"
    role="img" aria-label="${describe(circuit, wires)}">${lines}${shapes}${labels}</svg>`;
}

// A tiny picture of the circuit, without text, for the column buttons.
export function miniCircuitSvg(circuit) {
  const places = layoutWires(circuit);
  const width = places.at(-1).endX + 30;
  const height = TOP + (circuit.inputCount - 1) * ROW_HEIGHT + 24;
  let shapes = "";
  circuit.gates.forEach((gate, index) => {
    const place = places[circuit.inputCount + index];
    gate.from.forEach((wire) => {
      const source = places[wire];
      shapes += `<path class="wire" d="M${source.endX},${source.y} H${place.x - 11} V${place.y} H${place.x}"/>`;
    });
    shapes += gateSvg(gate.type, place.x, place.y);
  });
  shapes += `<path class="wire" d="M${places.at(-1).endX},${places.at(-1).y} h28"/>`;
  return `<svg class="mini" viewBox="40 14 ${width - 40} ${height - 14}" aria-hidden="true">${shapes}</svg>`;
}

// The circuit in words, for screen readers. Example: "((NOT A) AND B)".
export function describe(circuit, wires = []) {
  const words = INPUT_NAMES.slice(0, circuit.inputCount);
  for (const gate of circuit.gates) {
    const [first, second] = gate.from.map((wire) => words[wire]);
    words.push(gate.type === "NOT" ? `(NOT ${first})` : `(${first} ${gate.type} ${second})`);
  }
  const result = wires.length > 0 ? `. The output was ${wires.at(-1)}` : "";
  return `Circuit: ${words.at(-1)}${result}`;
}

// One gate with labelled inputs, for the gate page.
export function singleGateSvg(type) {
  const names = type === "NOT" ? ["A"] : ["A", "B"];
  const shape = GATE_SHAPES[type];
  let lines = `<path class="wire" d="M${60 + gateEnd(type)},36 H140"/>`;
  names.forEach((name, port) => {
    const y = names.length === 1 ? 36 : 26 + port * 20;
    lines += `<path class="wire" d="M28,${y} H${60 + shape.port}"/>
      <text class="pin" x="16" y="${y + 6}">${name}</text>`;
  });
  return `<svg class="circuit single" viewBox="0 0 150 72" role="img"
    aria-label="The ${type} gate symbol">${lines}${gateSvg(type, 60, 36)}</svg>`;
}

// ---------- Discs and board ----------

const CELL = 100;

// Player 1's discs show a 1, player 2's discs show a 0.
const DISC_DIGITS = {
  1: "M-11,-11 L2,-20 V19 M-11,19 H15",
  2: "M0,-20 C18,-20 18,20 0,20 C-18,20 -18,-20 0,-20 Z",
};

function discShape(player) {
  return `<circle r="42"/><circle class="disc-ring" r="34"/><path d="${DISC_DIGITS[player]}"/>`;
}

export function discSvg(player) {
  return `<svg class="disc-icon" viewBox="-46 -46 92 92" aria-hidden="true">
    <g class="disc disc-${player}">${discShape(player)}</g></svg>`;
}

const cellX = (column) => column * CELL + CELL / 2;
const cellY = (row) => (ROWS - 1 - row) * CELL + CELL / 2;

// The front plate: one big rectangle with 42 round holes cut out of it.
function platePath() {
  let path = `M0,0 H${COLUMNS * CELL} V${ROWS * CELL} H0 Z`;
  for (let column = 0; column < COLUMNS; column++) {
    for (let row = 0; row < ROWS; row++) {
      path += ` M${cellX(column) - 39},${cellY(row)}
        a39,39 0 1 0 78,0 a39,39 0 1 0 -78,0 Z`;
    }
  }
  return path;
}

// Small square holes between the big ones, as on a breadboard.
function pinHoles() {
  let holes = "";
  for (let x = 1; x < COLUMNS; x++) {
    for (let y = 1; y < ROWS; y++) {
      holes += `<rect class="pin-hole" x="${x * CELL - 5}" y="${y * CELL - 5}" width="10" height="10" rx="2"/>`;
    }
  }
  return holes;
}

// selected: highlighted column or null. falling: { column, row } of the disc
// that was just dropped, or null. winningCells: four cells or null.
export function boardSvg(board, { selected, falling, winningCells }) {
  let discs = "";
  board.forEach((column, c) => {
    column.forEach((player, r) => {
      const isFalling = falling?.column === c && falling?.row === r;
      const height = (ROWS - r) * CELL;
      // The animation itself is in the CSS. A longer fall takes longer.
      const animation = isFalling
        ? `class="falling" style="--fall:${-height}px; --time:${Math.round(Math.sqrt(height) * 20)}ms"`
        : "";
      discs += `<g transform="translate(${cellX(c)} ${cellY(r)})">
        <g ${animation}><g class="disc disc-${player}">${discShape(player)}</g></g></g>`;
    });
  });

  const highlight = selected === null ? "" :
    `<rect class="selected-column" x="${selected * CELL + 3}" y="3" width="${CELL - 6}" height="${ROWS * CELL - 6}" rx="12"/>`;

  let winLine = "";
  if (winningCells) {
    const rings = winningCells.map(([c, r]) =>
      `<circle cx="${cellX(c)}" cy="${cellY(r)}" r="43"/>`).join("");
    winLine = `<g class="win">${rings}</g>`;
  }

  return `<svg viewBox="0 0 ${COLUMNS * CELL} ${ROWS * CELL}" role="img" aria-label="${describeBoard(board)}">
    <rect class="board-back" width="${COLUMNS * CELL}" height="${ROWS * CELL}"/>
    ${discs}
    <path class="plate" fill-rule="evenodd" d="${platePath()}"/>
    ${pinHoles()}${highlight}${winLine}</svg>`;
}

function describeBoard(board) {
  const columns = board.map((discs, index) =>
    `Column ${index + 1}: ${discs.length ? discs.map(digitOf).join(", ") : "empty"}`);
  return `Board, each column from the bottom up. ${columns.join(". ")}.`;
}
