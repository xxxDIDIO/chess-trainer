import type { AppState, DayLog, FocusGame, FocusReport, Puzzle, Settings, Targets } from "../types";
import { DEFAULT_PIECE_SET, isPieceSet } from "./pieces";

export const STORAGE_KEY = "egor-chess-v1";

export const DEFAULT_TARGETS: Targets = {
  puzzles: 30,
  themed: 20,
  extra: 10,
  games: 2,
  mateQueen: 3,
  mateRook: 3,
};

export function emptyDay(): DayLog {
  return {
    puzzles: [],
    themed: [],
    extra: [],
    rushPlays: 0,
    rushBestToday: 0,
    lessonId: null,
    linesDone: [],
    mateQueen: 0,
    mateRook: 0,
    mateStalemates: 0,
    reviewed: [],
    gamesSeen: [],
    ratingLogged: false,
    manual: {},
  };
}

export function defaultSettings(): Settings {
  return {
    username: "",
    lichessUsername: "",
    lichessToken: "",
    explorerRatings: [0, 1000, 1200],
    targets: { ...DEFAULT_TARGETS },
    puzzleRating: 700,
    appearance: "dark",
    boardTheme: "green",
    pieceSet: DEFAULT_PIECE_SET,
    sound: true,
    reduceMotion: false,
    volume: 0.8,
    premove: true,
    dailyGoal: 15,
    puzzleRd: 180,
    focusCount: 15,
    focusMs: 400,
  };
}

export function defaultState(): AppState {
  return {
    settings: defaultSettings(),
    days: {},
    themeStats: {},
    rushBest: 0,
    rushHistory: [],
    ratings: [],
    seenPuzzles: [],
    attempts: [],
    reviews: [],
    focusReport: null,
    focusGames: {},
    personalPuzzles: [],
    course: { practiced: [], lines: {} },
  };
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function normalizeDay(value: unknown): DayLog {
  const blank = emptyDay();
  if (!value || typeof value !== "object") return blank;
  const day = value as Partial<DayLog>;
  return {
    puzzles: stringList(day.puzzles),
    themed: stringList(day.themed),
    extra: stringList(day.extra),
    rushPlays: numberOr(day.rushPlays, 0),
    rushBestToday: numberOr(day.rushBestToday, 0),
    lessonId: typeof day.lessonId === "string" ? day.lessonId : null,
    linesDone: stringList(day.linesDone),
    mateQueen: numberOr(day.mateQueen, 0),
    mateRook: numberOr(day.mateRook, 0),
    mateStalemates: numberOr(day.mateStalemates, 0),
    reviewed: stringList(day.reviewed),
    gamesSeen: stringList(day.gamesSeen),
    ratingLogged: Boolean(day.ratingLogged),
    manual: day.manual && typeof day.manual === "object" ? { ...day.manual } : {},
  };
}

function normalizeCourse(raw: AppState["course"] | undefined): AppState["course"] {
  const practiced = Array.isArray(raw?.practiced) ? raw.practiced.filter((id) => typeof id === "string") : [];
  const lines: AppState["course"]["lines"] = {};
  if (raw?.lines && typeof raw.lines === "object") {
    for (const [key, value] of Object.entries(raw.lines)) {
      if (!value || typeof value !== "object") continue;
      lines[key] = {
        studied: Boolean(value.studied),
        cleanRuns: Math.max(0, Math.round(numberOr(value.cleanRuns, 0))),
        cleanDays: Array.isArray(value.cleanDays) ? value.cleanDays.filter((day) => typeof day === "string").slice(-8) : [],
        due: typeof value.due === "string" ? value.due : "",
      };
    }
  }
  return { practiced, lines };
}

function normalizeFocus(raw: FocusReport | null | undefined): FocusReport | null {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.themes)) return null;
  return {
    at: typeof raw.at === "string" ? raw.at : "",
    name: typeof raw.name === "string" ? raw.name : "",
    source: raw.source === "lichess" ? "lichess" : "chesscom",
    lines: Array.isArray(raw.lines) ? raw.lines.filter((line) => typeof line === "string") : [],
    themes: raw.themes.filter((theme) => typeof theme === "string"),
    games: numberOr(raw.games, 0),
    accuracy: numberOr(raw.accuracy, 0),
    samples: numberOr(raw.samples, 0),
    counts: raw.counts && typeof raw.counts === "object" ? raw.counts : {},
    deltas: Array.isArray(raw.deltas) ? raw.deltas.filter((line) => typeof line === "string") : [],
    top: Array.isArray(raw.top) ? raw.top : [],
    openings: Array.isArray(raw.openings) ? raw.openings : [],
    list: Array.isArray(raw.list) ? raw.list : [],
  };
}

function normalizeFocusGames(raw: Record<string, FocusGame> | undefined): Record<string, FocusGame> {
  if (!raw || typeof raw !== "object") return {};
  const out: Record<string, FocusGame> = {};
  for (const [id, game] of Object.entries(raw)) {
    if (!game || !Array.isArray(game.moves) || !Array.isArray(game.sans)) continue;
    out[id] = game;
  }
  return out;
}

function normalizePuzzles(raw: Puzzle[] | undefined): Puzzle[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item) => item && typeof item.id === "string" && typeof item.fen === "string" && Array.isArray(item.moves)).slice(-80);
}

export function normalizeState(raw: unknown): AppState {
  const base = defaultState();
  if (!raw || typeof raw !== "object") return base;
  const data = raw as Partial<AppState>;
  const settings = data.settings ?? base.settings;
  const targets = { ...DEFAULT_TARGETS, ...(settings.targets ?? {}) };
  (Object.keys(targets) as (keyof Targets)[]).forEach((key) => {
    targets[key] = Math.max(0, Math.round(numberOr(targets[key], DEFAULT_TARGETS[key])));
  });
  const days: AppState["days"] = {};
  if (data.days && typeof data.days === "object") {
    for (const [key, value] of Object.entries(data.days)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(key)) days[key] = normalizeDay(value);
    }
  }
  return {
    settings: {
      username: typeof settings.username === "string" ? settings.username.trim() : "",
      lichessUsername: typeof settings.lichessUsername === "string" ? settings.lichessUsername.trim() : "",
      lichessToken: typeof settings.lichessToken === "string" ? settings.lichessToken.trim() : "",
      explorerRatings: Array.isArray(settings.explorerRatings)
        ? settings.explorerRatings.filter((n): n is number => typeof n === "number")
        : [0, 1000, 1200],
      targets,
      puzzleRating: Math.max(400, Math.min(1800, Math.round(numberOr(settings.puzzleRating, 700)))),
      appearance: settings.appearance === "light" ? "light" : "dark",
      boardTheme: settings.boardTheme === "brown" || settings.boardTheme === "blue" || settings.boardTheme === "wood" ? settings.boardTheme : "green",
      // "spatial" was the short-lived default. Anyone who still has it saved gets the classic set.
      pieceSet: isPieceSet(settings.pieceSet) ? settings.pieceSet : DEFAULT_PIECE_SET,
      sound: settings.sound !== false,
      reduceMotion: settings.reduceMotion === true,
      volume: Math.max(0, Math.min(1, numberOr(settings.volume, 0.8))),
      premove: settings.premove !== false,
      dailyGoal: Math.max(5, Math.min(100, Math.round(numberOr(settings.dailyGoal, 15)))),
      puzzleRd: Math.max(60, Math.min(350, Math.round(numberOr(settings.puzzleRd, 180)))),
      focusCount: Math.max(5, Math.min(50, Math.round(numberOr(settings.focusCount, 15)))),
      focusMs: Math.max(300, Math.min(500, Math.round(numberOr(settings.focusMs, 400)))),
    },
    days,
    themeStats: data.themeStats && typeof data.themeStats === "object" ? data.themeStats : {},
    rushBest: numberOr(data.rushBest, 0),
    rushHistory: Array.isArray(data.rushHistory) ? data.rushHistory.filter((item) => item && typeof item.score === "number" && typeof item.date === "string") : [],
    ratings: Array.isArray(data.ratings)
      ? data.ratings.filter((item) => item && typeof item.rating === "number" && typeof item.date === "string")
      : [],
    seenPuzzles: stringList(data.seenPuzzles).slice(-300),
    attempts: Array.isArray(data.attempts)
      ? data.attempts.filter((item) => item && typeof item.date === "string" && typeof item.ok === "boolean").slice(-400)
      : [],
    reviews: Array.isArray(data.reviews)
      ? data.reviews.filter((item) => item && typeof item.id === "string" && typeof item.due === "string")
      : [],
    focusReport: normalizeFocus(data.focusReport),
    focusGames: normalizeFocusGames(data.focusGames),
    personalPuzzles: normalizePuzzles(data.personalPuzzles),
    course: normalizeCourse(data.course),
  };
}

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    return normalizeState(JSON.parse(raw));
  } catch {
    return defaultState();
  }
}

export function saveState(state: AppState): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function exportState(state: AppState): string {
  const copy = normalizeState(JSON.parse(JSON.stringify(state)));
  copy.settings.lichessToken = "";
  return JSON.stringify(copy, null, 2);
}
