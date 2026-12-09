import { readFileSync } from "node:fs";
import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { assessMove, classifyLoss, moveAccuracy, parseInfo, replayPgn, whiteEvalToCp } from "../src/lib/analysis";
import { noteGames, notePuzzleSolved, noteRating } from "../src/lib/actions";
import { isTenMinute, timeControlLabel } from "../src/lib/chesscom";
import { addDays } from "../src/lib/dates";
import { explorerUrl } from "../src/lib/explorer";
import { classifyMatePosition, MATE_PRESETS } from "../src/lib/mates";
import { sanToRu } from "../src/lib/notation";
import { lineMoves } from "../src/lib/openings";
import { LINES } from "../src/lib/openings";
import { buildChecklist, currentStreak, isComplete } from "../src/lib/plan";
import { parsePuzzles, nextPuzzleRating } from "../src/lib/puzzles";
import { defaultState, emptyDay, normalizeState } from "../src/lib/storage";
import { playUci } from "../src/lib/notation";

const lesson = { id: "hanging", title: "Висячие фигуры" };

describe("daily plan", () => {
  it("counts a day only when every item is done", () => {
    const targets = defaultState().settings.targets;
    const day = emptyDay();
    expect(isComplete(day, targets, lesson)).toBe(false);
    day.puzzles = Array.from({ length: 30 }, (_, i) => `p${i}`);
    day.themed = Array.from({ length: 20 }, (_, i) => `t${i}`);
    day.extra = Array.from({ length: 10 }, (_, i) => `e${i}`);
    day.rushPlays = 1;
    day.lessonId = "hanging";
    day.linesDone = ["italian", "e5", "d5"];
    day.gamesSeen = ["g1", "g2"];
    day.reviewed = ["g1", "g2"];
    day.mateQueen = 3;
    day.mateRook = 3;
    day.ratingLogged = true;
    expect(isComplete(day, targets, lesson)).toBe(true);
    expect(buildChecklist(day, targets, lesson).every((item) => item.done)).toBe(true);
  });

  it("ignores 15+10 and keeps a streak across yesterday", () => {
    expect(isTenMinute("600")).toBe(true);
    expect(isTenMinute("600+0")).toBe(true);
    expect(isTenMinute("900+10")).toBe(false);
    expect(timeControlLabel("900+10")).toBe("15+10");
    const targets = defaultState().settings.targets;
    const full = emptyDay();
    full.puzzles = Array.from({ length: 30 }, (_, i) => String(i));
    full.themed = Array.from({ length: 20 }, (_, i) => String(i));
    full.extra = Array.from({ length: 10 }, (_, i) => String(i));
    full.rushPlays = 1;
    full.lessonId = "fork";
    full.linesDone = ["italian", "e5", "d5"];
    full.gamesSeen = ["a", "b"];
    full.reviewed = ["a", "b"];
    full.mateQueen = 3;
    full.mateRook = 3;
    full.ratingLogged = true;
    const today = "2026-12-09";
    const days = { [addDays(today, -1)]: full, [addDays(today, -2)]: full };
    expect(currentStreak(days, today, targets, lesson)).toBe(2);
    days[today] = full;
    expect(currentStreak(days, today, targets, lesson)).toBe(3);
  });

  it("stores only ten-minute games on the day they ended", () => {
    const end = Math.floor(new Date(2026, 11, 9, 15, 0).getTime() / 1000);
    const state = noteGames(defaultState(), [
      { url: "ten", time_control: "600", end_time: end },
      { url: "long", time_control: "900+10", end_time: end },
    ]);
    expect(state.days["2026-12-09"].gamesSeen).toEqual(["ten"]);
  });

  it("lets a manual check close an item without erasing progress", () => {
    const targets = defaultState().settings.targets;
    const day = emptyDay();
    day.manual = { puzzles: true };
    const item = buildChecklist(day, targets, lesson).find((entry) => entry.id === "puzzles");
    expect(item?.done).toBe(true);
    expect(item?.auto).toBe(false);
  });
});

describe("puzzles and mates", () => {
  it("plays every bundled puzzle and mates the mate-in-1 set", () => {
    const pack = parsePuzzles(JSON.parse(readFileSync("public/puzzles.json", "utf8")));
    expect(pack.length).toBeGreaterThan(3000);
    let mates = 0;
    for (const puzzle of pack) {
      const chess = new Chess(puzzle.fen);
      for (const uci of puzzle.moves) playUci(chess, uci);
      if (puzzle.themes.includes("mateIn1")) {
        expect(chess.isCheckmate()).toBe(true);
        mates += 1;
      }
    }
    expect(mates).toBeGreaterThan(100);
  });

  it("updates a personal puzzle rating and does not double-count a solve", () => {
    expect(nextPuzzleRating(700, 700, true)).toBeGreaterThan(700);
    expect(nextPuzzleRating(700, 700, false)).toBeLessThan(700);
    const once = notePuzzleSolved(defaultState(), "2026-12-09", "main", "abc");
    const twice = notePuzzleSolved(once, "2026-12-09", "main", "abc");
    expect(twice.days["2026-12-09"].puzzles).toEqual(["abc"]);
  });

  it("detects mate and stalemate on the curated drills", () => {
    for (const kind of ["queen", "rook"] as const) {
      const trap = new Chess(MATE_PRESETS[kind].trap);
      playUci(trap, MATE_PRESETS[kind].trapUci);
      expect(classifyMatePosition(trap, kind)).toBe("stalemate");
      const mate = new Chess(MATE_PRESETS[kind].mate);
      playUci(mate, MATE_PRESETS[kind].mateUci);
      expect(classifyMatePosition(mate, kind)).toBe("mate");
    }
  });

  it("keeps opening lines legal for the side that trains them", () => {
    for (const line of LINES) {
      const moves = lineMoves(line);
      expect(moves.length).toBe(line.sans.length);
      expect(moves.some((move) => move.color === (line.color === "white" ? "w" : "b"))).toBe(true);
    }
  });
});

describe("review math and explorer", () => {
  it("parses engine info and names a blunder", () => {
    const info = parseInfo("info depth 10 score cp 34 nodes 10 pv e2e4 e7e5");
    expect(info?.cp).toBe(34);
    expect(info?.pv[0]).toBe("e2e4");
    expect(classifyLoss(300, false)).toBe("blunder");
    expect(classifyLoss(10, false)).toBe("best");
    expect(moveAccuracy(80, 80, "w")).toBeGreaterThan(90);
    expect(whiteEvalToCp(null, -2)).toBeLessThan(0);
  });

  it("replays a short game and keeps one rating point per day", () => {
    const replay = replayPgn('[White "A"]\n[Black "B"]\n\n1. f3 e5 2. g4 Qh4#');
    expect(replay.moves).toHaveLength(4);
    expect(new Chess(replay.fens.at(-1)!).isCheckmate()).toBe(true);
    const assessed = assessMove(
      { bestmove: "d1h5", cp: 200, mate: null, depth: 8, pv: ["d1h5"] },
      { bestmove: "e7e5", cp: -400, mate: null, depth: 8, pv: ["e7e5"] },
      { from: "g1", to: "f3", san: "Nf3", color: "w" },
    );
    expect(assessed?.mark).toBe("blunder");
    let state = noteRating(defaultState(), "2026-12-09", 456, "auto");
    state = noteRating(state, "2026-12-09", 470, "manual");
    expect(state.ratings).toEqual([{ date: "2026-12-09", rating: 470, source: "manual" }]);
    expect(state.days["2026-12-09"].ratingLogged).toBe(true);
  });

  it("asks Lichess for rapid games in the chosen rating band", () => {
    const url = explorerUrl({ source: "lichess", play: ["e2e4", "e7e5"], ratings: [0, 1000, 1200] });
    expect(url).toContain("https://explorer.lichess.ovh/lichess?");
    expect(url).toContain("speeds=rapid%2Cclassical");
    expect(url).toContain("ratings=0%2C1000%2C1200");
    expect(url).toContain("play=e2e4%2Ce7e5");
    expect(explorerUrl({ source: "masters", play: [], ratings: [] })).toContain("/masters?");
  });

  it("translates piece letters and survives a broken save", () => {
    expect(sanToRu("Nxe5+")).toBe("К:e5+");
    expect(sanToRu("O-O")).toBe("0-0");
    const restored = normalizeState({ settings: { username: "bigbobiss", puzzleRating: 820 } });
    expect(restored.settings.puzzleRating).toBe(820);
    expect(restored.settings.targets.puzzles).toBe(30);
  });
});
