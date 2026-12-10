import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MiniBoard } from "../src/components/MiniBoard";
import { MODE_CARDS, chapterAction, chapterCanStart, firstPlayableStep, nextChapterId } from "../src/lib/coursestart";
import { OPENING_COURSES } from "../src/openings/catalog";

describe("opening chapters start", () => {
  it("starts every chapter of every opening and draws the first board", () => {
    expect(MODE_CARDS.map((mode) => mode.id)).toEqual(["learn", "practice", "odd", "explore"]);
    for (const course of OPENING_COURSES) {
      const chapters = [...course.lines, ...course.deviations];
      expect(chapters.length).toBeGreaterThan(0);
      for (const line of chapters) {
        expect(chapterCanStart(line), `${course.id}:${line.id}`).toBe(true);
        const start = firstPlayableStep(line);
        expect(start.actor, line.id).toBe("you");
        expect(start.san, line.id).not.toBe("");
        const html = renderToStaticMarkup(createElement(MiniBoard, { fen: start.fen }));
        expect(html).toContain("mini-board");
        expect(html).toContain(`data-fen="${start.fen}"`);
        expect(html).toContain("♟");
      }
      if (course.color === "b") {
        expect(firstPlayableStep(course.lines[0]).ply).toBeGreaterThan(0);
      }
    }
  });

  it("picks the first unfinished chapter and the right button", () => {
    expect(chapterAction("new", false)).toBe("Начать");
    expect(chapterAction("studied", false)).toBe("Продолжить");
    expect(chapterAction("mastered", true)).toBe("Повторить");
    expect(nextChapterId(
      [{ id: "a", title: "", blurb: "", practice: true, moves: [] }, { id: "b", title: "", blurb: "", practice: true, moves: [] }],
      ["studied", "new"],
      [false, false],
    )).toBe("b");
  });
});
