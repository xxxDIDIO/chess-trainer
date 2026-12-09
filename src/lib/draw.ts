export type DrawColor = "yellow" | "red" | "blue" | "green";

export type ArrowShape = { kind: "arrow"; from: string; to: string; color: DrawColor };
export type HighlightShape = { kind: "highlight"; square: string; color: DrawColor };
export type DrawShape = ArrowShape | HighlightShape;

export const DRAW_COLORS: Record<DrawColor, string> = {
  yellow: "rgba(255, 170, 0, 0.75)",
  red: "rgba(232, 58, 48, 0.75)",
  blue: "rgba(55, 140, 255, 0.75)",
  green: "rgba(46, 184, 92, 0.75)",
};

export function colorFromModifiers(mods: { shiftKey?: boolean; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean }): DrawColor {
  if (mods.shiftKey) return "red";
  if (mods.ctrlKey || mods.metaKey) return "blue";
  if (mods.altKey) return "green";
  return "yellow";
}

export function isKnightStep(from: string, to: string): boolean {
  const dx = Math.abs(from.charCodeAt(0) - to.charCodeAt(0));
  const dy = Math.abs(Number(from[1]) - Number(to[1]));
  return (dx === 1 && dy === 2) || (dx === 2 && dy === 1);
}

export function toggleShape(shapes: DrawShape[], next: DrawShape): DrawShape[] {
  const index = shapes.findIndex((shape) => sameShape(shape, next));
  if (index >= 0) return shapes.filter((_, i) => i !== index);
  return [...shapes, next];
}

function sameShape(a: DrawShape, b: DrawShape): boolean {
  if (a.kind !== b.kind || a.color !== b.color) return false;
  if (a.kind === "highlight" && b.kind === "highlight") return a.square === b.square;
  if (a.kind === "arrow" && b.kind === "arrow") return a.from === b.from && a.to === b.to;
  return false;
}

export type Point = { x: number; y: number };

export function squareCenter(square: string, orientation: "white" | "black"): Point {
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]) - 1;
  const x = (orientation === "white" ? file : 7 - file) + 0.5;
  const y = (orientation === "white" ? 7 - rank : rank) + 0.5;
  return { x, y };
}

export function squareAt(clientX: number, clientY: number, rect: DOMRect, orientation: "white" | "black"): string | null {
  const x = (clientX - rect.left) / rect.width;
  const y = (clientY - rect.top) / rect.height;
  if (x < 0 || y < 0 || x >= 1 || y >= 1) return null;
  const file = Math.min(7, Math.floor(x * 8));
  const rankFromTop = Math.min(7, Math.floor(y * 8));
  const f = orientation === "white" ? file : 7 - file;
  const r = orientation === "white" ? 7 - rankFromTop : rankFromTop;
  return `${"abcdefgh"[f]}${r + 1}`;
}

const SHAFT = 0.2;
const HEAD_W = 0.45;
const HEAD_L = 0.42;
const TIP_INSET = 0.08;

function add(a: Point, b: Point): Point {
  return { x: a.x + b.x, y: a.y + b.y };
}

function scale(a: Point, k: number): Point {
  return { x: a.x * k, y: a.y * k };
}

function perp(d: Point): Point {
  return { x: -d.y, y: d.x };
}

/** How far a ray from a square's center can travel before it leaves the square. */
function reach(dir: Point): number {
  const ax = Math.abs(dir.x) < 1e-6 ? Infinity : 0.5 / Math.abs(dir.x);
  const ay = Math.abs(dir.y) < 1e-6 ? Infinity : 0.5 / Math.abs(dir.y);
  return Math.min(ax, ay);
}

function offsetPoint(prev: Point | null, curr: Point, next: Point | null, half: number): Point {
  if (!prev && next) return add(curr, scale(perp(unit(curr, next)), half));
  if (!next && prev) return add(curr, scale(perp(unit(prev, curr)), half));
  if (!prev || !next) return curr;
  const n1 = perp(unit(prev, curr));
  const n2 = perp(unit(curr, next));
  const mx = n1.x + n2.x;
  const my = n1.y + n2.y;
  const len = Math.hypot(mx, my);
  if (len < 1e-6) return add(curr, scale(n1, half));
  const m = { x: mx / len, y: my / len };
  const denom = m.x * n1.x + m.y * n1.y;
  const factor = Math.abs(denom) < 1e-4 ? half : half / denom;
  const limited = Math.abs(factor) > half * 2.2 ? half * Math.sign(factor || 1) : factor;
  return add(curr, scale(m, limited));
}

/** One filled outline: flat shaft, sharp knight corner, triangular head. No stroke. */
export function arrowPolygon(from: string, to: string, orientation: "white" | "black"): string {
  const start = squareCenter(from, orientation);
  const end = squareCenter(to, orientation);
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const knight = isKnightStep(from, to);
  const dir = knight
    ? Math.abs(dx) > Math.abs(dy)
      ? { x: Math.sign(dx) || 0, y: 0 }
      : { x: 0, y: Math.sign(dy) || 0 }
    : unit(start, end);
  const tip = add(end, scale(dir, reach(dir) - TIP_INSET));
  const neck = add(tip, scale(dir, -HEAD_L));
  const corner = knight
    ? Math.abs(dx) > Math.abs(dy)
      ? { x: end.x, y: start.y }
      : { x: start.x, y: end.y }
    : null;
  const spine = corner ? [start, corner, neck] : [start, neck];
  const half = SHAFT / 2;
  const left: Point[] = [];
  const right: Point[] = [];
  spine.forEach((point, index) => {
    const prev = spine[index - 1] ?? null;
    const next = spine[index + 1] ?? null;
    left.push(offsetPoint(prev, point, next, half));
    right.push(offsetPoint(prev, point, next, -half));
  });
  const side = perp(dir);
  const wing = HEAD_W / 2;
  const outline = [
    ...left,
    add(neck, scale(side, wing)),
    tip,
    add(neck, scale(side, -wing)),
    ...right.reverse(),
  ];
  return outline.map((point) => `${point.x},${point.y}`).join(" ");
}

function unit(a: Point, b: Point): Point {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  return { x: dx / len, y: dy / len };
}
