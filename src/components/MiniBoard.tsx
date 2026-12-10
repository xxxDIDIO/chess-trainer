import { Chess } from "chess.js";

const GLYPH: Record<string, string> = { p: "♟", n: "♞", b: "♝", r: "♜", q: "♛", k: "♚" };

export function MiniBoard({ fen }: { fen: string }) {
  const board = new Chess(fen).board();
  return (
    <div className="mini-board" data-fen={fen} role="img" aria-label="Позиция главы">
      {board.map((rank, row) => rank.map((piece, col) => (
        <i key={`${row}${col}`} className={`${(row + col) % 2 === 0 ? "l" : "d"} ${piece?.color === "w" ? "w" : "b"}`}>
          {piece ? GLYPH[piece.type] : ""}
        </i>
      )))}
    </div>
  );
}
