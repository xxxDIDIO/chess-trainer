import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MiniBoard } from "../src/components/MiniBoard";
import { MODE_CARDS, chapterAction, chapterCanStart, chapterIdeas, completionActions, firstPlayableStep, listedMoves, memoryHintAfter, nextChapterId, secretMode, stepText, type LessonMode } from "../src/lib/coursestart";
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

  it("resets a memory hint after the corrected move and hides the moves still ahead", () => {
    let level = memoryHintAfter(0, "wrong");
    expect(level).toBe(1);
    level = memoryHintAfter(level, "button");
    expect(level).toBe(2);
    level = memoryHintAfter(level, "correct");
    expect(level).toBe(0);
    level = memoryHintAfter(0, "button");
    expect(level).toBe(1);
    level = memoryHintAfter(level, "correct");
    expect(level).toBe(0);
    const moves = [{ san: "e4" }, { san: "e5" }, { san: "Nf3" }];
    expect(listedMoves(moves, 1, true).map((move) => move.san)).toEqual(["e4"]);
    expect(listedMoves(moves, 1, true).map((move) => move.san)).not.toContain("Nf3");
    expect(secretMode("practice")).toBe(true);
    expect(secretMode("learn")).toBe(false);
  });

  it("offers completion actions for every chapter and mode", () => {
    const modes: LessonMode[] = ["learn", "practice", "odd", "explore"];
    for (const course of OPENING_COURSES) {
      const other = OPENING_COURSES.find((item) => item.id !== course.id);
      const pools = [course.lines, course.deviations];
      for (const pool of pools) {
        pool.forEach((line, index) => {
          expect(chapterIdeas(line).length).toBeGreaterThan(0);
          for (const move of line.moves) {
            expect(stepText(move, course.color)).toMatch(/\S/);
          }
          for (const mode of modes) {
            const actions = completionActions({
              mode,
              hasNext: index < pool.length - 1,
              hasDeviations: course.deviations.length > 0,
              otherTitle: other ? other.title : "",
            });
            const labels = actions.map((action) => action.label);
            expect(labels, `${course.id}:${line.id}:${mode}`).toContain("Пройти ещё раз");
            expect(labels).toContain("К главам");
            if (mode === "learn" || mode === "explore") expect(labels).toContain("Закрепить по памяти");
            if (index < pool.length - 1) expect(labels).toContain("Следующая глава");
            if (index === pool.length - 1 && mode !== "odd") expect(labels).toContain("Нестандартные ответы");
          }
        });
      }
    }
  });
});
