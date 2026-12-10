import type { Puzzle } from "../types";

export const DAILY_THEMES = ["hangingPiece", "fork", "mate", "mateIn1", "mateIn2"];

export const THEME_LABELS: Record<string, string> = {
  hangingPiece: "Висячая фигура",
  fork: "Вилка",
  mate: "Мат",
  mateIn1: "Мат в 1",
  mateIn2: "Мат в 2",
  pin: "Связка",
  skewer: "Линейный удар",
  discoveredAttack: "Вскрытое нападение",
  backRankMate: "Мат на последней горизонтали",
  trappedPiece: "Запертая фигура",
  sacrifice: "Жертва",
  short: "Короткая",
  middlegame: "Миттельшпиль",
  endgame: "Эндшпиль",
  opening: "Дебют",
  crushing: "Решающий перевес",
  advantage: "Преимущество",
};

export const THEME_FILTERS = [
  { id: "", label: "Все темы" },
  { id: "hangingPiece", label: "Висячие" },
  { id: "fork", label: "Вилки" },
  { id: "mateIn1", label: "Мат в 1" },
  { id: "mateIn2", label: "Мат в 2" },
  { id: "pin", label: "Связка" },
  { id: "skewer", label: "Линейный" },
  { id: "discoveredAttack", label: "Вскрышка" },
];

type RawPack = { puzzles?: unknown };

export function parsePuzzles(data: RawPack): Puzzle[] {
  if (!data || !Array.isArray(data.puzzles)) return [];
  const puzzles: Puzzle[] = [];
  for (const row of data.puzzles) {
    if (!Array.isArray(row) || row.length < 5) continue;
    const [id, fen, moves, rating, themes] = row;
    if (typeof id !== "string" || typeof fen !== "string" || typeof moves !== "string") continue;
    const parsedMoves = moves.split(" ").filter(Boolean);
    const parsedRating = Number(rating);
    if (parsedMoves.length < 2 || !Number.isFinite(parsedRating)) continue;
    puzzles.push({
      id,
      fen,
      moves: parsedMoves,
      rating: parsedRating,
      themes: String(themes).split(" ").filter(Boolean),
    });
  }
  return puzzles;
}

let pending: Promise<Puzzle[]> | null = null;

export function loadPuzzles(): Promise<Puzzle[]> {
  if (!pending) {
    const base = import.meta.env.BASE_URL || "/";
    pending = fetch(`${base}puzzles.json`)
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status));
        return response.json();
      })
      .then(parsePuzzles)
      .catch((error) => {
        pending = null;
        throw error;
      });
  }
  return pending;
}

export function nextPuzzleRating(user: number, puzzle: number, correct: boolean): number {
  const expected = 1 / (1 + 10 ** ((puzzle - user) / 400));
  const updated = user + 32 * ((correct ? 1 : 0) - expected);
  return Math.round(Math.min(1800, Math.max(400, updated)));
}

export function themeWeight(themes: string[], boost?: string[] | null): number {
  if (!boost || boost.length === 0) return 1;
  return themes.some((theme) => boost.includes(theme)) ? 4 : 1;
}

export function pickPuzzle(
  puzzles: Puzzle[],
  options: { rating: number; themes?: string[] | null; avoid?: string[]; excludeId?: string; boost?: string[] | null },
): Puzzle | null {
  let pool = puzzles;
  if (options.themes && options.themes.length > 0) {
    const wanted = new Set(options.themes);
    pool = pool.filter((puzzle) => puzzle.themes.some((theme) => wanted.has(theme)));
  }
  const avoid = new Set(options.avoid ?? []);
  if (options.excludeId) avoid.add(options.excludeId);
  let fresh = pool.filter((puzzle) => !avoid.has(puzzle.id));
  if (fresh.length < 12) fresh = pool.filter((puzzle) => puzzle.id !== options.excludeId);
  if (fresh.length === 0) return null;

  let window = 140;
  let band = fresh.filter((puzzle) => Math.abs(puzzle.rating - options.rating) <= window);
  while (band.length < 8 && window < 900) {
    window += 140;
    band = fresh.filter((puzzle) => Math.abs(puzzle.rating - options.rating) <= window);
  }
  const choices = (band.length > 0 ? band : fresh)
    .map((puzzle) => ({ puzzle, distance: Math.abs(puzzle.rating - options.rating) }))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 28);
  const weights = choices.map((choice) => (1 / (1 + choice.distance / 45)) * themeWeight(choice.puzzle.themes, options.boost));
  let roll = Math.random() * weights.reduce((sum, weight) => sum + weight, 0);
  for (let i = 0; i < choices.length; i += 1) {
    roll -= weights[i];
    if (roll <= 0) return choices[i].puzzle;
  }
  return choices[0]?.puzzle ?? null;
}
