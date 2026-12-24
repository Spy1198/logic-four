// The page: listens to clicks and keys, asks the rules what happens,
// and shows the result. The rules themselves are in game.js.

import { canDrop } from "./board.js";
import { simplestSetting } from "./circuits.js";
import { LEVELS, chooseColumn, chooseInputs } from "./computer.js";
import { INPUT_NAMES, boardSvg, circuitSvg, discSvg, miniCircuitSvg } from "./draw.js";
import { createGame, digitOf, otherPlayer, takeTurn } from "./game.js";
import { cleanCode, createRoom, gameFromStart, isValidMove, joinRoom } from "./online.js";

const HUMAN = 1;
const COMPUTER = 2;
const AFTER_YOUR_DROP = 1500; // time to look at the wires, in milliseconds
const COMPUTER_SETS_INPUTS = 1300;

const MODE_NAMES = {
  easy: "Against the computer, easy",
  medium: "Against the computer, medium",
  hard: "Against the computer, hard",
  two: "Two players",
  online: "Online with a friend",
};

const page = (id) => document.getElementById(id);

// Everything that can change while playing.
let mode = "easy"; // "easy", "medium", "hard", "two" or "online"
let game;
let selected; // the picked column, or null
let inputs; // the switch positions for the picked column
let lastTry; // what takeTurn returned last, or null
let shownTry; // the last try that was already animated
let waiting; // true after your wrong try, until you press Continue
let timer;

// Only for online games.
let room = null; // { send, close } from online.js
let me = HUMAN; // the host is player 1, the guest is player 2
let connected = false;
let start; // { seed, starter, moves }: enough to rebuild the game

function startGame(newGame = createGame(Date.now())) {
  clearTimeout(timer);
  game = newGame;
  selected = null;
  inputs = [];
  lastTry = null;
  waiting = false;
  showAll();
}

// ---------- Playing ----------

const againstComputer = () => mode in LEVELS;
const isComputerTurn = () => againstComputer() && game.player === COMPUTER;
const isFriendTurn = () => mode === "online" && (game.player !== me || !connected);
const canChoose = () => !game.isOver && !isComputerTurn() && !isFriendTurn();

function selectColumn(column) {
  if (!canChoose() || !canDrop(game.board, column)) return;
  if (column === selected) return;
  selected = column;
  inputs = Array(game.circuits[column].inputCount).fill(0);
  showAll();
  // On a small phone the Drop button may be below the screen.
  page("main-button").scrollIntoView({ block: "nearest" });
}

function flipInput(index) {
  if (!canChoose() || selected === null || index >= inputs.length) return;
  inputs[index] = 1 - inputs[index];
  showCircuit();
  showSwitches();
}

function playSelected() {
  if (mode === "online") {
    const move = { type: "move", turn: game.turn, column: selected, inputs };
    start.moves.push(move);
    room.send(move);
  }
  lastTry = takeTurn(game, selected, inputs);
  selected = null;
  showAll();
}

// The big button: Drop, Continue or New game.
function pressMainButton() {
  if (game.isOver) return mode === "online" ? askRematch() : openNewGame();
  if (waiting) {
    waiting = false;
    return computerPicks();
  }
  if (!canChoose() || selected === null) return;

  playSelected();
  if (game.isOver || !isComputerTurn()) return;
  if (lastTry.success) {
    timer = setTimeout(computerPicks, AFTER_YOUR_DROP);
  } else {
    // Do not hurry the player away from the explanation.
    waiting = true;
    showControls();
  }
}

// First show which column and inputs the computer picked, then drop.
function computerPicks() {
  selected = chooseColumn(game.board, COMPUTER, mode);
  inputs = chooseInputs(game.circuits[selected], COMPUTER, mode, game.random);
  showAll();
  timer = setTimeout(playSelected, COMPUTER_SETS_INPUTS);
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
  showAll();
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
      showAll();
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
  showAll();
}

function receiveMove(move) {
  if (!isValidMove(game, move, otherPlayer(me))) return;
  start.moves.push(move);
  lastTry = takeTurn(game, move.column, move.inputs);
  showAll();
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
  page("mode-name").textContent = MODE_NAMES[mode];
  showTarget();
  showChannels();
  showColumns();
  showBoard();
  showCircuit();
  showControls();
}

const needs = (player) => (playerName(player) === "You" ? "need" : "needs");

// Which digit the player whose turn it is needs. Always on the screen.
function showTarget() {
  const player = game.player;
  page("target").innerHTML = game.isOver ? "" :
    `${playerName(player)} ${needs(player)} ${digitOf(player)} ${discSvg(player)}`;
}

function showChannels() {
  page("channels").innerHTML = [1, 2].map((player) => {
    const active = !game.isOver && game.player === player;
    const winner = game.winner === player;
    const note = winner ? "Winner" : active ? "To play" : "";
    return `<div class="channel ${active || winner ? "active" : ""}">
      ${discSvg(player)}<b>${playerName(player)}</b><span>${note}</span></div>`;
  }).join("");
}

function showColumns() {
  [...page("columns").children].forEach((button, column) => {
    const circuit = game.circuits[column];
    const full = !canDrop(game.board, column);
    button.innerHTML = `<b>${column + 1}</b>${full ? "<span>Full</span>" : miniCircuitSvg(circuit)}`;
    button.setAttribute("aria-pressed", column === selected);
    button.setAttribute("aria-disabled", full || !canChoose());
    button.setAttribute("aria-label",
      `Column ${column + 1}, ${full ? "full" : `circuit with ${circuit.inputCount} inputs`}`);
  });
}

function showBoard() {
  // Only the newest disc falls, and only the first time it is shown.
  const justDropped = lastTry !== shownTry ? lastTry : null;
  shownTry = lastTry;
  page("board").innerHTML = boardSvg(game.board, {
    selected,
    falling: justDropped,
    winningCells: game.winningCells,
  });
}

function showCircuit() {
  if (selected !== null) {
    // Before Drop: no wire values, and nothing about the output.
    const who = isComputerTurn() ? "Computer tries column" : "Column";
    page("screen-title").textContent = `${who} ${selected + 1}`;
    page("circuit").innerHTML = circuitSvg(game.circuits[selected], inputs);
    page("message").textContent = isComputerTurn()
      ? "The computer has set its inputs."
      : `Set the inputs so the output is ${digitOf(game.player)}, then press Drop.`;
  } else if (lastTry) {
    page("screen-title").textContent = `${playerName(lastTry.player)}, column ${lastTry.column + 1}`;
    page("circuit").innerHTML = circuitSvg(lastTry.circuit, lastTry.inputs, lastTry.wires);
    page("message").textContent = `${resultText()} ${nextText()}`;
  } else {
    page("screen-title").textContent = "No signal";
    page("circuit").innerHTML = "";
    page("message").textContent = nextText();
  }
}

function resultText() {
  const { output, player, circuit, success } = lastTry;
  if (success) return `Output ${output}: a ${output} falls.`;
  const needed = digitOf(player);
  const answer = simplestSetting(circuit, needed)
    .map((bit, index) => `${INPUT_NAMES[index]}=${bit}`)
    .join("\u00a0"); // a space that does not break the line
  return `Output ${output}: a ${output} falls, not a ${needed}. This gives a ${needed}: ${answer}.`;
}

function nextText() {
  if (game.winner) {
    return playerName(game.winner) === "You" ? "You win!" : `${playerName(game.winner)} wins!`;
  }
  if (game.isOver) return "The board is full. It is a draw.";
  if (isComputerTurn()) return "";
  if (mode === "online" && !connected) return "";
  if (isFriendTurn()) return "Your friend is thinking.";
  const who = mode !== "two" ? "Your turn" : `Player ${game.player}'s turn`;
  return `${who}: pick a column.`;
}

function showControls() {
  showSwitches();
  const button = page("main-button");
  const canRestart = game.isOver && (mode !== "online" || connected);
  const ready = canRestart || waiting || (canChoose() && selected !== null);
  if (game.isOver) button.textContent = mode === "online" ? "Rematch" : "New game";
  else if (waiting) button.textContent = "Continue";
  else button.textContent = "Drop";
  // aria-disabled keeps the keyboard focus on the button.
  button.setAttribute("aria-disabled", !ready);
}

function showSwitches() {
  const box = page("switches");
  const count = selected === null || !canChoose() ? 0 : inputs.length;
  // Only rebuild when the number changes, so the keyboard focus is kept.
  if (box.children.length !== count) {
    box.innerHTML = INPUT_NAMES.slice(0, count).map((name) =>
      `<button type="button" role="switch" class="switch" aria-label="Input ${name}">
        <b>${name}</b><span class="off">0</span><span class="on">1</span>
      </button>`).join("");
  }
  [...box.children].forEach((button, index) => {
    button.setAttribute("aria-checked", inputs[index] === 1);
  });
}

// ---------- Mouse, touch and keyboard ----------

function makeColumnButtons() {
  for (let column = 0; column < 7; column++) {
    const button = document.createElement("button");
    button.type = "button";
    button.addEventListener("click", () => selectColumn(column));
    page("columns").append(button);
  }
}

// Clicking anywhere in a column of the board also picks it.
function clickBoard(event) {
  const box = page("board").getBoundingClientRect();
  const column = Math.floor(((event.clientX - box.left) / box.width) * 7);
  selectColumn(Math.min(6, Math.max(0, column)));
}

// Left and right arrow: go to the next column that is not full.
function moveSelection(step) {
  let column = selected ?? (step === 1 ? -1 : 7);
  do column += step; while (column >= 0 && column < 7 && !canDrop(game.board, column));
  if (column >= 0 && column < 7) selectColumn(column);
}

function pressKey(event) {
  if (document.querySelector("dialog[open]")) return;
  if (event.ctrlKey || event.altKey || event.metaKey || event.repeat) return;
  const key = event.key.toUpperCase();

  if (key >= "1" && key <= "7") {
    // Leave the old button, so that Enter means Drop.
    document.activeElement.blur();
    selectColumn(Number(key) - 1);
  } else if (key === "ARROWLEFT" || key === "ARROWRIGHT") {
    document.activeElement.blur();
    moveSelection(key === "ARROWLEFT" ? -1 : 1);
  } else if (INPUT_NAMES.includes(key)) {
    flipInput(INPUT_NAMES.indexOf(key));
  } else if (key === "ENTER" && document.activeElement === document.body) {
    pressMainButton();
  }
}

function openNewGame() {
  page("new-game").returnValue = "";
  page("new-game").showModal();
}

page("logo").innerHTML = discSvg(1) + discSvg(2);
makeColumnButtons();
page("board").addEventListener("click", clickBoard);
page("circuit").addEventListener("click", (event) => {
  const box = event.target.closest("[data-input]");
  if (box) flipInput(Number(box.dataset.input));
});
page("switches").addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (button) flipInput([...page("switches").children].indexOf(button));
});
page("main-button").addEventListener("click", pressMainButton);
page("new-game-button").addEventListener("click", openNewGame);
page("help-button").addEventListener("click", () => page("help").showModal());
page("new-game").addEventListener("close", (event) => {
  const choice = event.target.returnValue;
  if (!choice) return; // cancelled
  if (choice === "online") return openOnline();
  leaveRoom();
  mode = choice;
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
