// Measures the computer player and writes results.md.
// Run it with: node scripts/measure.js
//
// Everything is seeded, so the wins and position counts are the same on
// every run. Only the times depend on the computer.

import { writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { LEVELS, chooseMove, searchBestMove } from "../js/computer.js";
import { createGame, digitOf, ownerOf, takeTurn } from "../js/game.js";

const GAMES = 100; // for each row of the tables
const SEARCHES = 40; // for the search comparison
const levels = Object.keys(LEVELS);

const percent = (part, whole) => `${((100 * part) / whole).toFixed(1)}%`;
const average = (list) => list.reduce((sum, item) => sum + item, 0) / list.length;
const wholeNumber = (number) => Math.round(number).toLocaleString("en-US");

// Plays one game. players[1] and players[2] are level names.
function playGame(players, seed) {
  const game = createGame(seed);
  while (!game.isOver) {
    const { place, column } = chooseMove(game, players[game.player]);
    takeTurn(game, place, column);
  }
  return game;
}

function compareLevels(first, second) {
  const wins = { [first]: 0, [second]: 0 };
  const turns = [];
  for (let seed = 1; seed <= GAMES; seed++) {
    // Swap places every game: player 1 (digit 1) always starts here.
    const players = seed % 2 === 1 ? [null, first, second] : [null, second, first];
    const game = playGame(players, seed);
    if (game.winner) wins[players[game.winner]]++;
    turns.push(game.turn);
  }
  return `| ${first} vs ${second} | ${percent(wins[first], GAMES)} | ${percent(wins[second], GAMES)} ` +
    `| ${percent(GAMES - wins[first] - wins[second], GAMES)} | ${average(turns).toFixed(1)} |`;
}

// Both players on the same level. Player 1 starts.
function compareEqualSkill(level) {
  const wins = { 1: 0, 2: 0 };
  for (let seed = 1; seed <= GAMES; seed++) wins[playGame([null, level, level], seed).winner]++;
  return `| ${level} | ${percent(wins[1], GAMES)} | ${percent(wins[2], GAMES)} ` +
    `| ${percent(GAMES - wins[1] - wins[2], GAMES)} |`;
}

// Games in the middle of play, after 0 to 11 turns of the easy level.
function makeGames() {
  const games = [];
  for (let seed = 1; games.length < SEARCHES; seed++) {
    const game = createGame(seed);
    while (!game.isOver && game.turn < seed % 12) {
      const { place, column } = chooseMove(game, "easy");
      takeTurn(game, place, column);
    }
    if (!game.isOver) games.push(game);
  }
  return games;
}

function compareSearch(games, level) {
  const { depth } = LEVELS[level];
  const pruned = games.map((game) => {
    const begin = performance.now();
    const result = searchBestMove(game, depth);
    return { ...result, time: performance.now() - begin };
  });
  // Plain minimax gets too slow beyond 4 turns.
  const plain = depth <= 4 ? average(games.map((game) => searchBestMove(game, depth, false).positions)) : null;
  return `| ${level} | ${depth} | ${plain === null ? "not measured" : wholeNumber(plain)} ` +
    `| ${wholeNumber(average(pruned.map((result) => result.positions)))} ` +
    `| ${Math.max(...pruned.map((result) => result.time)).toFixed(0)} ms |`;
}

// How often a player has no gate that gives their own digit anywhere.
function countStuckTurns() {
  let stuck = 0;
  let turns = 0;
  for (let seed = 1; seed <= GAMES; seed++) {
    const game = createGame(seed);
    while (!game.isOver) {
      const gates = game.hands[game.player].filter((gate) => !gate.used);
      const canHelp = gates.some((gate) => game.board.some((discs, column) =>
        discs.length < 6 && ownerOf(gate.type, game.inputs, column) === game.player));
      if (!canHelp) stuck++;
      turns++;
      const { place, column } = chooseMove(game, "medium");
      takeTurn(game, place, column);
    }
  }
  return `${stuck} of ${wholeNumber(turns)} turns (${percent(stuck, turns)})`;
}

const games = makeGames();
games.forEach((game) => searchBestMove(game, 3)); // warm up, so the first timing is not unfair

const report = `# Results

Made by \`node scripts/measure.js\`. Do not edit by hand.
${GAMES} games for each row, on ${cpus()[0].model.trim()} with Node ${process.version}.

## Level against level

The levels swap places every game.

| Match | First wins | Second wins | Draws | Average turns |
|---|---|---|---|---|
${[["easy", "medium"], ["easy", "hard"], ["medium", "hard"]].map((pair) => compareLevels(...pair)).join("\n")}

## Is it fair?

Both players on the same level. Player 1 plays the digit ${digitOf(1)} and starts.

| Level | Player 1 wins | Player 2 wins | Draws |
|---|---|---|---|
${levels.map(compareEqualSkill).join("\n")}

A player had no gate for their own digit on any open column in ${countStuckTurns()}, medium against medium.

## Search

${SEARCHES} positions from real games. "Positions" is the average number of boards the search looked at.

| Level | Turns ahead | Positions, plain minimax | Positions, alpha-beta | Slowest move |
|---|---|---|---|---|
${levels.map((level) => compareSearch(games, level)).join("\n")}
`;

writeFileSync(new URL("../results.md", import.meta.url), report);
console.log(report);
