export type DrawColor = "yellow" | "red" | "blue" | "green";

export type ArrowShape = { kind: "arrow"; from: string; to: string; color: DrawColor };
export type HighlightShape = { kind: "highlight"; square: string; color: DrawColor };
export type DrawShape = ArrowShape | HighlightShape;

export const DRAW_COLORS: Record<DrawColor, string> = {
  yellow: "rgba(255, 172, 28, 0.9)",
  red: "rgba(232, 58, 48, 0.9)",
  blue: "rgba(55, 140, 255, 0.9)",
  green: "rgba(46, 184, 92, 0.9)",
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

function shorten(from: Point, to: Point, amount: number): Point {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  return { x: to.x - (dx / len) * amount, y: to.y - (dy / len) * amount };
}

export function arrowPath(from: string, to: string, orientation: "white" | "black"): string {
  const start = squareCenter(from, orientation);
  const end = squareCenter(to, orientation);
  const head = 0.42;
  if (!isKnightStep(from, to)) {
    const tip = shorten(start, end, head);
    return `M ${start.x} ${start.y} L ${tip.x} ${tip.y}`;
  }
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const corner = Math.abs(dx) > Math.abs(dy) ? { x: end.x, y: start.y } : { x: start.x, y: end.y };
  const radius = 0.28;
  const into = unit(start, corner);
  const out = unit(corner, end);
  const before = { x: corner.x - into.x * radius, y: corner.y - into.y * radius };
  const after = { x: corner.x + out.x * radius, y: corner.y + out.y * radius };
  const tip = shorten(after, end, head);
  return `M ${start.x} ${start.y} L ${before.x} ${before.y} Q ${corner.x} ${corner.y} ${after.x} ${after.y} L ${tip.x} ${tip.y}`;
}

export function arrowHead(from: string, to: string, orientation: "white" | "black"): string {
  const start = squareCenter(from, orientation);
  const end = squareCenter(to, orientation);
  const longHorizontal = Math.abs(end.x - start.x) > Math.abs(end.y - start.y);
  const dir = isKnightStep(from, to)
    ? longHorizontal
      ? { x: 0, y: Math.sign(end.y - start.y) || 0 }
      : { x: Math.sign(end.x - start.x) || 0, y: 0 }
    : unit(start, end);
  const side = { x: -dir.y, y: dir.x };
  const base = shorten(start, end, 0.08);
  const wing = 0.22;
  const back = 0.34;
  const p1 = { x: base.x - dir.x * back + side.x * wing, y: base.y - dir.y * back + side.y * wing };
  const p2 = { x: base.x - dir.x * back - side.x * wing, y: base.y - dir.y * back - side.y * wing };
  return `${base.x},${base.y} ${p1.x},${p1.y} ${p2.x},${p2.y}`;
}

function unit(a: Point, b: Point): Point {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  return { x: dx / len, y: dy / len };
}
