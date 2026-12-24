// A match: the time for a turn, how many wins it takes, and the score.
// This file never touches the page.

export const MIN_SECONDS = 5;
export const MAX_SECONDS = 60;
export const TARGETS = [1, 2, 3, 5]; // wins needed for the match

// seconds: time for one turn, or null for no limit.
// score: the wins before the game that is being played now.
export function createMatch(seconds, target) {
  return { seconds, target, score: { 1: 0, 2: 0 } };
}

// The score including the game that just ended. A draw gives no point.
export function scoreAfter(match, winner) {
  const score = { ...match.score };
  if (winner) score[winner]++;
  return score;
}

export function matchWinner(match, winner) {
  return winner && scoreAfter(match, winner)[winner] >= match.target ? winner : null;
}

// The match for the next game. After a finished match it starts at 0 again.
export function nextMatch(match, winner) {
  if (matchWinner(match, winner)) return createMatch(match.seconds, match.target);
  return { ...match, score: scoreAfter(match, winner) };
}

// Checks a match that came from the other player. Returns a clean copy, or null.
export function cleanMatch(match) {
  if (typeof match !== "object" || match === null) return null;
  const { seconds, target, score } = match;
  const isTimeOk = seconds === null ||
    (Number.isInteger(seconds) && seconds >= MIN_SECONDS && seconds <= MAX_SECONDS);
  if (!isTimeOk || !TARGETS.includes(target)) return null;
  const isScoreOk = [1, 2].every((player) =>
    Number.isInteger(score?.[player]) && score[player] >= 0 && score[player] < target);
  if (!isScoreOk) return null;
  return { seconds, target, score: { 1: score[1], 2: score[2] } };
}
