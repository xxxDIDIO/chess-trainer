import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { badges } from "../src/lib/badges";
import { ENDGAMES } from "../src/lib/endgame";
import { whyBest } from "../src/lib/explain";
import { glickoLite } from "../src/lib/glicko";
import { scheduleReview } from "../src/lib/srs";
import { analyzeGames } from "../src/lib/weakspots";
import { knightAttacks } from "../src/lib/vision";
import { ITALIAN } from "../src/openings/italian";
import { defaultState } from "../src/lib/storage";

describe("upgrade", () => {
  it("plays every Italian line with legal moves", () => {
    for (const line of ITALIAN.lines) {
      const chess = new Chess();
      for (const move of line.moves) {
        const played = chess.move(move.san);
        expect(played, `${line.id} ${move.san}`).toBeTruthy();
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
      expect(new Chess(drill.fen).turn()).toBe("w");
    }
    expect(whyBest(["fork"])).toMatch(/две/);
    const state = defaultState();
    state.settings.puzzleRating = 800;
    expect(badges(state, "2026-12-10", { id: "hanging", title: "Висячие" }).find((badge) => badge.id === "rating")?.earned).toBe(true);
  });
});
