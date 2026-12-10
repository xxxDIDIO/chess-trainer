import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { assembleReport, classifyWin, idsToAnalyze, personalPuzzle, tagsForMove } from "../src/lib/deepfocus";
import { applyMove } from "../src/lib/notation";
import { themeWeight } from "../src/lib/puzzles";
import type { FocusGame } from "../src/types";

describe("deep focus", () => {
  it("classifies a drop in winning chances like a game review", () => {
    expect(classifyWin(60, 59, false)).toBe("best");
    expect(classifyWin(60, 52, false)).toBe("inaccuracy");
    expect(classifyWin(70, 40, false)).toBe("blunder");
    expect(classifyWin(40, 10, true)).toBe("best");
  });

  it("skips games that were already analyzed", () => {
    expect(idsToAnalyze(["a", "b"], { a: { id: "a" } })).toEqual(["b"]);
  });

  it("marks a hanging piece and a missed free capture", () => {
    const hanging = tagsForMove({
      fenBefore: "4k3/8/8/8/8/1n6/8/N3K3 w - - 0 1",
      playedUci: "e1e2",
      bestUci: "a1b3",
      you: "w",
      mate: null,
      beforeCp: 0,
      afterCp: -400,
      clock: 8,
      ply: 30,
    });
    expect(hanging).toContain("hanging");
    expect(hanging).toContain("time");
    const free = tagsForMove({
      fenBefore: "4k3/8/8/8/8/1n6/Q7/4K3 w - - 0 1",
      playedUci: "e1e2",
      bestUci: "a2b3",
      you: "w",
      mate: null,
      beforeCp: 200,
      afterCp: -100,
      clock: 90,
      ply: 24,
    });
    expect(free).toContain("free");
    const allowed = tagsForMove({
      fenBefore: "r5k1/8/8/8/8/8/5PPP/6K1 w - - 0 1",
      playedUci: "g1h1",
      bestUci: "g1f1",
      you: "w",
      mate: null,
      beforeCp: 0,
      afterCp: -800,
      clock: null,
      ply: 40,
    });
    expect(allowed).toContain("allow");
    const replay = new Chess();
    expect(applyMove(replay, "e2e4")).toBeTruthy();
    expect(applyMove(replay, "e5")).toBeTruthy();
  });

  it("turns a blunder into a one-move puzzle and compares two reports", () => {
    const puzzle = personalPuzzle("game", { ply: 4, fen: "8/8/8/8/8/8/8/4K2k w - - 0 1", best: "e1d2", tags: ["hanging"], mark: "blunder" });
    expect(puzzle?.userFirst).toBe(true);
    expect(puzzle?.moves).toEqual(["e1d2"]);
    expect(new Chess(puzzle!.fen).move({ from: "e1", to: "d2" })).toBeTruthy();
    const game = {
      id: "g",
      opening: "Итальянская",
      you: "w" as const,
      white: "a",
      black: "b",
      accuracy: 40,
      result: "loss",
      sans: ["e4"],
      moves: [
        { ply: 0, san: "a3", uci: "a2a3", best: "e2e4", mark: "blunder" as const, accuracy: 20, tags: ["fork"], fen: "start" },
        { ply: 2, san: "h3", uci: "h2h3", best: "d2d4", mark: "mistake" as const, accuracy: 30, tags: ["fork"], fen: "start" },
      ],
    } satisfies FocusGame;
    const first = assembleReport([game], undefined, { at: "2026-12-01", name: "a", source: "chesscom" });
    const second = assembleReport([{ ...game, moves: [] }], first.counts, { at: "2026-12-10", name: "a", source: "chesscom" });
    expect(first.top[0]?.key).toBe("fork");
    expect(second.deltas.join(" ")).toMatch(/реже/);
    expect(themeWeight(["fork"], ["fork"])).toBe(4);
    expect(themeWeight(["pin"], ["fork"])).toBe(1);
  });
});
