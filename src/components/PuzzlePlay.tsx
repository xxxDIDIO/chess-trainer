import { useEffect, useRef, useState } from "react";
import { Chess } from "chess.js";
import type { Puzzle } from "../types";
import { playUci, solverColor, uciOf } from "../lib/notation";
import { THEME_LABELS } from "../lib/puzzles";
import { whyBest } from "../lib/explain";
import { ExplainCard } from "./ExplainCard";
import { freshSession, rightMove, showSolution, wrongMove, type PuzzleSession } from "../lib/puzzleflow";
import { Board } from "./Board";
import { playSound } from "../lib/sounds";
import type { ReactNode } from "react";

type Outcome = "solved" | "failed" | "revealed";

type Props = {
  puzzle: Puzzle;
  strict?: boolean;
  side?: ReactNode;
  onAttempt: (correct: boolean) => void;
  onFinished: (outcome: Outcome) => void;
  onNext?: () => void;
};

export function PuzzlePlay({ puzzle, strict = false, side, onAttempt, onFinished, onNext }: Props) {
  const chessRef = useRef(new Chess(puzzle.fen));
  const [fen, setFen] = useState(puzzle.fen);
  const [ply, setPly] = useState(0);
  const [phase, setPhase] = useState<"opp" | "user" | "solved" | "revealed" | "failed">("opp");
  const [message, setMessage] = useState("Смотри ход соперника");
  const [hintLevel, setHintLevel] = useState(0);
  const [lastMove, setLastMove] = useState<[string, string] | null>(null);
  const [tone, setTone] = useState<"" | "good" | "bad">("");
  const session = useRef<PuzzleSession>(freshSession());
  const finished = useRef(false);
  const timer = useRef<number | null>(null);
  const onAttemptRef = useRef(onAttempt);
  const onFinishedRef = useRef(onFinished);
  onAttemptRef.current = onAttempt;
  onFinishedRef.current = onFinished;

  function clearTimer() {
    if (timer.current != null) window.clearTimeout(timer.current);
    timer.current = null;
  }

  useEffect(() => {
    chessRef.current = new Chess(puzzle.fen);
    setFen(puzzle.fen);
    setPly(0);
    const userFirst = Boolean(puzzle.userFirst);
    setPhase(userFirst ? "user" : "opp");
    setMessage(userFirst ? "Найди лучший ход" : "Смотри ход соперника");
    setHintLevel(0);
    setLastMove(null);
    setTone("");
    session.current = freshSession();
    finished.current = false;
    if (userFirst) return;
    const id = window.setTimeout(() => playEngineMove(0), 420);
    return () => window.clearTimeout(id);
    // playEngineMove is recreated each puzzle via the key on this component
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puzzle.id]);

  useEffect(() => () => clearTimer(), []);

  function finish(outcome: Outcome) {
    if (finished.current) return;
    finished.current = true;
    onFinishedRef.current(outcome);
  }

  function markSolved() {
    const result = rightMove(session.current, true);
    session.current = result.session;
    if (result.countSuccess) onAttemptRef.current(true);
    setPhase("solved");
    setMessage("Верно");
    setTone("good");
    playSound("correct");
    finish("solved");
  }

  function playEngineMove(index: number) {
    const uci = puzzle.moves[index];
    if (!uci) {
      markSolved();
      return;
    }
    playUci(chessRef.current, uci);
    setFen(chessRef.current.fen());
    setLastMove([uci.slice(0, 2), uci.slice(2, 4)]);
    const next = index + 1;
    setPly(next);
    if (next >= puzzle.moves.length) {
      markSolved();
      return;
    }
    setPhase("user");
    setMessage("Твой ход");
    setTone("");
  }

  function onMove(from: string, to: string, promotion?: string): boolean {
    if (phase !== "user") return false;
    const expected = puzzle.moves[ply];
    const uci = uciOf(from, to, promotion);
    const copy = new Chess(chessRef.current.fen());
    try {
      copy.move({ from, to, promotion });
    } catch {
      return false;
    }
    if (uci !== expected) {
      setTone("bad");
      playSound("wrong");
      setMessage("Неверно");
      const result = wrongMove(session.current);
      session.current = result.session;
      if (result.countFail) onAttemptRef.current(false);
      if (strict) {
        setPhase("failed");
        finish("failed");
      }
      return false;
    }
    playUci(chessRef.current, uci);
    setFen(chessRef.current.fen());
    setLastMove([from, to]);
    setHintLevel(0);
    const next = ply + 1;
    setPly(next);
    if (next >= puzzle.moves.length) {
      markSolved();
      return true;
    }
    setPhase("opp");
    setMessage("Ход соперника");
    setTone("good");
    clearTimer();
    timer.current = window.setTimeout(() => playEngineMove(next), 380);
    return true;
  }

  function reveal() {
    if (phase === "solved" || phase === "revealed" || finished.current) return;
    session.current = showSolution(session.current);
    setPhase("revealed");
    finish("revealed");
    const rest = puzzle.moves.slice(ply);
    let delay = 0;
    rest.forEach((uci, offset) => {
      delay += 360;
      window.setTimeout(() => {
        playUci(chessRef.current, uci);
        setFen(chessRef.current.fen());
        setLastMove([uci.slice(0, 2), uci.slice(2, 4)]);
        setPly(ply + offset + 1);
      }, delay);
    });
    setMessage("Показано решение — в зачёт не идёт");
  }

  const expected = phase === "user" ? puzzle.moves[ply] : null;
  const hint = expected && hintLevel > 0
    ? { from: expected.slice(0, 2), to: hintLevel >= 2 ? expected.slice(2, 4) : undefined }
    : null;

  useEffect(() => {
    setHintLevel(0);
  }, [ply]);
  const themeLine = puzzle.themes
    .filter((theme) => !(theme === "mate" && puzzle.themes.some((item) => item.startsWith("mateIn"))))
    .map((theme) => THEME_LABELS[theme])
    .filter(Boolean)
    .slice(0, 3)
    .join(" · ");

  return (
    <main className="board-layout" data-puzzle-id={puzzle.id} data-fen={fen}>
      <div className="board-stage">
        <Board
          fen={fen}
          orientation={solverColor(puzzle.fen)}
          interactive={phase === "user"}
          lastMove={lastMove}
          lastTone={tone === "bad" ? "bad" : "good"}
          hint={hint}
          onMove={onMove}
        />
        {hint && (
          <span className="sr">
            {hint.to ? `Подсказка: с ${hint.from} на ${hint.to}` : `Подсказка: ходи фигурой с ${hint.from}`}
          </span>
        )}
      </div>
      <aside className="board-side">
        <p className={`status ${tone === "good" ? "ok" : ""} ${tone === "bad" || phase === "failed" ? "bad" : ""}`} role="status">
          {message}
        </p>
        {side}
        <div className="play-actions">
          {!strict && phase === "user" && (
            <button type="button" className="btn secondary" onClick={() => setHintLevel((level) => Math.min(2, level + 1))}>
              {hintLevel === 0 ? "Подсказка" : hintLevel === 1 ? "Показать ход" : "Ход показан"}
            </button>
          )}
          {!strict && phase !== "solved" && phase !== "revealed" && (
            <button type="button" className="btn ghost" onClick={reveal}>
              Показать решение
            </button>
          )}
          {!strict && (phase === "solved" || phase === "revealed") && onNext && (
            <button type="button" className="btn" onClick={onNext}>
              Далее
            </button>
          )}
        </div>
        {phase === "solved" && <ExplainCard kind="idea" title="Почему этот ход" text={whyBest(puzzle.themes)} />}
        <p className="meta-line">
          Задача {puzzle.rating}
          {themeLine ? ` · ${themeLine}` : ""}
        </p>
      </aside>
    </main>
  );
}
