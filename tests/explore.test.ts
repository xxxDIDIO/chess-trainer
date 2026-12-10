import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { bookReply, explainPosition, positionKey } from "../src/lib/explore";
import { OPENING_COURSES } from "../src/openings/catalog";
import { ENDGAMES } from "../src/lib/endgame";
import { VISION_ABOUT } from "../src/lib/vision";

describe("opponent move exploration", () => {
  it("uses the prepared Italian sideline after Nd4", () => {
    const italian = OPENING_COURSES.find((course) => course.id === "italian");
    if (!italian) throw new Error("missing");
    const chess = new Chess();
    for (const san of ["e4", "e5", "Nf3", "Nc6", "Bc4", "Nd4"]) chess.move(san);
    const book = bookReply(italian, chess.fen());
    expect(book?.san).toBe("c3");
    expect(book?.known).toBe(true);
    const notes = explainPosition({ playedSan: "Nd4", playedCheck: false, playedCapture: false, book, engineSan: "c3" });
    expect(notes.some((note) => note.text.includes("c3") || note.text.includes("Qg5") || note.moves.includes("c3"))).toBe(true);
    expect(positionKey(chess.fen())).toBe(positionKey(chess.fen().replace(/ \d+ \d+$/, " 9 9")));
  });

  it("still explains a move that is not in the course", () => {
    const notes = explainPosition({ playedSan: "a5", playedCheck: false, playedCapture: false, book: null, engineSan: "Nf3" });
    expect(notes.length).toBeGreaterThan(0);
    expect(notes.some((note) => note.moves.includes("Nf3") || note.text.includes("Кf3"))).toBe(true);
  });

  it("has a short text for every endgame and both vision drills", () => {
    for (const drill of ENDGAMES) expect(drill.hint.length).toBeGreaterThan(20);
    expect(VISION_ABOUT.name.text.length).toBeGreaterThan(20);
    expect(VISION_ABOUT.knight.text.length).toBeGreaterThan(20);
  });
});
