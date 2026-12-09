import { writeFileSync } from "node:fs";
import { Chess } from "chess.js";

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(20261209);
const squares = [];
for (let rank = 1; rank <= 8; rank += 1) {
  for (const file of "abcdefgh") squares.push(`${file}${rank}`);
}

function pick(n) {
  const copy = squares.slice();
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const index = Math.floor(rand() * copy.length);
    out.push(copy.splice(index, 1)[0]);
  }
  return out;
}

function kingDist(a, b) {
  return Math.max(
    Math.abs(a.charCodeAt(0) - b.charCodeAt(0)),
    Math.abs(Number(a[1]) - Number(b[1])),
  );
}

function fenOf(whiteKing, pieceSquare, piece, blackKing) {
  const board = Array.from({ length: 8 }, () => Array(8).fill(null));
  const place = (square, char) => {
    const file = square.charCodeAt(0) - 97;
    const rank = Number(square[1]);
    board[8 - rank][file] = char;
  };
  place(whiteKing, "K");
  place(pieceSquare, piece);
  place(blackKing, "k");
  const rows = board.map((row) => {
    let text = "";
    let empty = 0;
    for (const cell of row) {
      if (!cell) {
        empty += 1;
        continue;
      }
      if (empty) {
        text += empty;
        empty = 0;
      }
      text += cell;
    }
    if (empty) text += empty;
    return text;
  });
  return `${rows.join("/")} w - - 0 1`;
}

function make(piece, count) {
  const found = [];
  const seen = new Set();
  let guard = 0;
  while (found.length < count && guard < 300000) {
    guard += 1;
    const [whiteKing, pieceSquare, blackKing] = pick(3);
    if (kingDist(whiteKing, blackKing) <= 1) continue;
    if (kingDist(blackKing, pieceSquare) <= 1 && kingDist(whiteKing, pieceSquare) !== 1) continue;
    const fen = fenOf(whiteKing, pieceSquare, piece, blackKing);
    if (seen.has(fen)) continue;
    try {
      const chess = new Chess(fen);
      if (chess.isGameOver() || chess.isCheck()) continue;
      if (chess.isAttacked(pieceSquare, "b") && !chess.isAttacked(pieceSquare, "w")) continue;
      const board = chess.board().flat().filter(Boolean);
      if (board.length !== 3) continue;
      seen.add(fen);
      found.push(fen);
    } catch {
      continue;
    }
  }
  if (found.length < count) {
    throw new Error(`only generated ${found.length} ${piece} positions`);
  }
  return found;
}

const data = { queen: make("Q", 36), rook: make("R", 36) };
writeFileSync(new URL("../src/data/matePositions.json", import.meta.url), JSON.stringify(data, null, 2));
console.log(`queen ${data.queen.length}, rook ${data.rook.length}`);
