// Things that both the game and the server need to know about rooms.

// No 0, O, 1, I or L, because they are easy to mix up.
const CODE_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 5;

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

// Why the server closed a connection. 4000 and up are free to use.
export const CLOSE_CODES = {
  replaced: 4001, // the same player connected again
  taken: 4002, // somebody else has a room with this code
  full: 4003, // two players are already in the room
  noRoom: 4004,
  badMessage: 4008,
};
