import { Chess, type Square } from "chess.js";

export function sanToRu(san: string): string {
  return san
    .replaceAll("O-O-O", "0-0-0")
    .replaceAll("O-O", "0-0")
    .replaceAll("N", "К")
    .replaceAll("B", "С")
    .replaceAll("R", "Л")
    .replaceAll("Q", "Ф")
    .replaceAll("K", "Кр")
    .replaceAll("x", ":");
}

/** Chess.com lines are SAN. Lichess exports UCI. Either form is accepted. */
export function applyMove(chess: Chess, token: string) {
  const text = token.trim();
  if (/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(text)) return playUci(chess, text);
  return chess.move(text);
}

export function playUci(chess: Chess, uci: string) {
  const from = uci.slice(0, 2);
  const to = uci.slice(2, 4);
  const promotion = uci.length > 4 ? uci[4] : undefined;
  return chess.move({ from, to, promotion });
}

export function uciOf(from: string, to: string, promotion?: string): string {
  return `${from}${to}${promotion ?? ""}`;
}

export function solverColor(fen: string): "white" | "black" {
  return fen.split(" ")[1] === "w" ? "black" : "white";
}

export function needsPromotion(fen: string, from: string, to: string): boolean {
  const chess = new Chess(fen);
  const piece = chess.get(from as Square);
  if (!piece || piece.type !== "p") return false;
  if (piece.color === "w" && to[1] !== "8") return false;
  if (piece.color === "b" && to[1] !== "1") return false;
  return chess.moves({ square: from as Square, verbose: true }).some((move) => move.to === to && move.promotion);
}

export function sanOfUci(fen: string, uci: string): string | null {
  if (!uci || uci === "(none)") return null;
  try {
    const chess = new Chess(fen);
    return playUci(chess, uci).san;
  } catch {
    return null;
  }
}
