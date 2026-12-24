// Online play for two browsers, using PeerJS (WebRTC).
// This file sends and checks messages. It never touches the page,
// and it does not know the rules: those stay in game.js.
//
// Messages between the players:
//   host  -> guest  { type: "start", seed, starter, moves, match, name }
//   both            { type: "move", turn, place, column }
//   both            { type: "say", index }   (one of the ready-made messages)
//   guest -> host   { type: "hello", name }
//   guest -> host   { type: "rematch" }
//   host  -> guest  { type: "full" }   (somebody else is already playing)

import { COLUMNS, canDrop } from "./board.js";
import { createGame, takeTurn } from "./game.js";
import { cleanMatch } from "./match.js";

// ---------- Room codes ----------

// No 0, O, 1, I or L, because they are easy to mix up.
const CODE_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 5;
const ID_PREFIX = "logic-four-"; // so we do not meet other PeerJS users

export function makeCode(random = Math.random) {
  let code = "";
  for (let i = 0; i < CODE_LENGTH; i++) {
    code += CODE_LETTERS[Math.floor(random() * CODE_LETTERS.length)];
  }
  return code;
}

// Cleans up a typed code. Returns null if it cannot be a room code.
export function cleanCode(text) {
  const code = String(text).trim().toUpperCase();
  const isValid = code.length === CODE_LENGTH &&
    [...code].every((letter) => CODE_LETTERS.includes(letter));
  return isValid ? code : null;
}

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
// Both functions below return { send, close } and report back with:
//   onStatus(status): "waiting", "connected", "left", "wrong-code",
//                     "full" or "failed"
//   onMessage(message): an object from the other player, not checked yet

const JOIN_TIMEOUT = 20000; // milliseconds
const RECONNECT_DELAY = 3000;

const LOST_AFTER = 8000;

// A closed page says goodbye, but a crash or a lost network does not.
// If the connection stays silent for a while, close it ourselves.
function closeWhenLost(connection) {
  let timer;
  connection.peerConnection.addEventListener("iceconnectionstatechange", (event) => {
    clearTimeout(timer);
    if (event.target.iceConnectionState === "disconnected") {
      timer = setTimeout(() => connection.close(), LOST_AFTER);
    }
  });
}

const isMessage = (data) => typeof data === "object" && data !== null;

export function createRoom({ onCode, onStatus, onMessage }) {
  let peer;
  let guest = null; // the connection to the other player
  let closed = false;

  function openRoom() {
    const code = makeCode();
    peer = new globalThis.Peer(ID_PREFIX + code);
    let hasOpened = false;

    peer.on("open", () => {
      if (hasOpened) return; // back after a lost connection to the server
      hasOpened = true;
      onCode(code);
      onStatus("waiting");
    });
    peer.on("connection", (connection) => {
      connection.on("open", () => welcome(connection));
    });
    peer.on("disconnected", () => {
      // The server is only needed to find each other, so a running game goes
      // on. But the guest may want to come back, so keep the room listed.
      setTimeout(() => {
        if (!closed && !peer.destroyed) peer.reconnect();
      }, RECONNECT_DELAY);
    });
    peer.on("error", (error) => {
      if (closed || hasOpened) return;
      peer.destroy();
      if (error.type === "unavailable-id") openRoom(); // code in use, try another
      else onStatus("failed");
    });
  }

  function welcome(connection) {
    if (closed) return;
    // After a reload the old connection can look alive for a while. The guest
    // sends the same guestId again, so we know it is not a third person.
    const guestId = connection.metadata?.guestId;
    const isSameGuest = typeof guestId === "string" && guestId === guest?.metadata?.guestId;
    if (guest && !isSameGuest) {
      connection.send({ type: "full" });
      setTimeout(() => connection.close(), 1000); // give the message time to arrive
      return;
    }

    const oldConnection = guest;
    guest = connection;
    closeWhenLost(connection);
    oldConnection?.close();

    connection.on("data", (data) => {
      if (connection === guest && isMessage(data)) onMessage(data);
    });
    connection.on("close", () => {
      if (connection !== guest || closed) return;
      guest = null;
      onStatus("left");
    });
    onStatus("connected");
  }

  openRoom();
  return {
    send: (message) => guest?.send(message),
    close() {
      closed = true;
      peer.destroy();
    },
  };
}

export function joinRoom(code, guestId, { onStatus, onMessage }) {
  let connection = null;
  let connected = false;
  let finished = false;

  const peer = new globalThis.Peer();

  // Report the last status and stop.
  function finish(status) {
    if (finished) return;
    finished = true;
    clearTimeout(timeout);
    peer.destroy();
    onStatus(status);
  }

  const timeout = setTimeout(() => finish("failed"), JOIN_TIMEOUT);

  peer.on("open", () => {
    if (connection) return;
    connection = peer.connect(ID_PREFIX + code, {
      reliable: true,
      serialization: "json",
      metadata: { guestId },
    });
    connection.on("data", (data) => {
      if (finished || !isMessage(data)) return;
      if (data.type === "full") return finish("full");
      if (!connected) {
        connected = true;
        clearTimeout(timeout);
        closeWhenLost(connection);
        onStatus("connected");
      }
      onMessage(data);
    });
    connection.on("close", () => finish(connected ? "left" : "failed"));
  });
  peer.on("error", (error) => {
    if (error.type === "peer-unavailable") finish("wrong-code");
    else if (!connected) finish("failed");
  });

  return {
    send: (message) => {
      if (connected && !finished) connection.send(message);
    },
    close() {
      finished = true;
      clearTimeout(timeout);
      peer.destroy();
    },
  };
}
