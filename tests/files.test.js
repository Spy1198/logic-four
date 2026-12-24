import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { withFileList } from "../scripts/update-files.js";

test("the file list in sw.js is up to date", () => {
  const worker = readFileSync(new URL("../sw.js", import.meta.url), "utf8");
  assert.equal(worker === withFileList(worker), true, "Run: node scripts/update-files.js");
});
