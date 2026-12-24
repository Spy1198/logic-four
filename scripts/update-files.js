// Writes the list of files with their hashes into sw.js.
// Run it before every commit that changes the game:
//   node scripts/update-files.js
// The tests fail if it was forgotten.

import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const folders = ["css", "fonts", "icons", "js"];
const single = ["index.html", "gates.html", "icon.svg", "manifest.webmanifest"];

export function withFileList(worker) {
  const paths = [
    ...single,
    ...folders.flatMap((folder) => readdirSync(new URL(folder, root))
      .filter((name) => /\.(css|js|png|woff2)$/.test(name)).sort()
      .map((name) => `${folder}/${name}`)),
  ];
  const lines = paths.map((path) => {
    const hash = createHash("sha256").update(readFileSync(new URL(path, root))).digest("hex");
    return `  "${path}": "${hash.slice(0, 16)}",`;
  });
  return worker.replace(/const FILES = \{[^}]*\};/, `const FILES = {\n${lines.join("\n")}\n};`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = new URL("sw.js", root);
  writeFileSync(file, withFileList(readFileSync(file, "utf8")));
  console.log("sw.js is up to date.");
}
