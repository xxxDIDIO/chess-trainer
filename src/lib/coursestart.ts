import { Chess } from "chess.js";
import type { CourseLine } from "../openings/italian";
import type { LineView } from "./courseprogress";

export type PlayableStep = {
  fen: string;
  ply: number;
  san: string;
  actor: "you" | "opp";
};

/** Skip the opponent's opening moves so the first thing on the board is the student's turn. */
export function firstPlayableStep(line: CourseLine): PlayableStep {
  const chess = new Chess();
  let ply = 0;
  while (ply < line.moves.length && line.moves[ply].actor === "opp") {
    const played = chess.move(line.moves[ply].san);
    if (!played) break;
    ply += 1;
  }
  const step = line.moves[ply];
  return {
    fen: chess.fen(),
    ply,
    san: step?.san ?? "",
    actor: step?.actor ?? "you",
  };
}

export function chapterCanStart(line: CourseLine): boolean {
  const start = firstPlayableStep(line);
  if (new Chess(start.fen).board().length !== 8) return false;
  if (!start.san) return true;
  try {
    return Boolean(new Chess(start.fen).move(start.san));
  } catch {
    return false;
  }
}

export function chapterAction(view: LineView, due: boolean): "Начать" | "Продолжить" | "Повторить" {
  if (view === "new") return "Начать";
  if (due) return "Повторить";
  return "Продолжить";
}

export function nextChapterId(lines: CourseLine[], views: LineView[], due: boolean[]): string {
  const dueIndex = due.findIndex(Boolean);
  if (dueIndex >= 0) return lines[dueIndex].id;
  const fresh = views.findIndex((view) => view === "new");
  if (fresh >= 0) return lines[fresh].id;
  return lines[0]?.id ?? "";
}

export const MODE_CARDS = [
  { id: "learn" as const, title: "Объяснение", text: "Стрелка на каждом твоём ходе", icon: "1" },
  { id: "practice" as const, title: "По памяти", text: "Стрелка только после ошибки", icon: "2" },
  { id: "odd" as const, title: "Нестандартные", text: "Частые ходы соперника", icon: "3" },
  { id: "explore" as const, title: "Ход соперника", text: "Любой ход, ответ со стрелкой", icon: "4" },
];
