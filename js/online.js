// Online play for two browsers. The messages go through the small server in
// server/worker.js, so it works on every network that can open the page.
// This file sends and checks messages. It never touches the page,
// and it does not know the rules: those stay in game.js.
//
// Messages between the players:
//   host  -> guest  { type: "start", seed, starter, moves, match, name, rules }
//   both            { type: "move", turn, place, column }
//   both            { type: "say", index }   (one of the ready-made messages)
//   guest -> host   { type: "hello", name }
//   guest -> host   { type: "rematch" }

import { COLUMNS, canDrop } from "./board.js";
import { createGame, takeTurn } from "./game.js";
import { cleanMatch } from "./match.js";
import { CLOSE_CODES, makeCode } from "./rooms.js";

const NAME_LENGTH = 12;

// A name for the screen. Empty if it is not usable.
export function cleanName(name) {
  if (typeof name !== "string") return "";
  return [...name.replace(/\s+/g, " ").trim()].slice(0, NAME_LENGTH).join("");
}

// ---------- Checking messages ----------
// Never trust a message: the other side could send anything.

// True if this move is allowed right now. "sender" is player 1 or 2.
export function isValidMove(game, move, sender) {
  if (typeof move !== "object" || move === null) return false;
  const { turn, place, column } = move;
  if (game.isOver || game.player !== sender || turn !== game.turn) return false;
  if (!Number.isInteger(column) || column < 0 || column >= COLUMNS) return false;
  if (!canDrop(game.board, column)) return false;
  const gate = Number.isInteger(place) ? game.hands[sender][place] : undefined;
  return gate !== undefined && !gate.used;
}

// Builds the game from a "start" message by playing its moves again.
// Returns { game, moves, lastTry, match }, or null if anything is wrong.
export function gameFromStart(message) {
  const { seed, starter, moves } = message;
  if (!Number.isSafeInteger(seed)) return null;
  if (starter !== 1 && starter !== 2) return null;
  if (!Array.isArray(moves)) return null;
  const match = cleanMatch(message.match);
  if (!match) return null;

  const game = createGame(seed, starter);
  let lastTry = null;
  for (const move of moves) {
    if (!isValidMove(game, move, game.player)) return null;
    lastTry = takeTurn(game, move.place, move.column);
  }
  return { game, moves, lastTry, match };
}

// ---------- Connecting ----------
//
// createRoom and joinRoom return { send, close } and report back with:
//   onStatus(status): "waiting", "connected", "left", "reconnecting",
//                     "wrong-code", "full" or "failed"
//   onMessage(message): an object from the other player, not checked yet

const ROOM_SERVER = "wss://logic-four-rooms.spy1198.workers.dev";

const OPEN_TIMEOUT = 15000; // milliseconds
const JOIN_TIMEOUT = 20000;
const PING_EVERY = 10000;
const LOST_AFTER = 25000; // without any answer
const RETRY_DELAY = 3000;
const RETRY_FOR = 90000;

const newId = () => String(Math.random()).slice(2);
const isMessage = (data) => typeof data === "object" && data !== null;

// One connection to the server. After a lost connection it tries again for a
// while, with the same id, so the server knows it is the same player.
//   onServer(status): "welcome", "joined" or "left"
//   onLost():         the connection is gone, trying again
//   onEnd(closeCode): refused by the server, or gave up trying
function connect({ role, code, id, onServer, onMessage, onLost, onEnd }) {
  let socket = null;
  let wasWelcome = false;
  let lostSince = null;
  let ended = false;
  let timer; // the next ping, retry or timeout
  let lastHeard;

  function open() {
    const mine = new WebSocket(`${ROOM_SERVER}/${code}?role=${role}&id=${id}`);
    socket = mine;
    timer = setTimeout(() => lose(mine), OPEN_TIMEOUT);

    mine.addEventListener("open", () => {
      if (mine !== socket) return;
      clearTimeout(timer);
      lastHeard = Date.now();
      timer = setInterval(() => {
        if (Date.now() - lastHeard > LOST_AFTER) lose(mine);
        else mine.send("ping");
      }, PING_EVERY);
    });
    mine.addEventListener("message", (event) => {
      if (mine !== socket) return;
      lastHeard = Date.now();
      if (event.data === "pong") return;
      const { from, status, message } = JSON.parse(event.data);
      if (from === "player" && isMessage(message)) onMessage(message);
      if (from !== "server") return;
      if (status === "welcome") {
        wasWelcome = true;
        lostSince = null;
      }
      onServer(status);
    });
    mine.addEventListener("close", (event) => lose(mine, event.code));
  }

  function lose(lost, closeCode) {
    if (lost !== socket || ended) return; // an old connection
    stop();
    const now = Date.now();
    const isFirst = lostSince === null;
    lostSince ??= now;
    const isOver = !wasWelcome || closeCode === CLOSE_CODES.replaced ||
      closeCode === CLOSE_CODES.badMessage || now - lostSince > RETRY_FOR;
    if (isOver) {
      ended = true;
      onEnd(closeCode);
      return;
    }
    timer = setTimeout(open, RETRY_DELAY);
    if (isFirst) onLost();
  }

  // Timeouts and intervals share their ids, so one call clears both.
  function stop() {
    clearTimeout(timer);
    const old = socket;
    socket = null;
    old?.close();
  }

  open();
  return {
    send(message) {
      if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
    },
    close() {
      ended = true;
      stop();
    },
  };
}

export function createRoom({ onCode, onStatus, onMessage }) {
  const id = newId();
  let connection;

  function openRoom() {
    const code = makeCode();
    let isListed = false;
    connection = connect({
      role: "host", code, id, onMessage,
      onServer(status) {
        if (status === "welcome" && !isListed) onCode(code);
        if (status === "welcome") {
          isListed = true;
          onStatus("waiting");
        }
        if (status === "joined") onStatus("connected");
        if (status === "left") onStatus("left");
      },
      onLost: () => onStatus("reconnecting"),
      onEnd(closeCode) {
        if (closeCode === CLOSE_CODES.taken) openRoom(); // code in use, try another
        else onStatus("failed");
      },
    });
  }

  openRoom();
  return {
    send: (message) => connection.send(message),
    close: () => connection.close(),
  };
}

const REFUSALS = { [CLOSE_CODES.noRoom]: "wrong-code", [CLOSE_CODES.full]: "full" };

export function joinRoom(code, guestId, { onStatus, onMessage }) {
  let connected = false; // true after the first message of the host
  const connection = connect({
    role: "guest", code, id: guestId,
    onServer(status) {
      if (status !== "left") return;
      connected = false;
      onStatus("left");
    },
    onMessage(message) {
      if (!connected) {
        connected = true;
        clearTimeout(timeout);
        onStatus("connected");
      }
      onMessage(message);
    },
    onLost() {
      connected = false;
      onStatus("reconnecting");
    },
    onEnd(closeCode) {
      clearTimeout(timeout);
      onStatus(REFUSALS[closeCode] ?? "failed");
    },
  });
  const timeout = setTimeout(() => {
    connection.close();
    onStatus("failed");
  }, JOIN_TIMEOUT);

  return {
    send: (message) => connection.send(message),
    close() {
      clearTimeout(timeout);
      connection.close();
    },
  };
}
