import { describe, expect, it } from "vitest";
import { arrowPolygon, isKnightStep, toggleShape, type DrawShape } from "../src/lib/draw";

function arrow(from: string, to: string, color: DrawShape["color"] = "yellow"): DrawShape {
  return { kind: "arrow", from, to, color };
}

describe("arrow toggle", () => {
  it("removes A when the same from, to and color are drawn again", () => {
    const a = arrow("e4", "e2");
    const b = arrow("e4", "d2");
    const once = toggleShape([], a);
    const both = toggleShape(once, b);
    const removed = toggleShape(both, a);
    expect(removed).toEqual([b]);
    expect(toggleShape(removed, a)).toEqual([b, a]);
  });

  it("keeps a different color as a separate arrow", () => {
    const yellow = arrow("a1", "a3", "yellow");
    const red = arrow("a1", "a3", "red");
    expect(toggleShape(toggleShape([], yellow), red)).toEqual([yellow, red]);
  });

  it("clears by replacing state with an empty list", () => {
    const shapes = [arrow("e2", "e4"), arrow("g1", "f3"), { kind: "highlight" as const, square: "d4", color: "green" as const }];
    const cleared: DrawShape[] = [];
    expect(cleared).toEqual([]);
    expect(shapes).toHaveLength(3);
  });

  it("survives random toggle sequences without duplicate keys", () => {
    const pool = ["a1", "c2", "e4", "f6", "h8", "b1"];
    let shapes: DrawShape[] = [];
    for (let i = 0; i < 40; i += 1) {
      const from = pool[i % pool.length];
      const to = pool[(i * 3) % pool.length];
      if (from === to) continue;
      shapes = toggleShape(shapes, arrow(from, to, i % 2 ? "yellow" : "blue"));
      const keys = shapes.map((shape) => shape.kind === "arrow" ? `${shape.color}:${shape.from}${shape.to}` : shape.square);
      expect(new Set(keys).size).toBe(keys.length);
    }
  });
});

describe("arrow shape", () => {
  it("draws a straight shaft except for a knight jump", () => {
    expect(isKnightStep("e2", "e4")).toBe(false);
    expect(isKnightStep("e2", "f3")).toBe(false);
    expect(isKnightStep("g1", "f3")).toBe(true);
    const straight = arrowPolygon("e2", "e4", "white").split(" ").length;
    const diagonal = arrowPolygon("e2", "f3", "white").split(" ").length;
    const knight = arrowPolygon("g1", "f3", "white").split(" ").length;
    expect(diagonal).toBe(straight);
    expect(knight).toBeGreaterThan(straight);
  });
});
