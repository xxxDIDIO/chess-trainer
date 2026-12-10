import { Chess } from "chess.js";
import { whiteEvalToCp } from "./analysis";
import { applyMove } from "./notation";
import { accuracyOf, sameMove, scoreMove, tagsForMove } from "./deepfocus";
import { getEngine } from "./engine";
import type { FocusGame, FocusMove } from "../types";

export type FetchedGame = {
  id: string;
  white: string;
  black: string;
  winner?: string;
  opening?: string;
  moves: string[];
  clocks?: number[];
};

export type FocusProgress = { running: boolean; done: number; total: number; label: string };

const listeners = new Set<(progress: FocusProgress) => void>();
let current = 0;
let progress: FocusProgress = { running: false, done: 0, total: 0, label: "" };

export function subscribeFocus(listener: (progress: FocusProgress) => void): () => void {
  listeners.add(listener);
  listener(progress);
  return () => listeners.delete(listener);
}

export function stopFocus(): void {
  current += 1;
  setProgress({ running: false, done: 0, total: 0, label: "" });
}

function setProgress(next: FocusProgress) {
  progress = next;
  for (const listener of listeners) listener(next);
}

export function userPlies(moves: string[], you: "w" | "b"): number {
  return moves.filter((_, index) => (you === "w" ? index % 2 === 0 : index % 2 === 1)).length;
}

export async function analyzeGame(game: FetchedGame, you: "w" | "b", movetime: number, step: () => void, alive: () => boolean): Promise<FocusGame | null> {
  const chess = new Chess();
  const userMoves: FocusMove[] = [];
  const engine = await getEngine();
  for (let ply = 0; ply < game.moves.length; ply += 1) {
    if (!alive()) return null;
    const san = game.moves[ply];
    const mine = (you === "w" && ply % 2 === 0) || (you === "b" && ply % 2 === 1);
    const fenBefore = chess.fen();
    if (!mine) {
      try {
        if (!applyMove(chess, san)) break;
      } catch {
        break;
      }
      continue;
    }
    const before = await engine.search(fenBefore, { movetime });
    let played;
    try {
      played = applyMove(chess, san);
    } catch {
      break;
    }
    if (!played) break;
    const after = await engine.search(chess.fen(), { movetime });
    const beforeCp = whiteEvalToCp(before.cp, before.mate) ?? 0;
    const afterCp = whiteEvalToCp(after.cp, after.mate) ?? beforeCp;
    const uci = played.from + played.to + (played.promotion ?? "");
    const same = sameMove(uci, before.bestmove);
    const scored = scoreMove(beforeCp, afterCp, you, same);
    const mateForYou = before.mate == null ? null : you === "w" ? before.mate : -before.mate;
    const clock = game.clocks && game.clocks[ply] >= 0 ? game.clocks[ply] : null;
    const tags = tagsForMove({
      fenBefore,
      playedUci: uci,
      bestUci: before.bestmove,
      you,
      mate: mateForYou,
      beforeCp,
      afterCp,
      clock,
      ply,
    });
    userMoves.push({ ply, san: played.san, uci, best: before.bestmove, mark: scored.mark, accuracy: scored.accuracy, tags, fen: fenBefore });
    step();
    if (!alive()) return null;
  }
  const result = !game.winner ? "draw" : (game.winner === "white" && you === "w") || (game.winner === "black" && you === "b") ? "win" : "loss";
  return {
    id: game.id,
    opening: game.opening || "Начало",
    you,
    white: game.white,
    black: game.black,
    accuracy: accuracyOf(userMoves),
    result,
    sans: game.moves,
    moves: userMoves,
  };
}

export async function runFocus(games: FetchedGame[], youOf: (game: FetchedGame) => "w" | "b", movetime: number, onGame: (game: FocusGame) => void): Promise<void> {
  const token = ++current;
  const alive = () => token === current;
  const total = games.reduce((sum, game) => sum + userPlies(game.moves, youOf(game)), 0);
  let done = 0;
  setProgress({ running: true, done: 0, total, label: "Разбираю партии…" });
  for (const game of games) {
    if (!alive()) return;
    setProgress({ running: true, done, total, label: game.opening || "Партия" });
    const analyzed = await analyzeGame(game, youOf(game), movetime, () => {
      done += 1;
      if (alive()) setProgress({ running: true, done, total, label: game.opening || "Партия" });
    }, alive);
    if (analyzed) onGame(analyzed);
  }
  if (alive()) setProgress({ running: false, done: total, total, label: "Готово" });
}
