import { Chess, type Square } from "chess.js";

export type SpotGame = { moves: string[]; winner?: string; opening?: string; you: "white" | "black" };

export type SpotReport = {
  games: number;
  openings: { name: string; points: number; games: number }[];
  phases: { opening: number; middle: number; end: number };
  themes: string[];
  lines: string[];
};

export function analyzeGames(games: SpotGame[]): SpotReport {
  const openings = new Map<string, { points: number; games: number }>();
  const phases = { opening: 0, middle: 0, end: 0 };
  const themes = new Map<string, number>();
  for (const game of games) {
    const name = game.opening || openingName(game.moves);
    const bucket = openings.get(name) ?? { points: 0, games: 0 };
    bucket.games += 1;
    bucket.points += score(game);
    openings.set(name, bucket);
    if (lost(game)) {
      const ply = game.moves.length;
      if (ply < 20) phases.opening += 1;
      else if (ply < 40) phases.middle += 1;
      else phases.end += 1;
    }
    for (const theme of blunderThemes(game)) themes.set(theme, (themes.get(theme) ?? 0) + 1);
  }
  const ranked = [...themes.entries()].sort((a, b) => b[1] - a[1]).map(([theme]) => theme).slice(0, 3);
  const lines = summaryLines({ games: games.length, openings, phases, themes: ranked });
  return {
    games: games.length,
    openings: [...openings.entries()]
      .map(([name, row]) => ({ name, ...row }))
      .sort((a, b) => a.points / a.games - b.points / b.games)
      .slice(0, 4),
    phases,
    themes: ranked.length ? ranked : ["hangingPiece", "fork"],
    lines,
  };
}

function score(game: SpotGame): number {
  if (!game.winner) return 1;
  const win = (game.winner === "white" && game.you === "white") || (game.winner === "black" && game.you === "black");
  return win ? 2 : 0;
}

function lost(game: SpotGame): boolean {
  if (!game.winner) return false;
  return !((game.winner === "white" && game.you === "white") || (game.winner === "black" && game.you === "black"));
}

function openingName(moves: string[]): string {
  const start = moves.slice(0, 6).join(" ");
  if (start.startsWith("e4 e5 Nf3 Nc6 Bc4")) return "Итальянская";
  if (start.startsWith("e4 e5 Nf3 Nc6 Bb5")) return "Испанская";
  if (start.startsWith("e4 c5")) return "Сицилианская";
  if (start.startsWith("d4 d5")) return "Ферзевая пешка";
  return start || "Начало";
}

function blunderThemes(game: SpotGame): string[] {
  const found = new Set<string>();
  const chess = new Chess();
  const you = game.you === "white" ? "w" : "b";
  for (const san of game.moves) {
    let move;
    try {
      move = chess.move(san);
    } catch {
      break;
    }
    if (!move) break;
    if (move.color !== you) continue;
    if (chess.inCheck()) found.add("mate");
    const hung = pieceHanging(chess, you === "w" ? "b" : "w");
    if (hung) found.add("hangingPiece");
  }
  if (game.moves.some((san) => san.startsWith("N") && san.includes("+"))) found.add("fork");
  return [...found];
}

function pieceHanging(chess: Chess, by: "w" | "b"): boolean {
  const board = chess.board();
  for (let rank = 0; rank < 8; rank += 1) {
    for (let file = 0; file < 8; file += 1) {
      const piece = board[rank][file];
      if (!piece || piece.color === by || piece.type === "k" || piece.type === "p") continue;
      const square = `${"abcdefgh"[file]}${8 - rank}` as Square;
      if (chess.isAttacked(square, by)) return true;
    }
  }
  return false;
}

function summaryLines(input: { games: number; openings: Map<string, { points: number; games: number }>; phases: SpotReport["phases"]; themes: string[] }): string[] {
  const lines = [`Разобрано партий: ${input.games}.`];
  let worst = "";
  let worstRate = 2;
  for (const [name, row] of input.openings) {
    const rate = row.points / row.games;
    if (row.games >= 1 && rate < worstRate) {
      worstRate = rate;
      worst = name;
    }
  }
  if (worst) lines.push(`Чаще всего очки теряются в начале «${worst}».`);
  const phase = input.phases.opening >= input.phases.middle && input.phases.opening >= input.phases.end ? "в дебюте" : input.phases.end > input.phases.middle ? "в окончании" : "в миттельшпиле";
  if (input.phases.opening + input.phases.middle + input.phases.end > 0) lines.push(`Проигрыши чаще случаются ${phase}.`);
  if (input.themes.includes("hangingPiece")) lines.push("Много раз остаётся фигура без защиты.");
  if (input.themes.includes("fork")) lines.push("Попадаются вилки, чаще всего конём.");
  return lines;
}

export function sideFromName(white: string, black: string, name: string): "white" | "black" {
  if (white.toLowerCase() === name.toLowerCase()) return "white";
  if (black.toLowerCase() === name.toLowerCase()) return "black";
  return "white";
}
