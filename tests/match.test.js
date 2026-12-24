import test from "node:test";
import assert from "node:assert/strict";
import { cleanMatch, createMatch, matchWinner, nextMatch, scoreAfter } from "../js/match.js";

test("first to 2: a draw gives no point, and the second win ends the match", () => {
  let match = createMatch(20, 2);
  match = nextMatch(match, 1);
  match = nextMatch(match, null);
  match = nextMatch(match, 2);
  assert.deepEqual(match.score, { 1: 1, 2: 1 });
  assert.equal(matchWinner(match, null), null);
  assert.equal(matchWinner(match, 2), 2);
  assert.deepEqual(scoreAfter(match, 2), { 1: 1, 2: 2 });
  assert.deepEqual(nextMatch(match, 2), createMatch(20, 2));
});

test("a match from the other player is checked", () => {
  const good = { seconds: 15, target: 3, score: { 1: 2, 2: 0 } };
  assert.deepEqual(cleanMatch({ ...good, extra: 1 }), good);
  assert.ok(cleanMatch({ ...good, seconds: null }));
  for (const bad of [
    null, 5, { ...good, seconds: 0 }, { ...good, seconds: "15" }, { ...good, seconds: 1000 },
    { ...good, seconds: undefined }, { ...good, target: 4 }, { ...good, score: null },
    { ...good, score: { 1: 3, 2: 0 } }, { ...good, score: { 1: -1, 2: 0 } }, { ...good, score: { 1: 1 } },
  ]) assert.equal(cleanMatch(bad), null);
});
