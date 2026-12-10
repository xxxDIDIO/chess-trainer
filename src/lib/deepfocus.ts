import type { FocusGame, FocusReport } from "../types";
import { Chess, type Square } from "chess.js";
import { moveAccuracy, whiteEvalToCp, winPercent, type Mark } from "./analysis";

export type WeakKey =
  | "hanging"
  | "free"
  | "fork"
  | "pin"
  | "mate"
  | "allow"
  | "backrank"
  | "trade"
  | "king"
  | "pawnend"
  | "time"
  | "convert"
  | "opening"
  | "middle"
  | "end";

export const WEAK_TEXT: Record<WeakKey, { title: string; meaning: string; fix: string; theme: string; href: string }> = {
  hanging: { title: "Висячие фигуры", meaning: "После хода фигура остаётся без защиты, и её можно забрать.", fix: "Перед ходом спроси: что из моего бьют и кто это защищает.", theme: "hangingPiece", href: "/puzzles?mode=themed&theme=hangingPiece" },
  free: { title: "Пропущенные взятия", meaning: "Можно было забрать фигуру, которую никто не защищал.", fix: "Сначала смотри бесплатные взятия, потом красивые ходы.", theme: "hangingPiece", href: "/puzzles?mode=themed&theme=hangingPiece" },
  fork: { title: "Пропущенные вилки", meaning: "Один ход нападал сразу на две фигуры, а сыгран был другой.", fix: "Ищи клетки, с которых конь или пешка бьют две цели.", theme: "fork", href: "/puzzles?mode=themed&theme=fork" },
  pin: { title: "Связки и линейные удары", meaning: "Лучший ход прижимал фигуру к королю или к более дорогой.", fix: "Смотри линии слона, ладьи и ферзя сквозь чужие фигуры.", theme: "pin", href: "/puzzles?mode=themed&theme=pin" },
  mate: { title: "Пропущенный мат", meaning: "Мат был в один–три хода, но выбран другой ход.", fix: "Если есть шах, проверь, не мат ли это.", theme: "mateIn2", href: "/puzzles?mode=themed&theme=mateIn2" },
  allow: { title: "Допустил вилку или мат", meaning: "После хода у соперника появляется вилка или мат.", fix: "Посмотри один ход соперника, особенно коня.", theme: "fork", href: "/puzzles?mode=themed&theme=fork" },
  backrank: { title: "Последняя горизонталь", meaning: "Король заперт своими пешками, ладья или ферзь дают мат сзади.", fix: "Сделай окно для короля: h3 или h6.", theme: "backRankMate", href: "/puzzles?mode=themed&theme=backRankMate" },
  trade: { title: "Плохие размены", meaning: "Размен оставил меньше материала, чем был.", fix: "Считай, кто что забирает, до того как бить.", theme: "hangingPiece", href: "/lessons/hanging" },
  king: { title: "Король в центре", meaning: "Ошибка случилась, пока король не ушёл из центра.", fix: "Рокируй, как только вывел коня и слона.", theme: "opening", href: "/openings/italian" },
  pawnend: { title: "Пешечное окончание", meaning: "Ошибка, когда на доске остались только короли и пешки.", fix: "Тренируй короля и пешку против короля.", theme: "endgame", href: "/endgame" },
  time: { title: "Цейтнот", meaning: "Ошибка при малом времени на часах.", fix: "Когда меньше 20 секунд, играй простой безопасный ход.", theme: "hangingPiece", href: "/puzzles?mode=themed" },
  convert: { title: "Не доведённый перевес", meaning: "Было явно лучше, примерно на три пешки, и перевес растаял.", fix: "В выигранной позиции меняй лишние фигуры и не открывай короля.", theme: "advantage", href: "/puzzles?mode=themed&theme=advantage" },
  opening: { title: "Ошибки в дебюте", meaning: "Слабые ходы в первые 10 ходов.", fix: "Повтори итальянскую и не ходи одной фигурой дважды без причины.", theme: "opening", href: "/openings/italian" },
  middle: { title: "Ошибки в миттельшпиле", meaning: "Слабые ходы в середине партии.", fix: "Ищи висячие фигуры и вилки перед каждым ходом.", theme: "middlegame", href: "/puzzles?mode=themed" },
  end: { title: "Ошибки в окончании", meaning: "Слабые ходы, когда фигур уже мало.", fix: "Потренируй мат ферзём и ладьёй.", theme: "endgame", href: "/endgame" },
};

export type MoveFacts = {
  fenBefore: string;
  playedUci: string;
  bestUci: string;
  you: "w" | "b";
  mate: number | null;
  beforeCp: number;
  afterCp: number;
  clock: number | null;
  ply: number;
};

export function classifyWin(beforeWp: number, afterWp: number, same: boolean): Mark {
  if (same) return "best";
  const loss = beforeWp - afterWp;
  if (loss < 2) return "best";
  if (loss < 5) return "good";
  if (loss < 10) return "inaccuracy";
  if (loss < 20) return "mistake";
  return "blunder";
}

export function phaseOf(ply: number, fen: string): "opening" | "middle" | "end" {
  if (ply < 20) return "opening";
  if (nonPawnMaterial(fen) <= 10) return "end";
  return "middle";
}

export function tagsForMove(facts: MoveFacts): WeakKey[] {
  const beforeWp = winPercent(sideCp(facts.beforeCp, facts.you));
  const afterWp = winPercent(sideCp(facts.afterCp, facts.you));
  const same = sameMove(facts.playedUci, facts.bestUci);
  const mark = classifyWin(beforeWp, afterWp, same);
  if (mark === "best" || mark === "good") {
    return facts.clock != null && facts.clock >= 0 && facts.clock < 20 ? [] : [];
  }
  const tags = new Set<WeakKey>();
  const phase = phaseOf(facts.ply, facts.fenBefore);
  tags.add(phase);
  if (facts.mate != null && Math.abs(facts.mate) >= 1 && Math.abs(facts.mate) <= 3 && !same) tags.add("mate");
  if (leavesHanging(facts.fenBefore, facts.playedUci, facts.you)) tags.add("hanging");
  if (!same && isFreeCapture(facts.fenBefore, facts.bestUci, facts.you)) tags.add("free");
  if (!same && isFork(facts.fenBefore, facts.bestUci)) tags.add("fork");
  if (!same && isPinOrSkewer(facts.fenBefore, facts.bestUci)) tags.add("pin");
  if (allowsFork(facts.fenBefore, facts.playedUci, facts.you) || allowsMate(facts.fenBefore, facts.playedUci)) tags.add("allow");
  if (backRank(facts.fenBefore, facts.you)) tags.add("backrank");
  if (badTrade(facts.fenBefore, facts.playedUci, facts.you)) tags.add("trade");
  if (facts.ply < 24 && kingInCenter(facts.fenBefore, facts.you)) tags.add("king");
  if (phase === "end" && onlyKingsAndPawns(facts.fenBefore)) tags.add("pawnend");
  if (facts.clock != null && facts.clock >= 0 && facts.clock < 20) tags.add("time");
  const yoursBefore = sideCp(facts.beforeCp, facts.you);
  const yoursAfter = sideCp(facts.afterCp, facts.you);
  if (yoursBefore >= 300 && yoursAfter < 100) tags.add("convert");
  return [...tags];
}

export function sideCp(whiteCp: number, you: "w" | "b"): number {
  return you === "w" ? whiteCp : -whiteCp;
}

export function sameMove(played: string, best: string): boolean {
  return played.slice(0, 4) === best.slice(0, 4);
}

export function compareCounts(current: Partial<Record<WeakKey, number>>, previous: Partial<Record<WeakKey, number>>): string[] {
  const lines: string[] = [];
  for (const key of Object.keys(WEAK_TEXT) as WeakKey[]) {
    const now = current[key] ?? 0;
    const was = previous[key] ?? 0;
    if (was < 2 || now === was) continue;
    const pct = Math.round((Math.abs(was - now) / was) * 100);
    const title = WEAK_TEXT[key].title.toLowerCase();
    lines.push(now < was ? `${title}: реже на ${pct}%` : `${title}: чаще на ${pct}%`);
  }
  return lines.slice(0, 4);
}

export function topWeaknesses(counts: Partial<Record<WeakKey, number>>, previous?: Partial<Record<WeakKey, number>>) {
  return (Object.keys(counts) as WeakKey[])
    .filter((key) => (counts[key] ?? 0) > 0 && !["opening", "middle", "end"].includes(key))
    .sort((a, b) => (counts[b] ?? 0) - (counts[a] ?? 0))
    .slice(0, 3)
    .map((key) => {
      const was = previous?.[key];
      const now = counts[key] ?? 0;
      let delta = "";
      if (was != null && was > 0 && was !== now) {
        const pct = Math.round((Math.abs(was - now) / was) * 100);
        delta = now < was ? `Реже на ${pct}%, чем в прошлый раз.` : `Чаще на ${pct}%, чем в прошлый раз.`;
      }
      return { key, ...WEAK_TEXT[key], count: now, delta };
    });
}

export function weeklyTasks(counts: Partial<Record<WeakKey, number>>) {
  const top = topWeaknesses(counts);
  if (top.length === 0) return [];
  return top.map((item) => ({ title: item.title, href: item.href, detail: item.fix }));
}

export function puzzleThemes(counts: Partial<Record<WeakKey, number>>): string[] {
  const themes = topWeaknesses(counts).map((item) => item.theme).filter((theme) => theme && !["opening", "endgame", "middlegame", "advantage"].includes(theme));
  return themes.length ? themes : ["hangingPiece", "fork"];
}

function nonPawnMaterial(fen: string): number {
  const board = new Chess(fen).board();
  const value: Record<string, number> = { n: 3, b: 3, r: 5, q: 9, k: 0, p: 0 };
  let sum = 0;
  for (const row of board) {
    for (const piece of row) {
      if (piece) sum += value[piece.type] ?? 0;
    }
  }
  return sum;
}

function leavesHanging(fen: string, uci: string, you: "w" | "b"): boolean {
  const chess = new Chess(fen);
  if (!play(chess, uci)) return false;
  return hanging(chess, you);
}

function hanging(chess: Chess, you: "w" | "b"): boolean {
  const enemy = you === "w" ? "b" : "w";
  for (const square of squaresOf(chess, you)) {
    const piece = chess.get(square);
    if (!piece || piece.type === "p" || piece.type === "k") continue;
    if (chess.isAttacked(square, enemy) && !chess.isAttacked(square, you)) return true;
  }
  return false;
}

function isFreeCapture(fen: string, uci: string, you: "w" | "b"): boolean {
  const chess = new Chess(fen);
  const dest = uci.slice(2, 4) as Square;
  const victim = chess.get(dest);
  const enemy = you === "w" ? "b" : "w";
  if (!victim || victim.color !== enemy) return false;
  if (chess.isAttacked(dest, enemy)) return false;
  return play(chess, uci);
}

function isFork(fen: string, uci: string): boolean {
  const chess = new Chess(fen);
  if (!play(chess, uci)) return false;
  const from = uci.slice(2, 4) as Square;
  return countTargets(chess, from) >= 2;
}

function isPinOrSkewer(fen: string, uci: string): boolean {
  const chess = new Chess(fen);
  const mover = chess.get(uci.slice(0, 2) as Square);
  if (!mover || !"brq".includes(mover.type)) return false;
  if (!play(chess, uci)) return false;
  const from = uci.slice(2, 4) as Square;
  return rayHitsTwo(chess, from);
}

function allowsMate(fen: string, uci: string): boolean {
  const chess = new Chess(fen);
  if (!play(chess, uci)) return false;
  for (const move of chess.moves({ verbose: true })) {
    const copy = new Chess(chess.fen());
    copy.move(move);
    if (copy.isCheckmate()) return true;
  }
  return false;
}

function allowsFork(fen: string, uci: string, you: "w" | "b"): boolean {
  const chess = new Chess(fen);
  if (!play(chess, uci)) return false;
  const enemy = you === "w" ? "b" : "w";
  for (const square of squaresOf(chess, enemy)) {
    const piece = chess.get(square);
    if (!piece || piece.type !== "n") continue;
    const moves = chess.moves({ square, verbose: true });
    for (const move of moves) {
      const copy = new Chess(chess.fen());
      copy.move(move);
      if (countTargets(copy, move.to) >= 2) return true;
    }
  }
  return false;
}

function backRank(fen: string, you: "w" | "b"): boolean {
  const chess = new Chess(fen);
  const rank = you === "w" ? "1" : "8";
  const front = you === "w" ? 1 : -1;
  let king = "";
  for (const square of squaresOf(chess, you)) {
    if (chess.get(square)?.type === "k" && square[1] === rank) king = square;
  }
  if (!king) return false;
  const file = "abcdefgh".indexOf(king[0]);
  const kingRank = Number(king[1]);
  let luft = false;
  for (const df of [-1, 0, 1]) {
    const f = file + df;
    if (f < 0 || f > 7) continue;
    const sq = `${"abcdefgh"[f]}${kingRank + front}` as Square;
    const piece = chess.get(sq);
    if (!piece || piece.color !== you || piece.type !== "p") luft = true;
  }
  if (luft) return false;
  const enemy = you === "w" ? "b" : "w";
  return squaresOf(chess, enemy).some((square) => {
    const type = chess.get(square)?.type;
    return type === "q" || type === "r";
  });
}

function badTrade(fen: string, uci: string, you: "w" | "b"): boolean {
  const before = new Chess(fen);
  const dest = uci.slice(2, 4) as Square;
  if (!before.get(dest)) return false;
  const was = colorMaterial(before, you);
  if (!play(before, uci)) return false;
  return colorMaterial(before, you) < was - 1;
}

function kingInCenter(fen: string, you: "w" | "b"): boolean {
  const home = you === "w" ? "e1" : "e8";
  return squaresOf(new Chess(fen), you).some((square) => square === home && new Chess(fen).get(square)?.type === "k");
}

function onlyKingsAndPawns(fen: string): boolean {
  const board = new Chess(fen).board();
  return board.every((row) => row.every((piece) => !piece || piece.type === "k" || piece.type === "p"));
}

function countTargets(chess: Chess, from: Square): number {
  const me = chess.get(from);
  if (!me) return 0;
  const moves = chess.moves({ square: from, verbose: true });
  const targets = new Set(moves.map((move) => move.to));
  let count = 0;
  for (const square of squaresOf(chess, me.color === "w" ? "b" : "w")) {
    const piece = chess.get(square);
    if (piece && piece.type !== "p" && targets.has(square)) count += 1;
  }
  return count;
}

function rayHitsTwo(chess: Chess, from: Square): boolean {
  const me = chess.get(from);
  if (!me) return false;
  const file = "abcdefgh".indexOf(from[0]);
  const rank = Number(from[1]) - 1;
  const dirs = me.type === "b" ? [[1, 1], [1, -1], [-1, 1], [-1, -1]] : me.type === "r" ? [[1, 0], [-1, 0], [0, 1], [0, -1]] : [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const [df, dr] of dirs) {
    const seen: string[] = [];
    for (let step = 1; step < 8; step += 1) {
      const f = file + df * step;
      const r = rank + dr * step;
      if (f < 0 || f > 7 || r < 0 || r > 7) break;
      const square = `${"abcdefgh"[f]}${r + 1}` as Square;
      const piece = chess.get(square);
      if (!piece) continue;
      if (piece.color === me.color) break;
      seen.push(piece.type);
      if (seen.length === 2) return seen[1] === "k" || value(seen[1]) >= value(seen[0]);
    }
  }
  return false;
}

function value(type: string): number {
  return { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 }[type] ?? 0;
}

function colorMaterial(chess: Chess, color: "w" | "b"): number {
  let sum = 0;
  for (const square of squaresOf(chess, color)) sum += value(chess.get(square)?.type ?? "");
  return sum;
}

function squaresOf(chess: Chess, color: "w" | "b"): Square[] {
  const out: Square[] = [];
  const board = chess.board();
  for (let rank = 0; rank < 8; rank += 1) {
    for (let file = 0; file < 8; file += 1) {
      const piece = board[rank][file];
      if (piece && piece.color === color) out.push(`${"abcdefgh"[file]}${8 - rank}` as Square);
    }
  }
  return out;
}

function play(chess: Chess, uci: string): boolean {
  try {
    const move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    return Boolean(move);
  } catch {
    return false;
  }
}

export function accuracyOf(marks: { accuracy: number }[]): number {
  if (marks.length === 0) return 0;
  return Math.round(marks.reduce((sum, item) => sum + item.accuracy, 0) / marks.length);
}

export function scoreMove(beforeWhiteCp: number, afterWhiteCp: number, you: "w" | "b", same: boolean): { mark: Mark; accuracy: number; lossWp: number } {
  const before = winPercent(sideCp(beforeWhiteCp, you));
  const after = winPercent(sideCp(afterWhiteCp, you));
  return {
    mark: classifyWin(before, after, same),
    accuracy: Math.round(moveAccuracy(beforeWhiteCp, afterWhiteCp, you)),
    lossWp: Math.max(0, Math.round(before - after)),
  };
}

export { whiteEvalToCp };

const PHASE_KEYS = new Set<WeakKey>(["opening", "middle", "end"]);
const TACTIC = new Set<WeakKey>(["hanging", "free", "fork", "pin", "mate", "allow", "backrank"]);

export function idsToAnalyze(ids: string[], known: Record<string, { id: string }>): string[] {
  return ids.filter((id) => id && !known[id]);
}

export function personalPuzzle(gameId: string, move: { ply: number; fen: string; best: string; tags: string[]; mark: string }): { id: string; fen: string; moves: string[]; rating: number; themes: string[]; userFirst: true } | null {
  if (!move.best || move.best === "(none)" || move.best.length < 4) return null;
  if (move.mark !== "blunder" && move.mark !== "mistake" && !move.tags.some((tag) => TACTIC.has(tag as WeakKey))) return null;
  const themes = move.tags.map((tag) => WEAK_TEXT[tag as WeakKey]?.theme).filter((theme) => theme && !["opening", "endgame", "middlegame", "advantage"].includes(theme));
  return {
    id: `own:${gameId}:${move.ply}`,
    fen: move.fen,
    moves: [move.best],
    rating: 700,
    themes: themes.length ? themes : ["hangingPiece"],
    userFirst: true,
  };
}

export function collectPersonal(games: { id: string; moves: { ply: number; fen: string; best: string; tags: string[]; mark: string }[] }[]) {
  const out = [];
  for (const game of games) {
    for (const move of game.moves) {
      const puzzle = personalPuzzle(game.id, move);
      if (puzzle) out.push(puzzle);
    }
  }
  return out.slice(-80);
}

export function countTags(games: { moves: { tags: string[]; mark: string }[]; accuracy: number; opening: string; you: "w" | "b"; result: string; id: string }[]) {
  const counts: Partial<Record<WeakKey, number>> = {};
  const openings = new Map<string, { wins: number; losses: number; draws: number }>();
  for (const game of games) {
    const key = `${game.you === "w" ? "Белые" : "Чёрные"}: ${game.opening || "Начало"}`;
    const row = openings.get(key) ?? { wins: 0, losses: 0, draws: 0 };
    if (game.result === "win") row.wins += 1;
    else if (game.result === "loss") row.losses += 1;
    else row.draws += 1;
    openings.set(key, row);
    for (const move of game.moves) {
      if (move.mark === "best" || move.mark === "good") continue;
      for (const tag of move.tags) counts[tag as WeakKey] = (counts[tag as WeakKey] ?? 0) + 1;
    }
  }
  return { counts, openings };
}

export function perHundred(counts: Partial<Record<WeakKey, number>>, samples: number): Partial<Record<WeakKey, number>> {
  const denom = Math.max(1, samples);
  const out: Partial<Record<WeakKey, number>> = {};
  for (const key of Object.keys(WEAK_TEXT) as WeakKey[]) out[key] = Math.round(((counts[key] ?? 0) * 100) / denom);
  return out;
}

export function assembleReport(
  games: FocusGame[],
  previous: { counts?: Record<string, number>; samples?: number; themes?: string[] } | Record<string, number> | null | undefined,
  meta: { at: string; name: string; source: "chesscom" | "lichess" },
): FocusReport {
  const { counts, openings } = countTags(games);
  const samples = games.reduce((sum, game) => sum + game.moves.length, 0);
  const previousReport = previous && typeof previous === "object" && Array.isArray((previous as { themes?: unknown }).themes) ? previous as { counts?: Record<string, number>; samples?: number } : null;
  const prevCounts = (previousReport ? previousReport.counts : previous) ?? {};
  const prevSamples = previousReport?.samples ?? 0;
  const nowRate = prevSamples > 0 ? perHundred(counts, samples) : counts;
  const wasRate = prevSamples > 0 ? perHundred(prevCounts as Partial<Record<WeakKey, number>>, prevSamples) : (prevCounts as Partial<Record<WeakKey, number>>);
  const deltas = compareCounts(nowRate, wasRate);
  const top = topWeaknesses(counts, wasRate).map((item) => ({ ...item, href: WEAK_TEXT[item.key].href }));
  const accuracy = games.length ? Math.round(games.reduce((sum, game) => sum + game.accuracy, 0) / games.length) : 0;
  const lines = [`Разобрано партий: ${games.length}. Средняя точность ${accuracy}%.`, ...deltas];
  const openingRows = [...openings.entries()].map(([name, row]) => ({ name, ...row }));
  for (const row of openingRows) {
    const total = row.wins + row.losses + row.draws;
    if (total > 0) lines.push(`${row.name}: +${row.wins} −${row.losses} =${row.draws}.`);
  }
  return {
    ...meta,
    lines,
    themes: puzzleThemes(counts),
    games: games.length,
    accuracy,
    samples,
    counts: counts as Record<string, number>,
    deltas,
    top,
    openings: openingRows,
    list: games.map((game) => ({ id: game.id, opening: game.opening, you: game.you, accuracy: game.accuracy, result: game.result })),
  };
}

export function explainMove(tags: string[], bestSan: string): string {
  const key = tags.find((tag) => !PHASE_KEYS.has(tag as WeakKey)) ?? tags[0];
  const text = key ? WEAK_TEXT[key as WeakKey] : undefined;
  return text ? `${text.meaning} Лучше: ${bestSan}.` : `Лучше было ${bestSan}.`;
}
