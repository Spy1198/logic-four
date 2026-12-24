// Drawing: turns gates, discs and the board into SVG text.
// Nothing here changes the game. Each function takes data, returns a string.

import { COLUMNS, ROWS } from "./board.js";
import { digitOf } from "./game.js";

const CELL = 100; // the size of one board cell

// ---------- Gates ----------

// Each shape starts at x = 0 and is centred on y = 0. It points right.
// tip: where the shape ends. port: where the input wires touch it.
const AND_SHAPE = { path: "M0,-20 H22 A20,20 0 0 1 22,20 H0 Z", tip: 42, port: 0 };
const OR_SHAPE = { path: "M0,-20 Q10,0 0,20 Q28,20 44,0 Q28,-20 0,-20 Z", tip: 44, port: 4 };
// XOR is OR with a second curve in front of it.
const XOR_SHAPE = { path: OR_SHAPE.path + " M-7,-20 Q3,0 -7,20", tip: 44, port: -3 };

// A bubble on the tip means "the opposite", so NAND is AND with a bubble.
const GATE_SHAPES = {
  AND: { ...AND_SHAPE, bubble: false },
  NAND: { ...AND_SHAPE, bubble: true },
  OR: { ...OR_SHAPE, bubble: false },
  NOR: { ...OR_SHAPE, bubble: true },
  XOR: { ...XOR_SHAPE, bubble: false },
  XNOR: { ...XOR_SHAPE, bubble: true },
};
const BUBBLE_SIZE = 8;

function gateShape(type) {
  const { path, tip, bubble } = GATE_SHAPES[type];
  const circle = bubble ? `<circle cx="${tip + BUBBLE_SIZE / 2}" cy="0" r="${BUBBLE_SIZE / 2}"/>` : "";
  return `<path d="${path}"/>${circle}`;
}

// One gate with short wires, for the gate list of a player.
export function gateSvg(type) {
  const { tip, port, bubble } = GATE_SHAPES[type];
  const end = tip + (bubble ? BUBBLE_SIZE : 0);
  return `<svg class="gate" viewBox="-20 -24 88 48" aria-hidden="true">
    <path class="wire" d="M-19,-10 H${port} M-19,10 H${port} M${end},0 H67"/>
    <g class="gate-shape">${gateShape(type)}</g></svg>`;
}

// ---------- Inputs and sockets ----------

// Room left and right of the board for the first and the last input.
const EDGE = 34;
const NEXT_Y = 26;
const INPUT_Y = 104;
const INPUT_SIZE = 27; // half of the side
const TURN_Y = 146; // where the wires turn to the columns
const SOCKET_Y = 214;
const SOCKET_SIZE = 40;
const TOP_HEIGHT = 262;

function inputShape(bit, x, y, scale, name, animation) {
  return `<g class="${name} bit-${bit}" transform="translate(${x} ${y}) scale(${scale})"><g class="${animation}">
    <rect x="-${INPUT_SIZE}" y="-${INPUT_SIZE}" width="${2 * INPUT_SIZE}" height="${2 * INPUT_SIZE}" rx="9"/>
    <path transform="scale(0.8)" d="${DISC_DIGITS[bit === 1 ? 1 : 2]}"/></g></g>`;
}

const topSvg = (label, content) =>
  `<svg viewBox="-${EDGE} 0 ${COLUMNS * CELL + 2 * EDGE} ${TOP_HEIGHT}" ${label}>${content}</svg>`;

// The two rows of inputs. slidColumn: the inputs of this column just moved
// down, and the ones above them are new. null if nothing moved.
export function inputsSvg(inputs, nextInputs, slidColumn = null) {
  const row = (bits, y, scale, name, animation) => bits.map((bit, index) => {
    const hasMoved = slidColumn !== null && (index === slidColumn || index === slidColumn + 1);
    return inputShape(bit, index * CELL, y, scale, name, hasMoved ? animation : "");
  }).join("");
  const label = `role="img" aria-label="Inputs from left to right: ${inputs.join(", ")}. Next inputs: ${nextInputs.join(", ")}."`;
  return topSvg(label, `
    ${row(nextInputs, NEXT_Y, 0.62, "input next", "appear")}
    ${row(inputs, INPUT_Y, 1, "input", "slide")}
    <text x="50" y="${NEXT_Y + 7}">next</text>`);
}

// The wires, and a socket for a gate on every column. gates: a list of
// { type, column, output }. While a gate is only held over a column, its
// output is undefined and is not given away.
export function socketsSvg(inputs, gates) {
  let wires = "";
  let sockets = "";
  for (let column = 0; column < COLUMNS; column++) {
    const gate = gates.find((other) => other.column === column);
    const x = cellX(column);
    [inputs[column], inputs[column + 1]].forEach((bit, side) => {
      const from = (column + side) * CELL + (side === 0 ? 7 : -7);
      const to = x + (side === 0 ? -12 : 12);
      const end = SOCKET_Y - (gate ? 24 : SOCKET_SIZE);
      wires += `<path class="wire ${gate ? `wire-${bit}` : ""}" d="M${from},${INPUT_Y + INPUT_SIZE} V${TURN_Y} H${to} V${end}"/>`;
    });
    if (gate) {
      const isPlayed = gate.output !== undefined;
      sockets += `<path class="wire ${isPlayed ? `wire-${gate.output}` : ""}" d="M${x},${SOCKET_Y + 20} V${TOP_HEIGHT}"/>
        <g class="gate-shape ${isPlayed ? `gave-${gate.output}` : "held"}"
          transform="translate(${x} ${SOCKET_Y - 28}) rotate(90) scale(1.15)">${gateShape(gate.type)}</g>`;
    } else {
      sockets += `<circle class="socket" cx="${x}" cy="${SOCKET_Y}" r="${SOCKET_SIZE - 4}"/>`;
    }
  }
  return topSvg('aria-hidden="true"', wires + sockets);
}

// ---------- Discs and board ----------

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

// The front plate: one big round-cornered rectangle with 42 round holes cut out of it.
function platePath() {
  const right = COLUMNS * CELL;
  const bottom = ROWS * CELL;
  let path = `M24,0 H${right - 24} Q${right},0 ${right},24 V${bottom - 24} Q${right},${bottom} ${right - 24},${bottom}
    H24 Q0,${bottom} 0,${bottom - 24} V24 Q0,0 24,0 Z`;
  for (let column = 0; column < COLUMNS; column++) {
    for (let row = 0; row < ROWS; row++) {
      path += ` M${cellX(column) - 39},${cellY(row)}
        a39,39 0 1 0 78,0 a39,39 0 1 0 -78,0 Z`;
    }
  }
  return path;
}

// falling: { column, row } of the disc that was just dropped, or null. winningCells: four cells or null.
export function boardSvg(board, { falling, winningCells }) {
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

  let winLine = "";
  if (winningCells) {
    const rings = winningCells.map(([c, r]) =>
      `<circle cx="${cellX(c)}" cy="${cellY(r)}" r="43"/>`).join("");
    winLine = `<g class="win">${rings}</g>`;
  }

  return `<svg viewBox="-${EDGE} 0 ${COLUMNS * CELL + 2 * EDGE} ${ROWS * CELL}" role="img" aria-label="${describeBoard(board)}">
    <rect class="board-back" width="${COLUMNS * CELL}" height="${ROWS * CELL}" rx="24"/>
    ${discs}
    <path class="plate" fill-rule="evenodd" d="${platePath()}"/>
    ${winLine}</svg>`;
}

function describeBoard(board) {
  const columns = board.map((discs, index) =>
    `Column ${index + 1}: ${discs.length ? discs.map(digitOf).join(", ") : "empty"}`);
  return `Board, each column from the bottom up. ${columns.join(". ")}.`;
}
