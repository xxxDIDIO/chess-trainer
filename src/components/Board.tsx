import { useEffect, useMemo, useRef, useState } from "react";
import { Chessboard } from "react-chessboard";
import { Chess } from "chess.js";
import { needsPromotion } from "../lib/notation";

type Props = {
  fen: string;
  orientation?: "white" | "black";
  interactive?: boolean;
  lastMove?: [string, string] | null;
  lastTone?: "good" | "bad";
  hint?: [string, string] | null;
  arrows?: { from: string; to: string; color?: string }[];
  onMove?: (from: string, to: string, promotion?: string) => boolean;
};

const PROMOTIONS = [
  { id: "q", label: "Ф" },
  { id: "r", label: "Л" },
  { id: "b", label: "С" },
  { id: "n", label: "К" },
];

export function Board({
  fen,
  orientation = "white",
  interactive = true,
  lastMove,
  lastTone = "good",
  hint,
  arrows = [],
  onMove,
}: Props) {
  const [selected, setSelected] = useState<string | null>(null);
  const [pending, setPending] = useState<{ from: string; to: string } | null>(null);
  const dragged = useRef(false);
  const turn = fen.split(" ")[1] === "b" ? "black" : "white";

  useEffect(() => {
    setSelected(null);
    setPending(null);
  }, [fen]);

  const squareStyles = useMemo(() => {
    const styles: Record<string, React.CSSProperties> = {};
    const lastColor = lastTone === "bad" ? "rgba(176, 62, 48, 0.55)" : "rgba(214, 176, 84, 0.72)";
    if (lastMove) {
      styles[lastMove[0]] = { backgroundColor: lastColor };
      styles[lastMove[1]] = { backgroundColor: lastColor };
    }
    if (hint) styles[hint[0]] = { boxShadow: "inset 0 0 0 4px #1f7a4d" };
    if (selected) styles[selected] = { backgroundColor: "rgba(29, 67, 52, 0.45)" };
    return styles;
  }, [lastMove, lastTone, hint, selected]);

  function attempt(from: string, to: string, promotion?: string): boolean {
    if (!interactive || !onMove) return false;
    if (!promotion && needsPromotion(fen, from, to)) {
      setPending({ from, to });
      return false;
    }
    return onMove(from, to, promotion);
  }

  const options = useMemo(
    () => ({
      id: "training-board",
      position: fen,
      boardOrientation: orientation,
      allowDragging: interactive,
      allowDrawingArrows: false,
      animationDurationInMs: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 180,
      squareStyles,
      arrows: [
        ...(hint && hint[0] !== hint[1] ? [{ startSquare: hint[0], endSquare: hint[1], color: "rgba(31, 122, 77, 0.9)" }] : []),
        ...arrows.map((arrow) => ({
          startSquare: arrow.from,
          endSquare: arrow.to,
          color: arrow.color ?? "rgba(29, 67, 52, 0.85)",
        })),
      ],
      lightSquareStyle: { backgroundColor: "#f0d9b5" },
      darkSquareStyle: { backgroundColor: "#b58863" },
      lightSquareNotationStyle: { color: "#8a6a45" },
      darkSquareNotationStyle: { color: "#f6ecdc" },
      boardStyle: { width: "100%", height: "auto", borderRadius: 0 },
      canDragPiece: ({ piece }: { piece: { pieceType: string } }) => {
        if (!interactive) return false;
        return (piece.pieceType.startsWith("w") ? "white" : "black") === turn;
      },
      onPieceDrop: ({ sourceSquare, targetSquare }: { sourceSquare: string; targetSquare: string | null }) => {
        dragged.current = true;
        window.setTimeout(() => {
          dragged.current = false;
        }, 0);
        if (!targetSquare || sourceSquare === targetSquare) return false;
        setSelected(null);
        return attempt(sourceSquare, targetSquare);
      },
      onSquareClick: ({ square }: { square: string }) => {
        if (!interactive || dragged.current) return;
        const chess = new Chess(fen);
        const piece = chess.get(square as "a1");
        const pieceColor = piece ? (piece.color === "w" ? "white" : "black") : null;
        if (!selected) {
          if (pieceColor === turn) setSelected(square);
          return;
        }
        if (square === selected) {
          setSelected(null);
          return;
        }
        if (pieceColor === turn) {
          setSelected(square);
          return;
        }
        attempt(selected, square);
        setSelected(null);
      },
    }),
    // attempt closes over fen and selected; keeping it inside the memo is intentional
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fen, orientation, interactive, squareStyles, hint, arrows, selected, turn],
  );

  return (
    <div className="board-shell">
      <Chessboard options={options} />
      {pending && (
        <div className="promo" role="dialog" aria-label="Превращение пешки">
          <p>Во что превратить пешку?</p>
          <div className="promo-row">
            {PROMOTIONS.map((piece) => (
              <button
                key={piece.id}
                type="button"
                onClick={() => {
                  const move = pending;
                  setPending(null);
                  onMove?.(move.from, move.to, piece.id);
                }}
              >
                {piece.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
