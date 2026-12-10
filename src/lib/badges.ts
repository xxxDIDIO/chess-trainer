import type { AppState } from "../types";
import { currentStreak } from "./plan";

export type Badge = { id: string; title: string; detail: string; earned: boolean };

export function badges(state: AppState, today: string, lesson: { id: string; title: string }): Badge[] {
  const solved = Object.values(state.days).reduce((sum, day) => sum + day.puzzles.length + day.themed.length + day.extra.length, 0);
  const streak = currentStreak(state.days, today, state.settings.targets, lesson);
  const italian = state.course?.practiced.includes("quiet") ?? false;
  return [
    { id: "first", title: "Первая задача", detail: "Реши хотя бы одну задачу", earned: solved > 0 },
    { id: "fifty", title: "Полсотни", detail: "50 решённых задач", earned: solved >= 50 },
    { id: "streak3", title: "Три дня", detail: "Серия из трёх закрытых дней", earned: streak >= 3 },
    { id: "streak7", title: "Неделя", detail: "Серия из семи дней", earned: streak >= 7 },
    { id: "rating", title: "Рейтинг 800", detail: "Рейтинг задач дошёл до 800", earned: state.settings.puzzleRating >= 800 },
    { id: "italian", title: "Итальянская", detail: "Сыграй спокойную линию по памяти", earned: italian },
  ];
}
