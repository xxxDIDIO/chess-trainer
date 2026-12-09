import { Chess } from "chess.js";
import { playUci } from "./notation";

export type Mark = "best" | "good" | "inaccuracy" | "mistake" | "blunder";

export type SearchInfo = {
  bestmove: string;
  ponder?: string;
  cp: number | null;
  mate: number | null;
  depth: number;
  pv: string[];
};

export type ReplayMove = {
  from: string;
  to: string;
  promotion?: string;
  san: string;
  color: "w" | "b";
};

export const MARK_LABEL: Record<Mark, string> = {
  best: "лучший",
  good: "хорошо",
  inaccuracy: "неточность",
  mistake: "ошибка",
  blunder: "зевок",
};

export function parseInfo(line: string): Omit<SearchInfo, "bestmove" | "ponder"> | null {
  if (!line.startsWith("info ") || !line.includes(" score ")) return null;
  if (line.includes(" lowerbound") || line.includes(" upperbound")) return null;
  const mate = line.match(/\bscore mate (-?\d+)/);
  const cp = line.match(/\bscore cp (-?\d+)/);
  if (!mate && !cp) return null;
  const depth = Number(line.match(/\bdepth (\d+)/)?.[1] ?? 0);
  const pv = line.match(/\bpv (.+)$/)?.[1]?.trim().split(/\s+/) ?? [];
  return {
    depth,
    cp: cp ? Number(cp[1]) : null,
    mate: mate ? Number(mate[1]) : null,
    pv,
  };
}

export function whiteEvalToCp(cp: number | null, mate: number | null): number | null {
  if (mate != null) {
    const sign = mate > 0 ? 1 : -1;
    return sign * (10000 - Math.min(99, Math.abs(mate)));
  }
  return cp;
}

export function winPercent(cp: number): number {
  const clamped = Math.max(-1500, Math.min(1500, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
}

export function moveAccuracy(beforeWhite: number, afterWhite: number, color: "w" | "b"): number {
  const sign = color === "w" ? 1 : -1;
  const before = winPercent(sign * beforeWhite);
  const after = winPercent(sign * afterWhite);
  const raw = 103.1668 * Math.exp(-0.04354 * (before - after)) - 3.1669;
  return Math.max(0, Math.min(100, raw));
}

export function classifyLoss(loss: number, sameMove: boolean): Mark {
  if (sameMove || loss <= 20) return "best";
  if (loss < 50) return "good";
  if (loss < 100) return "inaccuracy";
  if (loss < 250) return "mistake";
  return "blunder";
}

export function whiteShare(cp: number | null, mate: number | null): number {
  if (mate != null) return mate > 0 ? 96 : 4;
  if (cp == null) return 50;
  return winPercent(cp);
}

export function formatEval(cp: number | null, mate: number | null): string {
  if (mate != null) return mate > 0 ? `+М${Math.abs(mate)}` : `−М${Math.abs(mate)}`;
  if (cp == null) return "…";
  const pawns = cp / 100;
  const abs = Math.abs(pawns).toFixed(1);
  if (pawns > 0.05) return `+${abs}`;
  if (pawns < -0.05) return `−${abs}`;
  return "0.0";
}

export function replayPgn(pgn: string): { fens: string[]; moves: ReplayMove[] } {
  const loaded = new Chess();
  loaded.loadPgn(pgn);
  const history = loaded.history({ verbose: true });
  const headers = loaded.getHeaders();
  const startFen = headers.SetUp === "1" && headers.FEN ? headers.FEN : undefined;
  const replay = new Chess(startFen);
  const fens = [replay.fen()];
  const moves: ReplayMove[] = history.map((move) => {
    replay.move({ from: move.from, to: move.to, promotion: move.promotion });
    fens.push(replay.fen());
    return {
      from: move.from,
      to: move.to,
      promotion: move.promotion,
      san: move.san,
      color: move.color,
    };
  });
  return { fens, moves };
}

export function assessMove(
  before: SearchInfo | null,
  after: SearchInfo | null,
  move: ReplayMove,
): { mark: Mark; loss: number } | null {
  if (!before || !after) return null;
  const beforeCp = whiteEvalToCp(before.cp, before.mate);
  const afterCp = whiteEvalToCp(after.cp, after.mate);
  if (beforeCp == null || afterCp == null) return null;
  const sign = move.color === "w" ? 1 : -1;
  const loss = sign * beforeCp - sign * afterCp;
  const played = move.from + move.to + (move.promotion ?? "");
  const same = played === before.bestmove || played === before.pv[0];
  return { mark: classifyLoss(loss, same), loss };
}

export function summarizeReview(moves: ReplayMove[], evals: (SearchInfo | null)[], player: "w" | "b") {
  const marks: (Mark | null)[] = [];
  const accuracies: number[] = [];
  let blunders = 0;
  let mistakes = 0;
  let inaccuracies = 0;
  moves.forEach((move, index) => {
    if (move.color !== player) {
      marks.push(null);
      return;
    }
    const before = evals[index];
    const after = evals[index + 1];
    const assessed = assessMove(before, after, move);
    marks.push(assessed?.mark ?? null);
    if (!assessed || !before || !after) return;
    if (assessed.mark === "blunder") blunders += 1;
    if (assessed.mark === "mistake") mistakes += 1;
    if (assessed.mark === "inaccuracy") inaccuracies += 1;
    const beforeCp = whiteEvalToCp(before.cp, before.mate);
    const afterCp = whiteEvalToCp(after.cp, after.mate);
    if (beforeCp == null || afterCp == null) return;
    accuracies.push(moveAccuracy(beforeCp, afterCp, move.color));
  });
  const accuracy = accuracies.length
    ? Math.round(accuracies.reduce((sum, value) => sum + value, 0) / accuracies.length)
    : null;
  return { marks, accuracy, blunders, mistakes, inaccuracies };
}

export function uciLooksLegal(fen: string, uci: string): boolean {
  try {
    playUci(new Chess(fen), uci);
    return true;
  } catch {
    return false;
  }
}
