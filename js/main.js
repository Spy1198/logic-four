// The page: listens to clicks and keys, asks the rules what happens,
// and shows the result. The rules themselves are in game.js.

import { COLUMNS, canDrop } from "./board.js";
import { LEVELS, chooseMove } from "./computer.js";
import { boardSvg, discSvg, gateSvg, inputsSvg, socketsSvg } from "./draw.js";
import { RULES, createGame, digitOf, otherPlayer, takeTurn } from "./game.js";
import { GATES, HAND_SIZE } from "./gates.js";
import { MAX_SECONDS, createMatch, matchWinner, nextMatch, scoreAfter } from "./match.js";
import { cleanName, createRoom, gameFromStart, isValidMove, joinRoom } from "./online.js";
import { cleanCode } from "./rooms.js";
import { playDrop, playLoss, playMessage, playPick, playTick, playWin, setSound } from "./sounds.js";

const HUMAN = 1;
const COMPUTER = 2;
const GATE_NAMES = Object.keys(GATES);
const NO_LIMIT = MAX_SECONDS + 5; // the last step of the time slider
const COMPUTER_WAITS = 500;
const COMPUTER_SHOWS_GATE = 1000;
const TURN_PAUSE = 800; // so you can see what the gate did, before the inputs move
const ROUND_PAUSE = 1500; // before the new gates come

// Ready-made messages for online games. Only the number is sent.
const SAYINGS = ["Nice!", "Oops", "Hmm...", "Hurry up!", "Good game"];
const SAYING_TIME = 3000;

const page = (id) => document.getElementById(id);

// Everything that can change while playing.
let mode = "easy"; // "easy", "medium", "hard", "two" or "online"
let match = createMatch(20, 1); // time, wins needed and score
let game;
let starter = 1; // who starts a game on this screen
let selected; // which gate of the hand is in use, 0 to 2
let aim = null; // the column the selected gate is held over
let lastTry; // what takeTurn returned last, or null
let shownTry; // the last try that was already animated
let before = null; // the inputs and gates of the last turn, while they are still shown
let nextStep; // timeout for whatever happens next by itself
let turnTimer;

// Only for online games.
let room = null; // { send, close } from online.js
let me = HUMAN; // the host is player 1, the guest is player 2
let connected = false;
let friendName = "";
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
const canChoose = () => !game.isOver && !before && !isComputerTurn() && !isFriendTurn();

const hand = () => game.hands[game.player];

// Picks the first gate that is left, and starts the clock.
// slidColumn: the column whose inputs have to move down, if any.
function startTurn(slidColumn = null) {
  clearTimeout(nextStep);
  before = null;
  selected = hand().findIndex((gate) => !gate.used);
  aim = null;
  showAll(slidColumn);
  startClock();
  if (!game.isOver && isComputerTurn()) nextStep = setTimeout(computerPicks, COMPUTER_WAITS);
}

// The used gate and its inputs stay for a moment. Then the inputs move down.
function afterTurn() {
  if (game.isOver) return startTurn();
  clearTimeout(nextStep);
  before = lastTry.before;
  aim = null;
  showAll();
  startClock();
  const { column, isRoundOver } = lastTry;
  nextStep = setTimeout(() => startTurn(column), isRoundOver ? ROUND_PAUSE : TURN_PAUSE);
}

function selectGate(type) {
  const place = hand().findIndex((gate) => gate.type === type && !gate.used);
  if (!canChoose() || place < 0) return;
  selected = place;
  playPick();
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
  showSockets();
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

let timeLeft = 0; // milliseconds
let lastTick = 0;

// Online you also see your friend's time, but each side only ends its own turns.
function isClockOn() {
  if (match.seconds === null || game.isOver || before) return false;
  return mode === "online" ? connected : !isComputerTurn();
}

function startClock() {
  clearInterval(turnTimer);
  timeLeft = match.seconds * 1000;
  lastTick = performance.now();
  showClock();
  if (isClockOn()) turnTimer = setInterval(tick, 100);
}

function tick() {
  const now = performance.now();
  const secondsBefore = Math.ceil(timeLeft / 1000);
  // Reading the help costs no time, but online that would be unfair.
  if (mode === "online" || !document.querySelector("dialog[open]")) timeLeft -= now - lastTick;
  lastTick = now;
  showClock();
  const seconds = Math.ceil(timeLeft / 1000);
  if (canChoose() && seconds < secondsBefore && seconds > 0 && seconds <= 3) playTick();
  if (timeLeft > 0) return;
  clearInterval(turnTimer);
  if (!canChoose()) return; // the friend's own page plays their turn
  // Too late: the selected gate goes on a random column.
  const open = [...Array(COLUMNS).keys()].filter((column) => canDrop(game.board, column));
  play(open[Math.floor(Math.random() * open.length)]);
}

function showClock() {
  const share = Math.max(0, timeLeft / (match.seconds * 1000));
  page("clock").hidden = !isClockOn();
  page("clock").style.setProperty("--left", share);
  page("clock").classList.toggle("hurry", share < 1 / 3);
  page("seconds").textContent = Math.max(0, Math.ceil(timeLeft / 1000));
}

// ---------- Online ----------

const STATUS_TEXTS = {
  opening: "Opening a room...",
  joining: "Connecting to your friend...",
  waiting: "Waiting for your friend to join.",
  connected: "Connected.",
  "other-version": "You and your friend have different versions of the game. Both reload the page and try again.",
  "wrong-code": "No open room has this code. Check it and try again.",
  full: "This room is full. Two players are already in it.",
  failed: "Can't connect. Check your internet and try again.",
  reconnecting: "Connection lost. Trying again...",
  left: "Your friend left. Keep this page open: the game goes on if they come back.",
};

function showOnlineStatus(status) {
  const text = STATUS_TEXTS[status];
  page("online-status").textContent = text;
  // The code stays visible, also when the window with the link is closed.
  const code = status === "waiting" ? ` Room code: ${page("room-code").textContent}` : "";
  page("bar-text").textContent = status === "connected" ? "" : text + code;
  page("talk").hidden = status !== "connected";
  page("online-bar").hidden = mode !== "online";
}

function openOnline() {
  leaveRoom();
  page("online-status").textContent = "";
  page("room-info").hidden = true;
  page("online-choices").hidden = false;
  page("create-room").before(page("settings"));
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
  match = readSettings();
  startAsHost(1);
  page("online-choices").hidden = true;
  showOnlineStatus("opening");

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
      if (message.type === "say") showSaying(2, message.index);
      if (message.type === "hello") {
        friendName = cleanName(message.name);
        showAll();
      }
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
  room.send({ type: "start", ...start, match, name: readName(), rules: RULES });
}

function joinGame(code) {
  mode = "online";
  me = 2;
  startGame(); // an empty board until the host sends the real game
  page("online-choices").hidden = true;
  showOnlineStatus("joining");

  setRoomInAddress(code);
  room = joinRoom(code, getGuestId(), {
    onStatus(status) {
      connected = status === "connected";
      if (connected) {
        page("online").close();
        room.send({ type: "hello", name: readName() });
      }
      if (connected || status === "left" || status === "reconnecting") showOnlineStatus(status);
      else onlineFailed(status);
      startTurn();
    },
    onMessage(message) {
      if (message.type === "start") receiveStart(message);
      if (message.type === "say") showSaying(1, message.index);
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
  if (message.rules !== RULES) return onlineFailed("other-version");
  const received = gameFromStart(message);
  if (!received) return;
  match = received.match;
  friendName = cleanName(message.name);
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

// ---------- Messages to your friend ----------

const sayingTimers = {};

function say(index) {
  if (!connected) return;
  room.send({ type: "say", index });
  showSaying(me, index);
  // One at a time, so nobody can flood the other side.
  page("talk").querySelectorAll("button").forEach((button) => { button.disabled = true; });
  setTimeout(() => {
    page("talk").querySelectorAll("button").forEach((button) => { button.disabled = false; });
  }, 1500);
}

function showSaying(player, index) {
  if (!Object.hasOwn(SAYINGS, index)) return;
  const bubble = page(`side-${player}`).querySelector(".bubble");
  bubble.textContent = SAYINGS[index];
  bubble.hidden = false;
  if (player !== me) playMessage();
  clearTimeout(sayingTimers[player]);
  sayingTimers[player] = setTimeout(() => { bubble.hidden = true; }, SAYING_TIME);
}

// The host starts the rematch. The guest asks for it.
function askRematch() {
  if (!connected) return;
  if (me === 2) return room.send({ type: "rematch" });
  match = nextMatch(match, game.winner);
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
  if (mode === "online") return player === me ? "You" : friendName || "Friend";
  if (!againstComputer()) return `Player ${player}`;
  return player === HUMAN ? "You" : "Computer";
}

function showAll(slidColumn = null) {
  document.body.classList.toggle("is-online", mode === "online");
  document.body.dataset.turn = game.isOver ? game.winner ?? 0 : game.player;
  // On a phone your own gates stay under the board. Two players take turns there.
  document.body.dataset.bottom = mode === "online" ? me : againstComputer() ? HUMAN : game.player;
  page("message").textContent = nextText();
  page("result").textContent = lastTry ? resultText() : "Pick a gate, then click a column.";
  showSide(1);
  showSide(2);
  showInputs(slidColumn);
  showSockets();
  showBoard();
  page("rematch").hidden = !game.isOver;
  page("rematch").textContent = againText();
  page("rematch").disabled = mode === "online" && !connected;
}

const isYou = (player) => (mode === "online" ? player === me : againstComputer() && player === HUMAN);

function againText() {
  if (match.target === 1) return mode === "online" ? "Rematch" : "Play again";
  return matchWinner(match, game.winner) ? "New match" : "Next game";
}

function nextText() {
  if (game.winner) {
    const what = match.target > 1 && matchWinner(match, game.winner) ? " the match" : "";
    return isYou(game.winner) ? `You win${what}!` : `${playerName(game.winner)} wins${what}!`;
  }
  if (game.isOver) return "The board is full. It's a draw.";
  if (before && lastTry.isRoundOver) return "New gates";
  const digit = digitOf(game.player);
  if (isComputerTurn()) return `The computer needs a ${digit}`;
  if (mode === "online" && !connected) return "Waiting for your friend";
  if (isFriendTurn()) return `${friendName || "Your friend"} needs a ${digit}`;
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
  const active = !game.isOver && !before && game.player === player;
  const side = page(`side-${player}`);
  side.classList.toggle("active", active);
  // A name can come from the other player, so it is never used as HTML.
  side.querySelector(".name b").textContent = playerName(player);
  const wins = scoreAfter(match, game.winner)[player];
  side.querySelector(".wins").innerHTML = match.target === 1 ? "" :
    `<span class="points" role="img" aria-label="${wins} of ${match.target} wins">${
      Array.from({ length: match.target }, (_, i) => `<i class="${i < wins ? "won" : ""}"></i>`).join("")}</span>`;

  const gates = (before ?? game).hands[player];
  side.querySelectorAll(".hand button").forEach((button, index) => {
    const place = gates.findIndex((gate) => gate.type === GATE_NAMES[index] && !gate.used);
    const isSelected = active && place === selected;
    button.classList.toggle("owned", place >= 0);
    button.classList.toggle("selected", isSelected);
    button.setAttribute("aria-pressed", isSelected);
    button.disabled = place < 0 || !active || !canChoose();
  });
}

let shownInputs = "";

// Only drawn again when they change or slide, so that picking a gate does not cut off
// the sliding.
function showInputs(slidColumn) {
  const { inputs, nextInputs } = before ?? game;
  const key = [...inputs, ...nextInputs].join("");
  if (key === shownInputs && slidColumn === null) return;
  shownInputs = key;
  page("inputs").innerHTML = inputsSvg(inputs, nextInputs, slidColumn);
}

function showSockets() {
  const gates = [];
  if (aim !== null) gates.push({ type: hand()[selected].type, column: aim });
  if (lastTry && (before || game.isOver)) gates.push(lastTry);
  page("sockets").innerHTML = socketsSvg((before ?? game).inputs, gates);
}

function showBoard() {
  // Only the newest disc falls, and only the first time it is shown.
  const falling = lastTry !== shownTry ? lastTry : null;
  // Drawing the same board again would restart or stop the animation.
  if (falling || !lastTry) {
    page("board").innerHTML = boardSvg(game.board, { falling, winningCells: game.winningCells });
  }
  if (falling) {
    // The disc lands at 80 % of the fall, see "falling" in draw.js.
    playDrop(falling.output, Math.sqrt((6 - falling.row) * 100) * 0.016);
    if (game.winner) (mode === "two" || isYou(game.winner) ? playWin : playLoss)();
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
  SAYINGS.forEach((text, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = text;
    button.addEventListener("click", () => say(index));
    page("talk").append(button);
  });
  for (const player of [1, 2]) {
    page(`side-${player}`).querySelector(".name").innerHTML =
      `${discSvg(player)}<b></b><span class="wins"></span><span>needs ${digitOf(player)}</span>`;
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

// ---------- Settings ----------

function readSettings() {
  const seconds = Number(page("time").value);
  const target = Number(document.querySelector("input[name=target]:checked").value);
  return createMatch(seconds === NO_LIMIT ? null : seconds, target);
}

const readName = () => cleanName(page("my-name").value);

function showTime() {
  const seconds = Number(page("time").value);
  const text = seconds === NO_LIMIT ? "No limit" : `${seconds} seconds`;
  page("time-text").textContent = text;
  page("time").setAttribute("aria-valuetext", text);
}

function showSound(on) {
  setSound(on);
  page("sound-button").setAttribute("aria-pressed", on);
}

// Remembers the choices in this browser. Some browsers block this, and then
// the game just starts with the normal settings.
function saveSettings() {
  const { seconds, target } = readSettings();
  const sound = page("sound-button").getAttribute("aria-pressed") === "true";
  try {
    localStorage.setItem("logic-four", JSON.stringify({ seconds, target, sound, name: readName() }));
  } catch { /* not saved */ }
}

function loadSettings() {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem("logic-four")) ?? {};
  } catch { /* nothing saved */ }
  if (saved.seconds !== undefined) page("time").value = saved.seconds ?? NO_LIMIT;
  const target = document.querySelector(`input[name=target][value="${Number(saved.target)}"]`);
  if (target) target.checked = true;
  page("my-name").value = cleanName(saved.name);
  showTime();
  showSound(saved.sound !== false);
}

function playAgain() {
  if (mode === "online") askRematch();
  else {
    match = nextMatch(match, game.winner);
    starter = otherPlayer(starter); // starting helps, so take turns
    startGame();
  }
}

function openNewGame() {
  page("new-game").returnValue = "";
  page("modes").before(page("settings"));
  page("new-game").showModal();
}

loadSettings();
page("time").addEventListener("input", showTime);
page("sound-button").addEventListener("click", () => {
  showSound(page("sound-button").getAttribute("aria-pressed") !== "true");
  saveSettings();
});
page("online").addEventListener("close", saveSettings);
page("logo").innerHTML = discSvg(1) + discSvg(2);
makeButtons();
page("rematch").addEventListener("click", playAgain);
page("new-game-button").addEventListener("click", openNewGame);
page("help-button").addEventListener("click", () => page("help").showModal());
page("new-game").addEventListener("close", (event) => {
  const choice = event.target.returnValue;
  if (!choice) return; // cancelled
  saveSettings();
  if (choice === "online") return openOnline();
  leaveRoom();
  mode = choice;
  starter = 1;
  match = readSettings();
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
