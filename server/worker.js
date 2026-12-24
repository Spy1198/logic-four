// Passes the messages of an online game from one player to the other.
//
// It runs on Cloudflare Workers. Every room code has its own Room object.
// Nothing is stored: a room only exists while somebody is connected.
//
//   wss://.../ABCDE?role=host&id=123    opens a room
//   wss://.../ABCDE?role=guest&id=456   joins it
//
// The server sends { from: "server", status } and { from: "player", message }.

import { DurableObject } from "cloudflare:workers";
import { CLOSE_CODES, cleanCode } from "../js/rooms.js";

const PLAYED_FROM = [/^https:\/\/spy1198\.github\.io$/, /^http:\/\/localhost(:\d+)?$/];
const LONGEST_MESSAGE = 8000; // characters
const MOST_MESSAGES = 60; // in one period
const PERIOD = 10000; // milliseconds
const SILENT_AFTER = 40000; // players send a "ping" every 10 seconds
const OPEN = 1;

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") ?? "";
    if (!PLAYED_FROM.some((allowed) => allowed.test(origin))) {
      return new Response("Only for Logic Four.", { status: 403 });
    }
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("This server only accepts WebSockets.", { status: 426 });
    }
    const url = new URL(request.url);
    const code = cleanCode(url.pathname.slice(1));
    const role = url.searchParams.get("role");
    const isIdOk = /^\d{1,30}$/.test(url.searchParams.get("id") ?? "");
    if (!code || !["host", "guest"].includes(role) || !isIdOk) {
      return new Response("Not a room.", { status: 400 });
    }
    const visitor = request.headers.get("CF-Connecting-IP") ?? "unknown";
    const { success } = await env.LIMIT.limit({ key: visitor });
    if (!success) return new Response("Too many tries. Wait a moment.", { status: 429 });

    return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(request);
  },
};

export class Room extends DurableObject {
  counts = new WeakMap(); // socket -> { since, messages }

  constructor(ctx, env) {
    super(ctx, env);
    // Answered by Cloudflare itself, so a quiet room can sleep.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  fetch(request) {
    const query = new URL(request.url).searchParams;
    const role = query.get("role");
    const id = query.get("id");
    const [client, server] = Object.values(new WebSocketPair());

    const old = this.player(role);
    const isSamePlayer = old?.deserializeAttachment().id === id;
    let refusal = null;
    if (old && !isSamePlayer) refusal = role === "host" ? "taken" : "full";
    else if (role === "guest" && !this.player("host")) refusal = "noRoom";
    if (refusal) {
      server.accept();
      server.close(CLOSE_CODES[refusal], refusal);
      return new Response(null, { status: 101, webSocket: client });
    }

    this.ctx.acceptWebSocket(server, [role]);
    server.serializeAttachment({ role, id, since: Date.now() });
    // The same player again, after a reload or a lost connection
    old?.close(CLOSE_CODES.replaced, "replaced");

    this.tell(server, "welcome");
    const other = this.player(role === "host" ? "guest" : "host");
    if (other) {
      this.tell(server, "joined");
      this.tell(other, "joined");
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  // The newest open connection of the host or the guest. "except" is skipped.
  // A phone without network never says goodbye, so silent ones do not count.
  player(role, except) {
    const isAlive = (socket) => {
      const heard = this.ctx.getWebSocketAutoResponseTimestamp(socket)?.getTime() ?? 0;
      const { since } = socket.deserializeAttachment();
      return Date.now() - Math.max(heard, since) < SILENT_AFTER;
    };
    return this.ctx.getWebSockets(role)
      .filter((socket) => socket !== except && socket.readyState === OPEN && isAlive(socket))
      .sort((a, b) => b.deserializeAttachment().since - a.deserializeAttachment().since)[0];
  }

  tell(socket, status) {
    socket.send(JSON.stringify({ from: "server", status }));
  }

  isTooFast(socket) {
    const now = Date.now();
    let count = this.counts.get(socket);
    if (!count || now - count.since > PERIOD) count = { since: now, messages: 0 };
    count.messages++;
    this.counts.set(socket, count);
    return count.messages > MOST_MESSAGES;
  }

  webSocketMessage(socket, text) {
    const isTooLong = typeof text !== "string" || text.length > LONGEST_MESSAGE;
    if (isTooLong || this.isTooFast(socket)) return socket.close(CLOSE_CODES.badMessage, "bad message");
    let message;
    try {
      message = JSON.parse(text);
    } catch {
      return;
    }
    const { role } = socket.deserializeAttachment();
    // The other player checks the message before using it.
    this.player(role === "host" ? "guest" : "host")?.send(JSON.stringify({ from: "player", message }));
  }

  webSocketClose(socket) {
    this.leave(socket);
  }

  webSocketError(socket) {
    this.leave(socket);
  }

  leave(socket) {
    const { role } = socket.deserializeAttachment();
    if (this.player(role, socket)) return; // already back on a new connection
    const other = this.player(role === "host" ? "guest" : "host");
    if (other) this.tell(other, "left");
  }
}
