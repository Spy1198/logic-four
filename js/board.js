// The board: dropping discs and finding four in a row.
// This file never touches the page.
//
// A board is a list of 7 columns. Each column is a list of discs, from the
// bottom up. A disc is the number of its player: 1 or 2.
// So board[3][0] is the bottom disc of the centre column.

export const COLUMNS = 7;
export const ROWS = 6;

export function createBoard() {
  return Array.from({ length: COLUMNS }, () => []);
}

export function canDrop(board, column) {
  return board[column].length < ROWS;
}

// Puts a disc in a column and returns the row where it lands.
export function drop(board, column, player) {
  if (!canDrop(board, column)) throw new Error(`Column ${column} is full`);
  board[column].push(player);
  return board[column].length - 1;
}

// Takes the top disc away again. The computer player uses this to "unthink".
export function undo(board, column) {
  board[column].pop();
}

export function isFull(board) {
  return board.every((discs) => discs.length === ROWS);
}

// Right, up, and the two diagonals.
const DIRECTIONS = [[1, 0], [0, 1], [1, 1], [1, -1]];

// Every group of four cells that could win. Each cell is [column, row].
export const LINES = [];
for (let column = 0; column < COLUMNS; column++) {
  for (let row = 0; row < ROWS; row++) {
    for (const [right, up] of DIRECTIONS) {
      const line = [0, 1, 2, 3].map((n) => [column + n * right, row + n * up]);
      const [lastColumn, lastRow] = line[3];
      if (lastColumn < COLUMNS && lastRow >= 0 && lastRow < ROWS) {
        LINES.push(line);
      }
    }
  }
}

// LINES_THROUGH[column][row] holds only the lines that use that cell.
// After a drop, only these lines can be new wins.
const LINES_THROUGH = Array.from({ length: COLUMNS }, (_, column) =>
  Array.from({ length: ROWS }, (_, row) =>
    LINES.filter((line) => line.some(([c, r]) => c === column && r === row))
  )
);

// If the top disc of this column makes four in a row, returns those
// four cells. Otherwise returns null.
export function findWin(board, column) {
  const row = board[column].length - 1;
  if (row < 0) return null;
  const player = board[column][row];
  const isWin = (line) => line.every(([c, r]) => board[c][r] === player);
  return LINES_THROUGH[column][row].find(isWin) ?? null;
}
