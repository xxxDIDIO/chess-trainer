import { describe, expect, it } from "vitest";
import { celebrationFor, isDue, lineView, markClean, markStudied, openingScore, readLine } from "../src/lib/courseprogress";
import { defaultState, normalizeState } from "../src/lib/storage";
import { mergeAppState } from "../src/lib/merge";

describe("opening progress", () => {
  it("moves from not started to studied, then firm, then mastered on different days", () => {
    const fresh = readLine(defaultState().course, "italian", "quiet");
    expect(lineView(fresh)).toBe("new");
    const studied = markStudied(fresh);
    expect(lineView(studied)).toBe("studied");
    const day1 = markClean(studied, "2026-12-01");
    expect(lineView(day1)).toBe("firm");
    expect(day1.due).toBe("2026-12-02");
    const day2 = markClean(day1, "2026-12-03");
    const day3 = markClean(day2, "2026-12-08");
    expect(lineView(day3)).toBe("mastered");
    expect(celebrationFor("new", "studied")?.title).toBe("Изучено");
    expect(celebrationFor("studied", "firm")?.title).toBe("Закреплено");
    expect(celebrationFor("firm", "mastered")?.strong).toBe(true);
    expect(celebrationFor("firm", "firm")).toBeNull();
    expect(day3.due).toBe("2026-12-15");
    expect(isDue(day1, "2026-12-02")).toBe(true);
    expect(isDue(day1, "2026-12-01")).toBe(false);
  });

  it("shows a checkmark only when every line is firm and keeps progress after sync", () => {
    const studied = markStudied(readLine(defaultState().course, "italian", "quiet"));
    const firm = markClean(studied, "2026-12-01");
    expect(openingScore([studied, firm]).percent).toBe(75);
    expect(openingScore([firm, firm]).done).toBe(true);
    const local = defaultState();
    local.course = { practiced: ["quiet"], lines: { "italian:quiet": firm, "italian:d4": studied } };
    const remote = defaultState();
    remote.course = { practiced: [], lines: { "italian:d4": markClean(studied, "2026-12-04") } };
    const merged = mergeAppState(local, remote);
    const restored = normalizeState(JSON.parse(JSON.stringify(merged)));
    expect(restored.course.lines["italian:quiet"].cleanRuns).toBe(1);
    expect(restored.course.lines["italian:d4"].cleanRuns).toBe(1);
    expect(lineView(readLine(restored.course, "italian", "quiet"))).toBe("firm");
  });
});
