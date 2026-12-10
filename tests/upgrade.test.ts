import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { badges } from "../src/lib/badges";
import { ENDGAMES } from "../src/lib/endgame";
import { whyBest } from "../src/lib/explain";
import { glickoLite } from "../src/lib/glicko";
import { scheduleReview } from "../src/lib/srs";
import { analyzeGames } from "../src/lib/weakspots";
import { boardSquares, knightAttacks } from "../src/lib/vision";
import { OPENING_COURSES } from "../src/openings/catalog";
import { defaultState } from "../src/lib/storage";

describe("upgrade", () => {
  it("plays every opening line and sideline with legal moves", () => {
    for (const course of OPENING_COURSES) {
      expect(course.deviations.length).toBeGreaterThan(0);
      for (const line of [...course.lines, ...course.deviations]) {
        const chess = new Chess();
        for (const move of line.moves) {
          const played = chess.move(move.san);
          expect(played, `${course.id} ${line.id} ${move.san}`).toBeTruthy();
          expect(played.color).toBe(move.actor === "you" ? course.color : course.color === "w" ? "b" : "w");
        }
      }
    }
  });

  it("raises rating after a correct puzzle and schedules a miss", () => {
    const up = glickoLite(700, 180, 700, true);
    const down = glickoLite(700, 180, 700, false);
    expect(up.rating).toBeGreaterThan(700);
    expect(down.rating).toBeLessThan(700);
    expect(scheduleReview([], "p1", false, "2026-12-10")).toEqual([{ id: "p1", due: "2026-12-11", step: 0 }]);
    expect(scheduleReview([{ id: "p1", due: "2026-12-11", step: 0 }], "p1", false, "2026-12-11")[0].due).toBe("2026-12-14");
    expect(scheduleReview([{ id: "p1", due: "2026-12-11", step: 0 }], "p1", true, "2026-12-11")).toEqual([]);
  });

  it("names knight attacks and a weak-spot report", () => {
    expect(knightAttacks("c3").sort()).toEqual(["a2", "a4", "b1", "b5", "d1", "d5", "e2", "e4"]);
    const report = analyzeGames([
      { moves: ["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5"], winner: "black", opening: "Итальянская", you: "white" },
    ]);
    expect(report.games).toBe(1);
    expect(report.phases.opening).toBe(1);
    expect(report.lines.length).toBeGreaterThan(0);
  });

  it("loads endgame drills and explains a theme", () => {
    for (const drill of ENDGAMES) {
      const chess = new Chess(drill.fen);
      expect(chess.turn(), drill.id).toBe("w");
      expect(chess.isCheck(), drill.id).toBe(false);
      expect(chess.isGameOver(), drill.id).toBe(false);
    }
    expect(boardSquares("w").slice(0, 8)).toEqual(["a8", "b8", "c8", "d8", "e8", "f8", "g8", "h8"]);
    expect(boardSquares("w").slice(56)).toEqual(["a1", "b1", "c1", "d1", "e1", "f1", "g1", "h1"]);
    expect(boardSquares("w")[36]).toBe("e4");
    expect(boardSquares("b")[0]).toBe("h1");
    expect(boardSquares("b")[7]).toBe("a1");
    expect(boardSquares("b")[56]).toBe("h8");
    expect(boardSquares("b")[63]).toBe("a8");
    expect(whyBest(["fork"])).toMatch(/две/);
    const state = defaultState();
    state.settings.puzzleRating = 800;
    expect(badges(state, "2026-12-10", { id: "hanging", title: "Висячие" }).find((badge) => badge.id === "rating")?.earned).toBe(true);
  });
});
