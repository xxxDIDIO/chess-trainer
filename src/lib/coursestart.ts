import { Chess } from "chess.js";
import type { CourseLine, CourseMove } from "../openings/italian";
import { LINE_LABEL, type LineView } from "./courseprogress";
import { sanToRu } from "./notation";

export type LessonMode = "learn" | "practice" | "odd" | "explore";
export type HintLevel = 0 | 1 | 2;

/** Memory hint stays on the current move only. A correct play clears it. */
export function memoryHintAfter(level: HintLevel, event: "wrong" | "button" | "correct"): HintLevel {
  if (event === "correct") return 0;
  if (event === "wrong") return level < 1 ? 1 : level;
  return Math.min(2, level + 1) as HintLevel;
}

export function secretMode(mode: LessonMode): boolean {
  return mode === "practice" || mode === "odd";
}

export function listedMoves<T extends { san: string }>(moves: T[], ply: number, secret: boolean): T[] {
  return secret ? moves.slice(0, ply) : moves;
}

export type CompletionAction = {
  id: "memory" | "next" | "again" | "menu" | "odd" | "other";
  label: string;
};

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

export function chapterIdeas(line: CourseLine): string[] {
  const says = line.moves.filter((move) => move.actor === "you" && move.say.trim()).map((move) => move.say.trim());
  if (says.length >= 2) return says.slice(0, 3);
  const bits = line.blurb.split(/(?<=[.!])\s+/).map((bit) => bit.trim()).filter(Boolean);
  return [...says, ...bits].slice(0, 3);
}

export function stepText(move: CourseMove, student: "w" | "b"): string {
  if (move.say.trim()) return move.say;
  const who = move.actor === "you" ? "Твой ход" : student === "b" ? "Ход белых" : "Ход чёрных";
  return `${who} ${sanToRu(move.san)}. Так продолжается линия.`;
}

export function statusChange(before: LineView, after: LineView): string {
  if (before === after) return LINE_LABEL[after];
  return `${LINE_LABEL[before]} → ${LINE_LABEL[after]}`;
}

export function completionActions(input: {
  mode: LessonMode;
  hasNext: boolean;
  hasDeviations: boolean;
  otherTitle: string;
}): CompletionAction[] {
  const actions: CompletionAction[] = [];
  if (input.mode === "learn" || input.mode === "explore") {
    actions.push({ id: "memory", label: "Закрепить по памяти" });
  }
  if (input.hasNext) {
    actions.push({ id: "next", label: "Следующая глава" });
  } else {
    if (input.hasDeviations && input.mode !== "odd") actions.push({ id: "odd", label: "Нестандартные ответы" });
    if (input.otherTitle) actions.push({ id: "other", label: input.otherTitle });
  }
  actions.push({ id: "again", label: "Пройти ещё раз" });
  actions.push({ id: "menu", label: "К главам" });
  return actions;
}

export const MODE_CARDS = [
  { id: "learn" as const, title: "Объяснение", text: "Стрелка на каждом твоём ходе", icon: "1" },
  { id: "practice" as const, title: "По памяти", text: "Стрелка только после ошибки", icon: "2" },
  { id: "odd" as const, title: "Нестандартные", text: "Частые ходы соперника", icon: "3" },
  { id: "explore" as const, title: "Ход соперника", text: "Любой ход, ответ со стрелкой", icon: "4" },
];
