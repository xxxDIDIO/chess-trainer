import { describe, expect, it } from "vitest";
import { notePuzzleAttempt, notePuzzleSolved } from "../src/lib/actions";
import { freshSession, rightMove, showSolution, solvedToday, wrongMove } from "../src/lib/puzzleflow";
import { defaultState, normalizeState } from "../src/lib/storage";

describe("puzzle flow", () => {
  it("keeps the same puzzle after a wrong move and fails it only once", () => {
    const first = wrongMove(freshSession());
    expect(first.countFail).toBe(true);
    expect(first.session.failed).toBe(true);
    expect(first.session.solved).toBe(false);
    const again = wrongMove(first.session);
    expect(again.countFail).toBe(false);
    const continued = rightMove(first.session, false);
    expect(continued.done).toBe(false);
    expect(continued.countSuccess).toBe(false);
    const finished = rightMove(continued.session, true);
    expect(finished.done).toBe(true);
    expect(finished.countSuccess).toBe(false);
  });

  it("records success only when a clean line is finished", () => {
    const mid = rightMove(freshSession(), false);
    expect(mid.done).toBe(false);
    const end = rightMove(mid.session, true);
    expect(end.countSuccess).toBe(true);
    expect(end.done).toBe(true);
    const revealed = rightMove(showSolution(freshSession()), true);
    expect(revealed.countSuccess).toBe(false);
  });

  it("counts every solved puzzle toward the daily goal and keeps it after reload", () => {
    let state = defaultState();
    const puzzle = { id: "p1", rating: 700, themes: ["fork"] };
    state = notePuzzleAttempt(state, puzzle, false, "2026-12-10", 0);
    expect(state.settings.puzzleRating).toBeLessThan(700);
    expect(state.reviews.find((item) => item.id === "p1")?.due).toBe("2026-12-11");
    expect(solvedToday(state.days["2026-12-10"])).toBe(0);

    state = notePuzzleSolved(state, "2026-12-10", "main", "p1");
    state = notePuzzleSolved(state, "2026-12-10", "themed", "p2");
    state = notePuzzleSolved(state, "2026-12-10", "extra", "p3");
    state = notePuzzleSolved(state, "2026-12-10", "main", "p1");
    expect(solvedToday(state.days["2026-12-10"])).toBe(3);

    const restored = normalizeState(JSON.parse(JSON.stringify(state)));
    expect(solvedToday(restored.days["2026-12-10"])).toBe(3);
    expect(restored.reviews[0].id).toBe("p1");
    expect(restored.settings.puzzleRating).toBe(state.settings.puzzleRating);
  });
});
