import { Chess } from "chess.js";
import positions from "../data/matePositions.json";

export type MateKind = "queen" | "rook";
export type MateOutcome = "mate" | "stalemate" | "lost" | "draw" | "play";

export const QUEEN_FENS = positions.queen;
export const ROOK_FENS = positions.rook;

export const MATE_PRESETS: Record<MateKind, { trap: string; mate: string; trapUci: string; mateUci: string }> = {
  queen: {
    trap: "k7/8/K2Q4/8/8/8/8/8 w - - 0 1",
    mate: "k7/8/1QK5/8/8/8/8/8 w - - 0 1",
    trapUci: "d6b6",
    mateUci: "b6b7",
  },
  rook: {
    trap: "k7/8/K7/8/2R5/8/8/8 w - - 0 1",
    mate: "k7/7R/1K6/8/8/8/8/8 w - - 0 1",
    trapUci: "c4b4",
    mateUci: "h7h8",
  },
};

export function fensFor(kind: MateKind): string[] {
  return kind === "queen" ? QUEEN_FENS : ROOK_FENS;
}

export function hasStrongPiece(chess: Chess, kind: MateKind): boolean {
  const type = kind === "queen" ? "q" : "r";
  return chess.board().some((row) => row.some((piece) => piece?.type === type && piece.color === "w"));
}

export function classifyMatePosition(chess: Chess, kind: MateKind): MateOutcome {
  if (chess.isCheckmate()) return "mate";
  if (chess.isStalemate()) return "stalemate";
  if (!hasStrongPiece(chess, kind)) return "lost";
  if (chess.isDraw()) return "draw";
  return "play";
}
