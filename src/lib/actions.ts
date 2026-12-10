import type { AppState, ChessComGame, DayLog, ItemId, Puzzle, Targets } from "../types";
import { dateKeyFromUnix } from "./dates";
import { isTenMinute } from "./chesscom";
import { glickoLite } from "./glicko";
import { scheduleReview } from "./srs";
import { emptyDay } from "./storage";

const TRACKED = ["hangingPiece", "fork", "mate", "mateIn1", "mateIn2", "pin", "skewer", "discoveredAttack", "backRankMate", "trappedPiece"];

export function mapDay(state: AppState, date: string, fn: (day: DayLog) => DayLog): AppState {
  const current = state.days[date] ?? emptyDay();
  const next = fn(current);
  if (next === current) return state;
  return { ...state, days: { ...state.days, [date]: next } };
}

export function patchSettings(
  state: AppState,
  patch: Partial<Omit<AppState["settings"], "targets">> & { targets?: Partial<Targets> },
): AppState {
  return {
    ...state,
    settings: {
      ...state.settings,
      ...patch,
      targets: { ...state.settings.targets, ...patch.targets },
    },
  };
}

export function notePuzzleAttempt(state: AppState, puzzle: Pick<Puzzle, "id" | "rating" | "themes">, correct: boolean, date = "", ms = 0): AppState {
  const themeStats = { ...state.themeStats };
  for (const theme of TRACKED) {
    if (!puzzle.themes.includes(theme)) continue;
    const prev = themeStats[theme] ?? { solved: 0, failed: 0 };
    themeStats[theme] = correct
      ? { solved: prev.solved + 1, failed: prev.failed }
      : { solved: prev.solved, failed: prev.failed + 1 };
  }
  const rated = glickoLite(state.settings.puzzleRating, state.settings.puzzleRd, puzzle.rating, correct);
  const reviews = date ? scheduleReview(state.reviews, puzzle.id, correct, date) : state.reviews;
  const attempts = date ? [...state.attempts, { date, ok: correct, ms, rating: rated.rating }].slice(-400) : state.attempts;
  return {
    ...state,
    themeStats,
    reviews,
    attempts,
    settings: {
      ...state.settings,
      puzzleRating: rated.rating,
      puzzleRd: rated.rd,
    },
  };
}

export function notePuzzleSolved(state: AppState, date: string, mode: "main" | "themed" | "extra", id: string): AppState {
  const key = mode === "main" ? "puzzles" : mode === "themed" ? "themed" : "extra";
  return mapDay(state, date, (day) => (day[key].includes(id) ? day : { ...day, [key]: [...day[key], id] }));
}

export function rememberPuzzle(state: AppState, id: string): AppState {
  const seen = [...state.seenPuzzles.filter((item) => item !== id), id].slice(-300);
  if (seen.length === state.seenPuzzles.length && seen.at(-1) === state.seenPuzzles.at(-1)) return state;
  return { ...state, seenPuzzles: seen };
}

export function noteRush(state: AppState, date: string, score: number): AppState {
  const next = mapDay(state, date, (day) => ({
    ...day,
    rushPlays: day.rushPlays + 1,
    rushBestToday: Math.max(day.rushBestToday, score),
  }));
  return {
    ...next,
    rushBest: Math.max(next.rushBest, score),
    rushHistory: [...next.rushHistory, { date, score }].slice(-80),
  };
}

export function noteMate(state: AppState, date: string, kind: "queen" | "rook", outcome: "mate" | "stalemate" | "lost" | "draw"): AppState {
  return mapDay(state, date, (day) => {
    if (outcome === "mate") {
      return kind === "queen" ? { ...day, mateQueen: day.mateQueen + 1 } : { ...day, mateRook: day.mateRook + 1 };
    }
    if (outcome === "stalemate") return { ...day, mateStalemates: day.mateStalemates + 1 };
    return day;
  });
}

export function noteLine(state: AppState, date: string, id: string): AppState {
  return mapDay(state, date, (day) => (day.linesDone.includes(id) ? day : { ...day, linesDone: [...day.linesDone, id] }));
}

export function noteLesson(state: AppState, date: string, id: string): AppState {
  return mapDay(state, date, (day) => (day.lessonId === id ? day : { ...day, lessonId: id }));
}

export function noteReview(state: AppState, date: string, url: string): AppState {
  return mapDay(state, date, (day) => (day.reviewed.includes(url) ? day : { ...day, reviewed: [...day.reviewed, url] }));
}

export function noteRating(state: AppState, date: string, rating: number, source: "auto" | "manual"): AppState {
  const ratings = [...state.ratings.filter((point) => point.date !== date), { date, rating, source }].sort((a, b) =>
    a.date.localeCompare(b.date),
  );
  return mapDay({ ...state, ratings }, date, (day) => ({ ...day, ratingLogged: true }));
}

export function toggleManual(state: AppState, date: string, id: ItemId): AppState {
  return mapDay(state, date, (day) => ({ ...day, manual: { ...day.manual, [id]: !day.manual[id] } }));
}

export function noteGames(state: AppState, games: Pick<ChessComGame, "url" | "time_control" | "end_time">[]): AppState {
  const grouped = new Map<string, string[]>();
  for (const game of games) {
    if (!isTenMinute(game.time_control)) continue;
    const date = dateKeyFromUnix(game.end_time);
    const list = grouped.get(date) ?? [];
    list.push(game.url);
    grouped.set(date, list);
  }
  let next = state;
  for (const [date, urls] of grouped) {
    next = mapDay(next, date, (day) => {
      const merged = Array.from(new Set([...day.gamesSeen, ...urls]));
      if (merged.length === day.gamesSeen.length) return day;
      return { ...day, gamesSeen: merged };
    });
  }
  return next;
}
