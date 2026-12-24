// Measures the computer player and writes results.md.
// Run it with: node scripts/measure.js
//
// Everything is seeded, so the wins and position counts are the same on
// every run. Only the times depend on the computer.

import { writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { canDrop, createBoard, drop, findWin, isFull } from "../js/board.js";
import { LEVELS, chooseColumn, chooseInputs, searchBestMove } from "../js/computer.js";
import { createGame, takeTurn } from "../js/game.js";
import { createRandom, randomInt } from "../js/random.js";

const GAMES = 200; // for each row of the tables
const BOARDS = 100; // for the search comparison
const LARGEST_OPENING = 12; // most random discs on those boards

const percent = (part, whole) => `${((100 * part) / whole).toFixed(1)}%`;
const average = (list) => list.reduce((sum, item) => sum + item, 0) / list.length;
const wholeNumber = (number) => Math.round(number).toLocaleString("en-US");

// ---------- Level against level ----------

// Plays one game. players[1] and players[2] are level names.
function playGame(players, seed) {
  const game = createGame(seed);
  while (!game.isOver) {
    const level = players[game.player];
    const column = chooseColumn(game.board, game.player, level);
    const inputs = chooseInputs(game.circuits[column], game.player, level, game.random);
    takeTurn(game, column, inputs);
  }
  return game;
}

function compareLevels(first, second) {
  const wins = { [first]: 0, [second]: 0 };
  let draws = 0;
  const turns = [];
  for (let seed = 1; seed <= GAMES; seed++) {
    // Swap places every game: player 1 (digit 1) always starts here.
    const players = seed % 2 === 1 ? [null, first, second] : [null, second, first];
    const game = playGame(players, seed);
    if (game.winner) wins[players[game.winner]]++;
    else draws++;
    turns.push(game.turn);
  }
  return `| ${first} vs ${second} | ${GAMES} | ${wins[first]} (${percent(wins[first], GAMES)}) ` +
    `| ${wins[second]} (${percent(wins[second], GAMES)}) | ${draws} | ${average(turns).toFixed(1)} |`;
}

// Both players on the same level. Player 1 starts.
function compareEqualSkill(level) {
  const wins = { 1: 0, 2: 0 };
  let draws = 0;
  for (let seed = 1; seed <= GAMES; seed++) {
    const game = playGame([null, level, level], seed);
    if (game.winner) wins[game.winner]++;
    else draws++;
  }
  return `| ${level} | ${GAMES} | ${wins[1]} (${percent(wins[1], GAMES)}) ` +
    `| ${wins[2]} (${percent(wins[2], GAMES)}) | ${draws} |`;
}

// ---------- With and without alpha-beta ----------

// Boards with 0 to 12 random discs, where nobody has won yet.
function makeBoards() {
  const random = createRandom(1);
  const boards = [];
  while (boards.length < BOARDS) {
    const board = createBoard();
    const discs = randomInt(random, 0, LARGEST_OPENING);
    let hasWinner = false;
    for (let turn = 0; turn < discs && !hasWinner; turn++) {
      let column = randomInt(random, 0, 6);
      while (!canDrop(board, column)) column = randomInt(random, 0, 6);
      drop(board, column, 1 + (turn % 2));
      hasWinner = findWin(board, column) !== null;
    }
    if (!hasWinner && !isFull(board)) boards.push({ board, player: 1 + (discs % 2) });
  }
  return boards;
}

function runSearches(boards, depth, usePruning) {
  const positions = [];
  const times = [];
  const columns = [];
  for (const { board, player } of boards) {
    const start = performance.now();
    const result = searchBestMove(board, player, depth, usePruning);
    times.push(performance.now() - start);
    positions.push(result.positions);
    columns.push(result.column);
  }
  return { positions: average(positions), slowest: Math.max(...times), columns };
}

function compareSearch(boards, level) {
  const { depth } = LEVELS[level];
  const plain = runSearches(boards, depth, false);
  const pruned = runSearches(boards, depth, true);
  const sameMoves = plain.columns.filter((column, i) => column === pruned.columns[i]).length;
  return {
    positions: `| ${level} | ${depth} | ${wholeNumber(plain.positions)} | ${wholeNumber(pruned.positions)} ` +
      `| ${percent(plain.positions - pruned.positions, plain.positions)} | ${sameMoves} of ${BOARDS} |`,
    time: `| ${level} | ${plain.slowest.toFixed(0)} ms | ${pruned.slowest.toFixed(0)} ms |`,
  };
}

// ---------- Report ----------

const levelNames = Object.keys(LEVELS);
const levelRows = levelNames.map((name) =>
  `| ${name} | ${LEVELS[name].depth} discs | ${percent(LEVELS[name].mistakeRate, 1)} |`);

const matchRows = [["easy", "medium"], ["easy", "hard"], ["medium", "hard"]]
  .map(([first, second]) => compareLevels(first, second));

const equalRows = levelNames.map(compareEqualSkill);

const boards = makeBoards();
runSearches(boards, 4, true); // warm up, so the first timing is not unfair
const searchRows = levelNames.map((level) => compareSearch(boards, level));

const report = `# Results

Made by \`node scripts/measure.js\`. Do not edit by hand.

## The levels

| Level | Looks ahead | Circuits wrong on purpose |
|---|---|---|
${levelRows.join("\n")}

## Level against level

${GAMES} seeded games for each pair. Player 1 starts, and the levels swap places
every game. Every turn drops one disc, so turns and discs are the same number.

| Match | Games | Wins of the first | Wins of the second | Draws | Average turns |
|---|---|---|---|---|---|
${matchRows.join("\n")}

## Player 1 against player 2 at equal skill

Both players use the same level, and player 1 (digit 1) always starts.
This shows the effect of starting, not of the digit: the computer misses equally
often for a 1 and for a 0, so if player 2 starts, the same games are played with
the digits swapped. A test checks this.

| Level | Games | Player 1 wins | Player 2 wins | Draws |
|---|---|---|---|---|
${equalRows.join("\n")}

## Positions visited, with and without alpha-beta

Average for one move, over ${BOARDS} seeded boards with 0 to ${LARGEST_OPENING} random discs.

| Level | Depth | Plain minimax | With alpha-beta | Saved | Same move |
|---|---|---|---|---|---|
${searchRows.map((row) => row.positions).join("\n")}

## Slowest single move

Over the same boards. These times change from run to run.
Measured with Node ${process.version} on ${cpus()[0].model}.

| Level | Plain minimax | With alpha-beta |
|---|---|---|
${searchRows.map((row) => row.time).join("\n")}
`;

writeFileSync(new URL("../results.md", import.meta.url), report);
console.log(report);
