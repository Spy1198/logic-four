// The service worker: keeps a copy of the game, so that it opens without
// internet and always uses files of the same version.
//
// A new version is only used when all its files have arrived and match the
// list below. Do not edit the list: run "node scripts/update-files.js".

const FILES = {
  "index.html": "d7fd9bc415ed9ec0",
  "gates.html": "fedb97fad9b9a2ae",
  "icon.svg": "711b2174b19ebb95",
  "manifest.webmanifest": "95c0116d50f5cd36",
  "css/style.css": "98a59a8fcda3c134",
  "fonts/gabarito-latin-wght-normal.woff2": "780dd129f53815f2",
  "icons/icon-192.png": "efd02541c0814b55",
  "icons/icon-512.png": "f290caa77c8e8318",
  "icons/icon-maskable-512.png": "29ee9562d51291b1",
  "js/app.js": "35886171dbbc7795",
  "js/board.js": "3e08944f227e96e8",
  "js/computer.js": "b9c09ed49eba1284",
  "js/draw.js": "54f162d053070398",
  "js/game.js": "74fcfcb95afdcb10",
  "js/gates-page.js": "edca7828c142ebad",
  "js/gates.js": "eabcec5a590fac31",
  "js/main.js": "64b7166ac2e3c49a",
  "js/match.js": "666a38e03b6f7581",
  "js/online.js": "b870da4f34d45866",
  "js/random.js": "a933b8e8e99a1897",
  "js/rooms.js": "3fb9dcfce57ec71a",
  "js/sounds.js": "a361f289c3f24bb4",
};

const PREFIX = "logic-four-";
// Any change in a file changes the name.
const CACHE = PREFIX + Object.values(FILES).map((hash) => hash.slice(0, 4)).join("");

async function hashOf(buffer) {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", buffer));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

async function fetchChecked([path, hash]) {
  const response = await fetch(path, { cache: "reload" }); // not an old copy
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  if (await hashOf(await response.clone().arrayBuffer()) !== hash) throw new Error(`${path} is another version`);
  return [path, response];
}

// If one file is wrong, nothing is saved. The browser tries again later.
async function install() {
  const answers = await Promise.all(Object.entries(FILES).map(fetchChecked));
  const cache = await caches.open(CACHE);
  await Promise.all(answers.map(([path, response]) => cache.put(path, response)));
}

async function removeOldVersions() {
  const names = await caches.keys();
  await Promise.all(names.filter((name) => name.startsWith(PREFIX) && name !== CACHE)
    .map((name) => caches.delete(name)));
}

async function answer(request) {
  const cache = await caches.open(CACHE);
  const url = new URL(request.url);
  const path = url.href === self.registration.scope + url.search ? "index.html" : request;
  // ignoreSearch: a room link has ?room=... after the address.
  return await cache.match(path, { ignoreSearch: true }) ?? fetch(request);
}

self.addEventListener("install", (event) => event.waitUntil(install()));
self.addEventListener("activate", (event) => event.waitUntil(removeOldVersions()));
self.addEventListener("fetch", (event) => {
  const isOurs = event.request.method === "GET" && event.request.url.startsWith(self.registration.scope);
  if (isOurs) event.respondWith(answer(event.request));
});
// The page asks for this when the player clicks "Update".
self.addEventListener("message", (event) => {
  if (event.data === "use new version") self.skipWaiting();
});
