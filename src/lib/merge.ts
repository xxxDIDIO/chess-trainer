import type { AppState, DayLog, Settings, ThemeStat } from "../types";
import { defaultSettings, emptyDay, normalizeState } from "./storage";

function uniq(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}

function mergeDay(left?: DayLog, right?: DayLog): DayLog {
  const a = left ?? emptyDay();
  const b = right ?? emptyDay();
  const manual = { ...b.manual };
  for (const [key, value] of Object.entries(a.manual)) {
    if (value) manual[key as keyof typeof manual] = true;
  }
  return {
    puzzles: uniq([...a.puzzles, ...b.puzzles]),
    themed: uniq([...a.themed, ...b.themed]),
    extra: uniq([...a.extra, ...b.extra]),
    rushPlays: Math.max(a.rushPlays, b.rushPlays),
    rushBestToday: Math.max(a.rushBestToday, b.rushBestToday),
    lessonId: a.lessonId || b.lessonId,
    linesDone: uniq([...a.linesDone, ...b.linesDone]),
    mateQueen: Math.max(a.mateQueen, b.mateQueen),
    mateRook: Math.max(a.mateRook, b.mateRook),
    mateStalemates: Math.max(a.mateStalemates, b.mateStalemates),
    reviewed: uniq([...a.reviewed, ...b.reviewed]),
    gamesSeen: uniq([...a.gamesSeen, ...b.gamesSeen]),
    ratingLogged: a.ratingLogged || b.ratingLogged,
    manual,
  };
}

function mergeThemes(left: Record<string, ThemeStat>, right: Record<string, ThemeStat>): Record<string, ThemeStat> {
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  const next: Record<string, ThemeStat> = {};
  for (const key of keys) {
    const a = left[key] ?? { solved: 0, failed: 0 };
    const b = right[key] ?? { solved: 0, failed: 0 };
    next[key] = { solved: Math.max(a.solved, b.solved), failed: Math.max(a.failed, b.failed) };
  }
  return next;
}

function mergeCourse(left: AppState["course"], right: AppState["course"]): AppState["course"] {
  const lines: AppState["course"]["lines"] = { ...right.lines };
  for (const [key, local] of Object.entries(left.lines)) {
    const other = lines[key];
    if (!other) {
      lines[key] = local;
      continue;
    }
    const cleanDays = uniq([...other.cleanDays, ...local.cleanDays]).slice(-8);
    lines[key] = {
      studied: other.studied || local.studied,
      cleanRuns: Math.max(other.cleanRuns, local.cleanRuns),
      cleanDays,
      due: other.due && local.due ? (other.due < local.due ? other.due : local.due) : other.due || local.due,
    };
  }
  return { practiced: uniq([...left.practiced, ...right.practiced]), lines };
}

function mergePuzzles(left: AppState["personalPuzzles"], right: AppState["personalPuzzles"]): AppState["personalPuzzles"] {
  const map = new Map<string, AppState["personalPuzzles"][number]>();
  for (const item of [...right, ...left]) map.set(item.id, item);
  return [...map.values()].slice(-80);
}

function mergeReviews(left: AppState["reviews"], right: AppState["reviews"]): AppState["reviews"] {
  const map = new Map<string, AppState["reviews"][number]>();
  for (const item of [...right, ...left]) {
    const prev = map.get(item.id);
    if (!prev || item.step >= prev.step) map.set(item.id, item);
  }
  return [...map.values()];
}

function same(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

/** Keep this device's choice when it was changed. An untouched default must not wipe the account. */
function preferEdited<K extends keyof Settings>(local: Settings, remote: Settings, key: K): Settings[K] {
  const fallback = defaultSettings()[key];
  return same(local[key], fallback) ? remote[key] : local[key];
}

/** Union by date, keep the larger progress. The Lichess token stays on this device. */
export function mergeAppState(local: AppState, remote: AppState | null): AppState {
  if (!remote) return local;
  const days: AppState["days"] = {};
  for (const key of new Set([...Object.keys(local.days), ...Object.keys(remote.days)])) {
    days[key] = mergeDay(local.days[key], remote.days[key]);
  }
  const rushByDate = new Map<string, number>();
  for (const item of [...local.rushHistory, ...remote.rushHistory]) {
    rushByDate.set(item.date, Math.max(rushByDate.get(item.date) ?? 0, item.score));
  }
  const ratingByDate = new Map<string, { rating: number; source: "auto" | "manual" }>();
  for (const item of [...remote.ratings, ...local.ratings]) {
    const prev = ratingByDate.get(item.date);
    if (!prev || item.rating >= prev.rating) ratingByDate.set(item.date, { rating: item.rating, source: item.source });
  }
  const merged = normalizeState({
    ...local,
    settings: {
      ...remote.settings,
      username: preferEdited(local.settings, remote.settings, "username"),
      lichessUsername: preferEdited(local.settings, remote.settings, "lichessUsername"),
      explorerRatings: preferEdited(local.settings, remote.settings, "explorerRatings"),
      targets: preferEdited(local.settings, remote.settings, "targets"),
      puzzleRating: Math.max(local.settings.puzzleRating, remote.settings.puzzleRating),
      appearance: preferEdited(local.settings, remote.settings, "appearance"),
      boardTheme: preferEdited(local.settings, remote.settings, "boardTheme"),
      pieceSet: preferEdited(local.settings, remote.settings, "pieceSet"),
      sound: preferEdited(local.settings, remote.settings, "sound"),
      reduceMotion: preferEdited(local.settings, remote.settings, "reduceMotion"),
      volume: preferEdited(local.settings, remote.settings, "volume"),
      premove: preferEdited(local.settings, remote.settings, "premove"),
      dailyGoal: preferEdited(local.settings, remote.settings, "dailyGoal"),
      puzzleRd: Math.min(local.settings.puzzleRd, remote.settings.puzzleRd),
      focusCount: preferEdited(local.settings, remote.settings, "focusCount"),
      focusMs: preferEdited(local.settings, remote.settings, "focusMs"),
      lichessToken: local.settings.lichessToken,
    },
    days,
    themeStats: mergeThemes(local.themeStats, remote.themeStats),
    rushBest: Math.max(local.rushBest, remote.rushBest),
    rushHistory: [...rushByDate.entries()].map(([date, score]) => ({ date, score })),
    ratings: [...ratingByDate.entries()].map(([date, point]) => ({ date, ...point })),
    seenPuzzles: uniq([...local.seenPuzzles, ...remote.seenPuzzles]).slice(-300),
    attempts: [...remote.attempts, ...local.attempts].slice(-400),
    reviews: mergeReviews(local.reviews, remote.reviews),
    focusReport: !local.focusReport ? remote.focusReport : !remote.focusReport ? local.focusReport : local.focusReport.at >= remote.focusReport.at ? local.focusReport : remote.focusReport,
    focusGames: { ...remote.focusGames, ...local.focusGames },
    personalPuzzles: mergePuzzles(local.personalPuzzles, remote.personalPuzzles),
    course: mergeCourse(local.course, remote.course),
  });
  merged.settings.lichessToken = local.settings.lichessToken;
  return merged;
}

export function stateForServer(state: AppState): AppState {
  return { ...state, settings: { ...state.settings, lichessToken: "" } };
}
