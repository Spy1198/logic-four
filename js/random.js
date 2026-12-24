// A small seeded random number generator (the well-known "mulberry32").
// The same seed always gives the same numbers, so tests and measurements
// can be repeated exactly. Math.random() cannot do that.

export function createRandom(seed) {
  let state = seed >>> 0;

  // Returns a number from 0 (included) to 1 (not included).
  return function random() {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

// A whole number from min to max, both included.
export function randomInt(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}

export function randomItem(random, list) {
  return list[randomInt(random, 0, list.length - 1)];
}
