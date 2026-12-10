import type { CourseProgress } from "../types";
import { addDays } from "./dates";

export type LineRecord = {
  studied: boolean;
  cleanRuns: number;
  cleanDays: string[];
  due: string;
};

export type LineView = "new" | "studied" | "firm" | "mastered";

export const LINE_LABEL: Record<LineView, string> = {
  new: "не начато",
  studied: "изучено",
  firm: "закреплено",
  mastered: "освоено",
};

export function lineKey(courseId: string, lineId: string): string {
  return `${courseId}:${lineId}`;
}

export function emptyLine(): LineRecord {
  return { studied: false, cleanRuns: 0, cleanDays: [], due: "" };
}

export function readLine(course: CourseProgress, courseId: string, lineId: string): LineRecord {
  const saved = course.lines[lineKey(courseId, lineId)] ?? course.lines[lineId];
  if (saved) return saved;
  if (course.practiced.includes(lineId) || course.practiced.includes(lineKey(courseId, lineId))) {
    return { studied: true, cleanRuns: 1, cleanDays: [], due: "" };
  }
  return emptyLine();
}

export function celebrationFor(before: LineView, after: LineView): { title: string; text: string; strong: boolean } | null {
  if (before === after) return null;
  if (after === "mastered") return { title: "Освоено", text: "Три чистых дня. Эта ветка твоя.", strong: true };
  if (after === "firm") return { title: "Закреплено", text: "Чисто по памяти. Повтори через день.", strong: true };
  if (after === "studied" && before === "new") return { title: "Изучено", text: "Линия пройдена. Теперь попробуй по памяти.", strong: false };
  return null;
}

export function lineView(record: LineRecord): LineView {
  if (record.cleanDays.length >= 3) return "mastered";
  if (record.cleanRuns >= 1) return "firm";
  if (record.studied) return "studied";
  return "new";
}

export function isDue(record: LineRecord, today: string): boolean {
  return Boolean(record.due) && record.due <= today && lineView(record) !== "new";
}

export function markStudied(record: LineRecord): LineRecord {
  return { ...record, studied: true };
}

/** A clean memory run. The third different day counts as mastered and the review waits a week. */
export function markClean(record: LineRecord, today: string): LineRecord {
  const cleanDays = record.cleanDays.includes(today) ? record.cleanDays : [...record.cleanDays, today].slice(-8);
  const gap = cleanDays.length >= 3 ? 7 : cleanDays.length === 2 ? 3 : 1;
  return {
    studied: true,
    cleanRuns: record.cleanRuns + 1,
    cleanDays,
    due: addDays(today, gap),
  };
}

export function openingScore(records: LineRecord[]): { percent: number; done: boolean; firm: number } {
  if (records.length === 0) return { percent: 0, done: false, firm: 0 };
  const points = records.reduce((sum, record) => {
    const view = lineView(record);
    if (view === "firm" || view === "mastered") return sum + 1;
    if (view === "studied") return sum + 0.5;
    return sum;
  }, 0);
  const firm = records.filter((record) => {
    const view = lineView(record);
    return view === "firm" || view === "mastered";
  }).length;
  return { percent: Math.round((points / records.length) * 100), done: firm === records.length, firm };
}

export function writeLine(course: CourseProgress, courseId: string, lineId: string, record: LineRecord): CourseProgress {
  const key = lineKey(courseId, lineId);
  const practiced = record.cleanRuns > 0 ? [...new Set([...course.practiced, lineId])] : course.practiced;
  return { practiced, lines: { ...course.lines, [key]: record } };
}
