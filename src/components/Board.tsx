import { useEffect, useRef, useState } from "react";
import { Chessground } from "chessground";
import type { Api } from "chessground/api";
import type { Color, Key } from "chessground/types";
import { Chess } from "chess.js";
import "chessground/assets/chessground.base.css";
import { needsPromotion } from "../lib/notation";
import { playSound, soundPrefs } from "../lib/sounds";
import { useApp } from "../state";
import { pieceSrc, pieceVars } from "../lib/pieces";
import {
  DRAW_COLORS,
  arrowPolygon,
  colorFromModifiers,
  squareAt,
  squareCenter,
  toggleShape,
  type DrawColor,
  type DrawShape,
} from "../lib/draw";

type Props = {
  fen: string;
  orientation?: "white" | "black";
  interactive?: boolean;
  lastMove?: [string, string] | null;
  lastTone?: "good" | "bad";
  hint?: { from: string; to?: string } | null;
  arrows?: { from: string; to: string; color?: string }[];
  onMove?: (from: string, to: string, promotion?: string) => boolean;
  premove?: boolean;
};

const PROMO = [
  { id: "q", letter: "Q", name: "ферзь" },
  { id: "r", letter: "R", name: "ладья" },
  { id: "b", letter: "B", name: "слон" },
  { id: "n", letter: "N", name: "конь" },
] as const;

export function Board({
  fen,
  orientation = "white",
  interactive = true,
  lastMove,
  lastTone = "good",
  hint,
  arrows = [],
  onMove,
  premove = false,
}: Props) {
  const { state } = useApp();
  const host = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const api = useRef<Api | null>(null);
  const fenRef = useRef(fen);
  const onMoveRef = useRef(onMove);
  const interactiveRef = useRef(interactive);
  fenRef.current = fen;
  onMoveRef.current = onMove;
  interactiveRef.current = interactive;
  const [pending, setPending] = useState<{ from: string; to: string } | null>(null);
  const previousFen = useRef(fen);
  soundPrefs.enabled = state.settings.sound;
  soundPrefs.volume = state.settings.volume;
  const [shapes, setShapes] = useState<DrawShape[]>([]);
  const shapesRef = useRef<DrawShape[]>([]);
  const drawRef = useRef<{ from: string; color: DrawColor; to: string; x: number; y: number } | null>(null);
  shapesRef.current = shapes;
  const [, setGhost] = useState(0);

  useEffect(() => {
    if (!host.current) return;
    const ground = Chessground(host.current, {
      coordinates: true,
      coordinatesOnSquares: false,
      ranksPosition: "left",
      drawable: { enabled: false },
    } as never);
    api.current = ground;
    return () => ground.destroy();
  }, []);

  useEffect(() => {
    const ground = api.current;
    if (!ground) return;
    const chess = new Chess(fen);
    const turn: Color = chess.turn() === "w" ? "white" : "black";
    const dests = new Map<Key, Key[]>();
    if (interactive && !pending) {
      for (const move of chess.moves({ verbose: true })) {
        const from = move.from as Key;
        const list = dests.get(from) ?? [];
        if (!list.includes(move.to as Key)) list.push(move.to as Key);
        dests.set(from, list);
      }
    }
    const autoShapes = arrows.map((arrow) => ({ orig: arrow.from as Key, dest: arrow.to as Key, brush: "green" }));
    ground.set({
      fen,
      orientation,
      turnColor: turn,
      lastMove: lastMove ? (lastMove as Key[]) : undefined,
      check: chess.isCheck() ? turn : undefined,
      coordinates: true,
      coordinatesOnSquares: false,
      viewOnly: !interactive,
      animation: { enabled: !window.matchMedia("(prefers-reduced-motion: reduce)").matches, duration: 180 },
      movable: {
        free: false,
        color: interactive && !pending ? turn : undefined,
        dests,
        showDests: true,
        events: {
          after: (orig, dest) => {
            if (!interactiveRef.current || !onMoveRef.current) return;
            if (needsPromotion(fenRef.current, orig, dest)) {
              setPending({ from: orig, to: dest });
              return;
            }
            const ok = onMoveRef.current(orig, dest);
            if (!ok) {
              ground.set({ fen: fenRef.current });
              playSound("illegal");
            }
          },
        },
      },
      premovable: { enabled: premove && interactive },
      highlight: { lastMove: true, check: true },
      drawable: { enabled: false, visible: true, autoShapes },
      disableContextMenu: true,
    });
  }, [fen, orientation, interactive, lastMove, arrows, pending, premove]);

  useEffect(() => {
    const root = frame.current;
    if (!root) return;
    const board = () => root.querySelector("cg-board") as HTMLElement | null;

    const onContext = (event: Event) => {
      event.preventDefault();
    };

    const onDown = (event: MouseEvent) => {
      if (event.button === 0) {
        drawRef.current = null;
        shapesRef.current = [];
        setShapes([]);
        setGhost((n) => n + 1);
        return;
      }
      if (event.button !== 2) return;
      event.preventDefault();
      event.stopPropagation();
      const el = board();
      if (!el) return;
      const square = squareAt(event.clientX, event.clientY, el.getBoundingClientRect(), orientation);
      if (!square) return;
      drawRef.current = { from: square, to: square, color: colorFromModifiers(event), x: event.clientX, y: event.clientY };
      setGhost((n) => n + 1);
    };

    const onMove = (event: MouseEvent) => {
      const current = drawRef.current;
      if (!current) return;
      const el = board();
      if (!el) return;
      const square = squareAt(event.clientX, event.clientY, el.getBoundingClientRect(), orientation);
      if (square && square !== current.to) {
        current.to = square;
        setGhost((n) => n + 1);
      }
    };

    const onUp = () => {
      const current = drawRef.current;
      if (!current) return;
      drawRef.current = null;
      const tap = current.to === current.from;
      const next = toggleShape(
        shapesRef.current,
        tap
          ? { kind: "highlight", square: current.from, color: current.color }
          : { kind: "arrow", from: current.from, to: current.to, color: current.color },
      );
      shapesRef.current = next;
      setShapes(next);
      setGhost((n) => n + 1);
    };

    root.addEventListener("contextmenu", onContext);
    root.addEventListener("mousedown", onDown, true);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      root.removeEventListener("contextmenu", onContext);
      root.removeEventListener("mousedown", onDown, true);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [orientation]);

  useEffect(() => {
    const before = previousFen.current;
    previousFen.current = fen;
    if (before === fen) return;
    const chess = new Chess(before);
    const move = chess.moves({ verbose: true }).find((item) => {
      const next = new Chess(before);
      next.move(item);
      return next.fen() === fen;
    });
    if (!move) return;
    if (move.promotion) playSound("promote");
    else if (new Chess(fen).isCheck()) playSound(new Chess(fen).isCheckmate() ? "end" : "check");
    else if (move.captured) playSound("capture");
    else playSound("move");
  }, [fen]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") cancelPromo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fen]);

  function cancelPromo() {
    setPending(null);
    api.current?.set({ fen: fenRef.current });
  }

  function choosePromo(piece: string) {
    if (!pending || !onMoveRef.current) return;
    const ok = onMoveRef.current(pending.from, pending.to, piece);
    setPending(null);
    if (!ok) {
      api.current?.set({ fen: fenRef.current });
      playSound("illegal");
    }
  }

  const preview = drawRef.current;
  const promoColor = pending ? (new Chess(fen).turn() === "w" ? "w" : "b") : "w";
  const growDown = pending ? (promoColor === "w") === (orientation === "white") : true;

  return (
    <div
      ref={frame}
      className={`cg-frame ${lastTone === "bad" ? "cg-bad" : ""}`}
      data-board={state.settings.boardTheme}
      data-pieces={state.settings.pieceSet}
      style={pieceVars(state.settings.pieceSet)}
    >
      <div ref={host} className="cg-host" />
      <svg className="draw-layer" viewBox="0 0 8 8" aria-hidden="true">
        {hint && <HintMark from={hint.from} to={hint.to} orientation={orientation} />}
        {arrows.map((arrow) => (
          <polygon
            key={`prop-${arrow.from}-${arrow.to}`}
            points={arrowPolygon(arrow.from, arrow.to, orientation)}
            fill="rgba(21, 101, 192, 0.9)"
            stroke="none"
          />
        ))}
        {shapes.map((shape) =>
          shape.kind === "highlight" ? (
            <rect
              key={`h-${shape.color}-${shape.square}`}
              x={squareCenter(shape.square, orientation).x - 0.5}
              y={squareCenter(shape.square, orientation).y - 0.5}
              width="1"
              height="1"
              fill={DRAW_COLORS[shape.color]}
              opacity="0.55"
            />
          ) : (
            <polygon
              key={`a-${shape.color}-${shape.from}-${shape.to}`}
              points={arrowPolygon(shape.from, shape.to, orientation)}
              fill={DRAW_COLORS[shape.color]}
              stroke="none"
            />
          ),
        )}
        {preview && preview.to !== preview.from && (
          <polygon
            key="live-preview"
            points={arrowPolygon(preview.from, preview.to, orientation)}
            fill={DRAW_COLORS[preview.color]}
            stroke="none"
          />
        )}
      </svg>
      {pending && (
        <>
          <button type="button" className="promo-backdrop" aria-label="Отменить превращение" onClick={cancelPromo} />
          {PROMO.map((piece, index) => {
            const rank = growDown ? Number(pending.to[1]) - index : Number(pending.to[1]) + index;
            const square = `${pending.to[0]}${rank}`;
            const pos = squareCenter(square, orientation);
            return (
              <button
                key={piece.id}
                type="button"
                className={`promo-piece ${promoColor === "w" ? "for-white" : "for-black"}`}
                style={{ left: `${((pos.x - 0.5) / 8) * 100}%`, top: `${((pos.y - 0.5) / 8) * 100}%` }}
                aria-label={piece.name}
                onClick={() => choosePromo(piece.id)}
              >
                <img src={pieceSrc(state.settings.pieceSet, `${promoColor}${piece.letter}`)} alt="" />
              </button>
            );
          })}
          <button
            type="button"
            className="promo-piece promo-cancel"
            style={cancelStyle(pending.to, growDown, orientation)}
            aria-label="Отмена"
            onClick={cancelPromo}
          >
            ×
          </button>
        </>
      )}
    </div>
  );
}

function HintMark({ from, to, orientation }: { from: string; to?: string; orientation: "white" | "black" }) {
  const center = squareCenter(from, orientation);
  return (
    <g className="hint-mark">
      <rect
        x={center.x - 0.46}
        y={center.y - 0.46}
        width="0.92"
        height="0.92"
        rx="0.14"
        fill="rgba(21, 101, 192, 0.5)"
        stroke="#ffffff"
        strokeWidth="0.07"
      />
      <rect
        x={center.x - 0.46}
        y={center.y - 0.46}
        width="0.92"
        height="0.92"
        rx="0.14"
        fill="none"
        stroke="#0d47a1"
        strokeWidth="0.045"
      />
      {to && (
        <>
          <rect
            x={squareCenter(to, orientation).x - 0.42}
            y={squareCenter(to, orientation).y - 0.42}
            width="0.84"
            height="0.84"
            rx="0.18"
            fill="rgba(21, 101, 192, 0.28)"
            stroke="#0d47a1"
            strokeWidth="0.05"
          />
          <polygon points={arrowPolygon(from, to, orientation)} fill="rgba(21, 101, 192, 0.9)" stroke="none" />
        </>
      )}
    </g>
  );
}

function cancelStyle(to: string, growDown: boolean, orientation: "white" | "black"): { left: string; top: string } {
  const rank = growDown ? Number(to[1]) - 4 : Number(to[1]) + 4;
  const pos = squareCenter(`${to[0]}${rank}`, orientation);
  return { left: `${((pos.x - 0.5) / 8) * 100}%`, top: `${((pos.y - 0.5) / 8) * 100}%` };
}
