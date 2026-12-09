import type { DayLog, ItemId, Targets } from "../types";
import { emptyDay } from "./storage";
import { addDays } from "./dates";

export type CheckItem = {
  id: ItemId;
  title: string;
  detail: string;
  current: number;
  target: number;
  done: boolean;
  auto: boolean;
  href: string;
};

const REQUIRED_LINES = ["italian", "e5", "d5"];

function capped(current: number, target: number): number {
  if (target <= 0) return 0;
  return current;
}

export function buildChecklist(day: DayLog | undefined, targets: Targets, lesson: { id: string; title: string }): CheckItem[] {
  const log = day ?? emptyDay();
  const manual = log.manual ?? {};
  const played = log.gamesSeen.length;
  const reviewed = log.reviewed.filter((url) => log.gamesSeen.includes(url)).length;
  const lines = REQUIRED_LINES.filter((id) => log.linesDone.includes(id)).length;
  const queenOk = targets.mateQueen <= 0 || log.mateQueen >= targets.mateQueen;
  const rookOk = targets.mateRook <= 0 || log.mateRook >= targets.mateRook;
  const gamesAuto = targets.games <= 0 || played >= targets.games;
  const reviewAuto = targets.games <= 0 || (played >= targets.games && reviewed >= targets.games);

  const items: Omit<CheckItem, "done">[] = [
    {
      id: "puzzles",
      title: "Задачи",
      detail: "Смешанные, около твоего уровня",
      current: capped(log.puzzles.length, targets.puzzles),
      target: targets.puzzles,
      auto: targets.puzzles <= 0 || log.puzzles.length >= targets.puzzles,
      href: "/puzzles?mode=main",
    },
    {
      id: "themed",
      title: "Темы: висячие, вилки, мат",
      detail: "Висячие фигуры, вилки и мат",
      current: capped(log.themed.length, targets.themed),
      target: targets.themed,
      auto: targets.themed <= 0 || log.themed.length >= targets.themed,
      href: "/puzzles?mode=themed",
    },
    {
      id: "rush",
      title: "Раш 5 минут",
      detail: log.rushBestToday > 0 ? `Лучший сегодня: ${log.rushBestToday}` : "Три ошибки, сложность растёт",
      current: log.rushPlays > 0 ? 1 : 0,
      target: 1,
      auto: log.rushPlays > 0,
      href: "/rush",
    },
    {
      id: "lesson",
      title: "Урок недели",
      detail: lesson.title,
      current: log.lessonId ? 1 : 0,
      target: 1,
      auto: Boolean(log.lessonId),
      href: `/lessons/${lesson.id}`,
    },
    {
      id: "openings",
      title: "Дебюты",
      detail: "Итальянская белыми, 1…e5 и 1…d5 чёрными",
      current: lines,
      target: REQUIRED_LINES.length,
      auto: lines >= REQUIRED_LINES.length,
      href: "/openings?tab=lines",
    },
    {
      id: "games",
      title: "Партии по 10 минут",
      detail: "Только контроль 10+0. 15+10 не считается",
      current: capped(played, targets.games),
      target: targets.games,
      auto: gamesAuto,
      href: "/games",
    },
    {
      id: "review",
      title: "Разбор партий",
      detail: "Каждая сегодняшняя партия на 10 минут",
      current: capped(reviewed, targets.games),
      target: targets.games,
      auto: reviewAuto,
      href: "/games",
    },
    {
      id: "mates",
      title: "Маты без пата",
      detail: `Ферзь ${log.mateQueen} из ${targets.mateQueen} · ладья ${log.mateRook} из ${targets.mateRook}`,
      current: Math.min(log.mateQueen, targets.mateQueen) + Math.min(log.mateRook, targets.mateRook),
      target: targets.mateQueen + targets.mateRook,
      auto: queenOk && rookOk,
      href: "/mates",
    },
    {
      id: "extra",
      title: "Ещё задачи",
      detail: "Короткий повтор в конце",
      current: capped(log.extra.length, targets.extra),
      target: targets.extra,
      auto: targets.extra <= 0 || log.extra.length >= targets.extra,
      href: "/puzzles?mode=extra",
    },
    {
      id: "rating",
      title: "Записать рейтинг",
      detail: "Рапид с chess.com или своя цифра",
      current: log.ratingLogged ? 1 : 0,
      target: 1,
      auto: log.ratingLogged,
      href: "/rating",
    },
  ];

  return items.map((item) => ({
    ...item,
    done: item.auto || Boolean(manual[item.id]),
  }));
}

export function isComplete(day: DayLog | undefined, targets: Targets, lesson: { id: string; title: string }): boolean {
  return buildChecklist(day, targets, lesson).every((item) => item.done);
}

export function hasActivity(day: DayLog | undefined): boolean {
  if (!day) return false;
  return (
    day.puzzles.length + day.themed.length + day.extra.length > 0 ||
    day.rushPlays > 0 ||
    Boolean(day.lessonId) ||
    day.linesDone.length > 0 ||
    day.mateQueen + day.mateRook + day.mateStalemates > 0 ||
    day.reviewed.length > 0 ||
    day.gamesSeen.length > 0 ||
    day.ratingLogged ||
    Object.values(day.manual).some(Boolean)
  );
}

export function currentStreak(
  days: Record<string, DayLog>,
  today: string,
  targets: Targets,
  lesson: { id: string; title: string },
): number {
  let cursor = isComplete(days[today], targets, lesson) ? today : addDays(today, -1);
  let streak = 0;
  while (days[cursor] && isComplete(days[cursor], targets, lesson)) {
    streak += 1;
    cursor = addDays(cursor, -1);
    if (streak > 4000) break;
  }
  return streak;
}

export function displayName(username: string): string {
  const name = username.trim();
  if (!name) return "Гость";
  return name.toLowerCase() === "bigbobiss" ? "Егор" : name;
}
