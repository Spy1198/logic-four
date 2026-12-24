// The page: listens to clicks and keys, asks the rules what happens,
// and shows the result. The rules themselves are in game.js.

import { COLUMNS, canDrop } from "./board.js";
import { LEVELS, chooseMove } from "./computer.js";
import { boardSvg, discSvg, gateSvg, inputsSvg } from "./draw.js";
import { createGame, digitOf, otherPlayer, takeTurn } from "./game.js";
import { GATES, HAND_SIZE } from "./gates.js";
import { cleanCode, createRoom, gameFromStart, isValidMove, joinRoom } from "./online.js";

const HUMAN = 1;
const COMPUTER = 2;
const GATE_NAMES = Object.keys(GATES);
const TURN_TIME = 20000; // milliseconds, when the timer is on
const COMPUTER_WAITS = 900; // so you can see your own disc land
const COMPUTER_SHOWS_GATE = 1000;
const ROUND_PAUSE = 1500; // before the new inputs and gates come

const page = (id) => document.getElementById(id);

// Everything that can change while playing.
let mode = "easy"; // "easy", "medium", "hard", "two" or "online"
let hasTimer = true;
let game;
let starter = 1; // who starts a game on this screen
let selected; // which gate of the hand is in use, 0 to 2
let aim = null; // the column the selected gate is held over
let lastTry; // what takeTurn returned last, or null
let shownTry; // the last try that was already animated
let finishedRound = null; // still shown for a moment after its last turn
let nextStep; // timeout for whatever happens next by itself
let turnTimer;

// Only for online games.
let room = null; // { send, close } from online.js
let me = HUMAN; // the host is player 1, the guest is player 2
let connected = false;
let start; // { seed, starter, moves }: enough to rebuild the game

function startGame(newGame = createGame(Date.now(), starter)) {
  game = newGame;
  lastTry = null;
  startTurn();
}

// ---------- Playing ----------

const againstComputer = () => mode in LEVELS;
const isComputerTurn = () => againstComputer() && game.player === COMPUTER;
const isFriendTurn = () => mode === "online" && (game.player !== me || !connected);
const canChoose = () => !game.isOver && !finishedRound && !isComputerTurn() && !isFriendTurn();

const hand = () => game.hands[game.player];

// Picks the first gate that is left, and starts the clock.
function startTurn() {
  clearTimeout(nextStep);
  finishedRound = null;
  selected = hand().findIndex((gate) => !gate.used);
  aim = null;
  showAll();
  startClock();
  if (!game.isOver && isComputerTurn()) nextStep = setTimeout(computerPicks, COMPUTER_WAITS);
}

// After the last turn of a round, the old inputs stay for a moment.
function afterTurn() {
  if (!lastTry.finishedRound) return startTurn();
  clearTimeout(nextStep);
  finishedRound = lastTry.finishedRound;
  aim = null;
  showAll();
  startClock();
  nextStep = setTimeout(startTurn, ROUND_PAUSE);
}

function selectGate(type) {
  const place = hand().findIndex((gate) => gate.type === type && !gate.used);
  if (!canChoose() || place < 0) return;
  selected = place;
  showAll();
}

// Goes to the next gate that is left.
function nextGate() {
  let place = selected;
  do place = (place + 1) % HAND_SIZE; while (hand()[place].used);
  selectGate(hand()[place].type);
}

// Shows the selected gate over a column. null takes it away again.
function aimAt(column) {
  if (!canChoose() || (column !== null && !canDrop(game.board, column))) return;
  aim = column;
  showInputs();
}

// Clicking a column plays the selected gate there.
function clickColumn(column) {
  if (canChoose() && canDrop(game.board, column)) play(column);
}

function play(column) {
  if (mode === "online") {
    const move = { type: "move", turn: game.turn, place: selected, column };
    start.moves.push(move);
    room.send(move);
  }
  lastTry = takeTurn(game, selected, column);
  afterTurn();
}

// First show which gate and column the computer picked, then drop.
function computerPicks() {
  const move = chooseMove(game, mode);
  selected = move.place;
  aim = move.column;
  showAll();
  nextStep = setTimeout(() => play(move.column), COMPUTER_SHOWS_GATE);
}

// ---------- The clock ----------

let timeLeft = TURN_TIME;
let lastTick = 0;

function startClock() {
  clearInterval(turnTimer);
  timeLeft = TURN_TIME;
  lastTick = performance.now();
  showClock();
  if (hasTimer && canChoose()) turnTimer = setInterval(tick, 100);
}

function tick() {
  const now = performance.now();
  // Reading the help or picking a new game does not cost time.
  if (!document.querySelector("dialog[open]")) timeLeft -= now - lastTick;
  lastTick = now;
  showClock();
  if (timeLeft > 0) return;
  clearInterval(turnTimer);
  // Too late: the selected gate goes on a random column.
  const open = [...Array(COLUMNS).keys()].filter((column) => canDrop(game.board, column));
  play(open[Math.floor(Math.random() * open.length)]);
}

function showClock() {
  page("clock").hidden = !(hasTimer && canChoose());
  page("clock").style.setProperty("--left", Math.max(0, timeLeft / TURN_TIME));
  page("clock").classList.toggle("hurry", timeLeft < TURN_TIME / 3);
}

// ---------- Online ----------

const STATUS_TEXTS = {
  opening: "Opening a room...",
  joining: "Connecting to your friend...",
  waiting: "Waiting for your friend to join.",
  connected: "Connected.",
  "wrong-code": "No open room has this code. Check it and try again.",
  full: "This room is full. Two players are already in it.",
  failed: "Can't connect. Check your internet. Some networks block direct connections.",
};

function showOnlineStatus(status) {
  let text = STATUS_TEXTS[status];
  if (status === "left") {
    text = me === 1
      ? "Your friend left. Keep this page open: they can come back with the same link."
      : "Your friend left. If they are still there, reload this page to come back.";
  }
  page("online-status").textContent = text;
  // The code stays visible, also when the window with the link is closed.
  const code = status === "waiting" ? ` Room code: ${page("room-code").textContent}` : "";
  page("online-bar").textContent = text + code;
  page("online-bar").hidden = mode !== "online";
}

function openOnline() {
  leaveRoom();
  page("online-status").textContent = "";
  page("room-info").hidden = true;
  page("online-choices").hidden = false;
  if (!page("online").open) page("online").showModal();
}

function leaveRoom() {
  room?.close();
  room = null;
  connected = false;
  page("online-bar").hidden = true;
  setRoomInAddress(null);
}

// Keeping the code in the address lets the guest reload the page.
function setRoomInAddress(code) {
  const address = new URL(location.href);
  if (code) address.searchParams.set("room", code);
  else address.searchParams.delete("room");
  history.replaceState(null, "", address);
}

function hostGame() {
  mode = "online";
  me = 1;
  startAsHost(1);
  page("online-choices").hidden = true;
  showOnlineStatus("opening");
  if (!globalThis.Peer) return onlineFailed("failed");

  room = createRoom({
    onCode(code) {
      const link = new URL(location.href);
      link.search = `?room=${code}`;
      page("room-code").textContent = code;
      page("room-link").value = link.href;
      page("copy-link").textContent = "Copy";
      page("room-info").hidden = false;
    },
    onStatus: hostStatus,
    onMessage(message) {
      if (message.type === "move") receiveMove(message);
      if (message.type === "rematch" && game.isOver) askRematch();
    },
  });
}

function hostStatus(status) {
  if (status === "failed") return onlineFailed(status);
  connected = status === "connected";
  showOnlineStatus(status);
  if (connected) {
    page("online").close();
    sendStart(); // also after a reload: the moves so far are included
  }
  startTurn();
}

function startAsHost(starter) {
  start = { seed: Date.now(), starter, moves: [] };
  startGame(createGame(start.seed, starter));
}

function sendStart() {
  room.send({ type: "start", ...start });
}

function joinGame(code) {
  mode = "online";
  me = 2;
  startGame(); // an empty board until the host sends the real game
  page("online-choices").hidden = true;
  showOnlineStatus("joining");
  if (!globalThis.Peer) return onlineFailed("failed");

  setRoomInAddress(code);
  room = joinRoom(code, getGuestId(), {
    onStatus(status) {
      connected = status === "connected";
      if (connected) page("online").close();
      if (connected || status === "left") showOnlineStatus(status);
      else onlineFailed(status);
      startTurn();
    },
    onMessage(message) {
      if (message.type === "start") receiveStart(message);
      if (message.type === "move") receiveMove(message);
    },
  });
}

// Back to the choices, with the reason.
function onlineFailed(status) {
  openOnline();
  showOnlineStatus(status);
}

// A random name for this tab. It stays the same when the page is reloaded.
function getGuestId() {
  let id = sessionStorage.getItem("guestId");
  if (!id) {
    id = String(Math.random()).slice(2);
    sessionStorage.setItem("guestId", id);
  }
  return id;
}

function receiveStart(message) {
  const received = gameFromStart(message);
  if (!received) return;
  start = { seed: message.seed, starter: message.starter, moves: received.moves };
  startGame(received.game);
  lastTry = received.lastTry;
  startTurn();
}

function receiveMove(move) {
  if (!isValidMove(game, move, otherPlayer(me))) return;
  start.moves.push(move);
  lastTry = takeTurn(game, move.place, move.column);
  afterTurn();
}

// The host starts the rematch. The guest asks for it.
function askRematch() {
  if (!connected) return;
  if (me === 2) return room.send({ type: "rematch" });
  startAsHost(otherPlayer(start.starter));
  sendStart();
}

async function copyLink() {
  const link = page("room-link");
  link.select();
  try {
    await navigator.clipboard.writeText(link.value);
    page("copy-link").textContent = "Copied";
  } catch {
    page("copy-link").textContent = "Press Ctrl+C";
  }
}

// ---------- Showing ----------

function playerName(player) {
  if (mode === "online") return player === me ? "You" : "Friend";
  if (!againstComputer()) return `Player ${player}`;
  return player === HUMAN ? "You" : "Computer";
}

function showAll() {
  document.body.dataset.turn = game.isOver ? game.winner ?? 0 : game.player;
  // On a phone your own gates stay under the board. Two players take turns there.
  document.body.dataset.bottom = mode === "online" ? me : againstComputer() ? HUMAN : game.player;
  page("message").textContent = nextText();
  page("result").textContent = lastTry ? resultText() : "Pick a gate, then click a column.";
  showSide(1);
  showSide(2);
  showInputs();
  showBoard();
  page("rematch").hidden = !game.isOver;
  page("rematch").textContent = mode === "online" ? "Rematch" : "Play again";
  page("rematch").disabled = mode === "online" && !connected;
}

function nextText() {
  if (game.winner) {
    return playerName(game.winner) === "You" ? "You win!" : `${playerName(game.winner)} wins!`;
  }
  if (game.isOver) return "The board is full. It's a draw.";
  if (finishedRound) return "New gates and inputs";
  const digit = digitOf(game.player);
  if (isComputerTurn()) return `The computer needs a ${digit}`;
  if (mode === "online" && !connected) return "Waiting for your friend";
  if (isFriendTurn()) return `Your friend needs a ${digit}`;
  return mode === "two" ? `Player ${game.player}, you need a ${digit}` : `You need a ${digit}`;
}

function resultText() {
  const { player, owner, type, inputs, output } = lastTry;
  const wrong = owner === player ? "" : ` That's a disc for the ${player === 1 ? "0" : "1"} side!`;
  return `${playerName(player)}: ${inputs[0]} ${type} ${inputs[1]} is ${output}.${wrong}`;
}

// One player's name and gates. All six gates are always in the same place,
// and the ones you don't have are dark.
function showSide(player) {
  const active = !game.isOver && !finishedRound && game.player === player;
  const side = page(`side-${player}`);
  side.classList.toggle("active", active);
  side.querySelector(".name").innerHTML =
    `${discSvg(player)}<b>${playerName(player)}</b><span>needs ${digitOf(player)}</span>`;

  const gates = (finishedRound ?? game).hands[player];
  side.querySelectorAll(".hand button").forEach((button, index) => {
    const place = gates.findIndex((gate) => gate.type === GATE_NAMES[index] && !gate.used);
    const isSelected = active && place === selected;
    button.classList.toggle("owned", place >= 0);
    button.classList.toggle("selected", isSelected);
    button.setAttribute("aria-pressed", isSelected);
    button.disabled = place < 0 || !active || !canChoose();
  });
}

function showInputs() {
  const { inputs, nextInputs } = finishedRound ?? game;
  const gates = [];
  if (aim !== null) gates.push({ type: hand()[selected].type, column: aim });
  // The last gate stays on its column until the inputs change.
  const isOldRound = lastTry?.finishedRound && !finishedRound;
  if (lastTry && !isOldRound) gates.push(lastTry);
  page("inputs").innerHTML = inputsSvg(inputs, nextInputs, gates);
}

function showBoard() {
  // Only the newest disc falls, and only the first time it is shown.
  const falling = lastTry !== shownTry ? lastTry : null;
  // Drawing the same board again would restart or stop the animation.
  if (falling || !lastTry) {
    page("board").innerHTML = boardSvg(game.board, { falling, winningCells: game.winningCells });
  }
  shownTry = lastTry;
  [...page("columns").children].forEach((button, column) => {
    button.disabled = !canChoose() || !canDrop(game.board, column);
  });
}

// ---------- Mouse, touch and keyboard ----------

function makeButtons() {
  for (let column = 0; column < COLUMNS; column++) {
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("aria-label", `Play in column ${column + 1}`);
    button.addEventListener("click", () => clickColumn(column));
    // pointermove also works when the mouse was already there before the turn.
    button.addEventListener("pointermove", (event) => {
      if (event.pointerType === "mouse" && aim !== column) aimAt(column);
    });
    button.addEventListener("pointerleave", () => aimAt(null));
    button.addEventListener("focus", () => button.matches(":focus-visible") && aimAt(column));
    button.addEventListener("blur", () => aimAt(null));
    page("columns").append(button);
  }
  for (const player of [1, 2]) {
    for (const type of GATE_NAMES) {
      const button = document.createElement("button");
      button.type = "button";
      button.innerHTML = `${gateSvg(type)}<b>${type}</b>`;
      button.addEventListener("click", () => game.player === player && selectGate(type));
      page(`side-${player}`).querySelector(".hand").append(button);
    }
  }
}

function pressKey(event) {
  if (document.querySelector("dialog[open]")) return;
  if (event.ctrlKey || event.altKey || event.metaKey || event.repeat) return;
  if (event.key >= "1" && event.key <= "7") clickColumn(Number(event.key) - 1);
  else if (event.key.toUpperCase() === "G" && canChoose()) nextGate();
}

function playAgain() {
  if (mode === "online") askRematch();
  else {
    starter = otherPlayer(starter); // starting helps, so take turns
    startGame();
  }
}

function openNewGame() {
  page("new-game").returnValue = "";
  page("new-game").showModal();
}

page("logo").innerHTML = discSvg(1) + discSvg(2);
makeButtons();
page("rematch").addEventListener("click", playAgain);
page("new-game-button").addEventListener("click", openNewGame);
page("help-button").addEventListener("click", () => page("help").showModal());
page("new-game").addEventListener("close", (event) => {
  const choice = event.target.returnValue;
  if (!choice) return; // cancelled
  hasTimer = page("timer-box").checked;
  if (choice === "online") return openOnline();
  leaveRoom();
  mode = choice;
  starter = 1;
  startGame();
});
page("create-room").addEventListener("click", hostGame);
page("join-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const code = cleanCode(page("code-input").value);
  if (code) joinGame(code);
  else page("online-status").textContent = STATUS_TEXTS["wrong-code"];
});
page("copy-link").addEventListener("click", copyLink);
page("close-online").addEventListener("click", () => page("online").close());
// Tell the other player at once when this page is closed or reloaded.
window.addEventListener("pagehide", () => room?.close());
// Coming back with the browser's Back button: connect again.
window.addEventListener("pageshow", (event) => {
  if (event.persisted && room) location.reload();
});
document.addEventListener("keydown", pressKey);

startGame();
const invitation = cleanCode(new URL(location.href).searchParams.get("room"));
if (invitation) {
  page("online").showModal();
  joinGame(invitation);
} else {
  openNewGame();
}
