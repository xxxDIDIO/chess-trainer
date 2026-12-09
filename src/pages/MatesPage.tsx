import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Chess } from "chess.js";
import { useApp } from "../state";
import { noteMate } from "../lib/actions";
import { classifyMatePosition, fensFor, MATE_PRESETS, type MateKind, type MateOutcome } from "../lib/mates";
import { playUci } from "../lib/notation";
import { getEngine, resetEngine } from "../lib/engine";
import { Board } from "../components/Board";
import { toast } from "../toast";

type Preset = "random" | "mate" | "trap";

export function MatesPage() {
  const { state, today, update } = useApp();
  const [params] = useSearchParams();
  const [kind, setKind] = useState<MateKind>(params.get("kind") === "rook" ? "rook" : "queen");
  const [fen, setFen] = useState<string | null>(null);
  const [moves, setMoves] = useState(0);
  const [thinking, setThinking] = useState(false);
  const [message, setMessage] = useState("Выбери позицию. Ты играешь сильной стороной, движок — одиноким королём.");
  const [tone, setTone] = useState<"" | "good" | "bad">("");
  const [over, setOver] = useState(false);
  const [engineState, setEngineState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const chessRef = useRef(new Chess());
  const token = useRef(0);
  const used = useRef<Set<string>>(new Set());
  const booted = useRef(false);

  useEffect(() => {
    const preset = params.get("preset");
    const initial = params.get("kind") === "rook" ? "rook" : "queen";
    if (preset === "trap" || preset === "mate") start(initial, preset);
    // deep link only on open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function ensureEngine() {
    setEngineState((value) => (value === "ready" ? value : "loading"));
    try {
      await getEngine();
      setEngineState("ready");
      return true;
    } catch {
      setEngineState("error");
      return false;
    }
  }

  function start(nextKind: MateKind, preset: Preset) {
    token.current += 1;
    setKind(nextKind);
    const pool = fensFor(nextKind);
    let fenNext = preset === "mate" ? MATE_PRESETS[nextKind].mate : preset === "trap" ? MATE_PRESETS[nextKind].trap : "";
    if (preset === "random") {
      const fresh = pool.filter((item) => !used.current.has(item));
      const source = fresh.length > 0 ? fresh : pool;
      fenNext = source[Math.floor(Math.random() * source.length)];
      if (fresh.length === 0) used.current.clear();
      used.current.add(fenNext);
    }
    chessRef.current = new Chess(fenNext);
    setFen(fenNext);
    setMoves(0);
    setOver(false);
    setThinking(false);
    setTone("");
    setMessage(preset === "trap" ? "Здесь есть и мат, и пат. Проверь, останется ли у короля клетка." : "Твой ход. Не отдавай фигуру и не ставь пат.");
    if (!booted.current) {
      booted.current = true;
      void ensureEngine();
    }
  }

  function settle(outcome: MateOutcome, plyCount: number) {
    setOver(true);
    setThinking(false);
    if (outcome === "mate") {
      setTone("good");
      setMessage(`Мат за ${plyCount} ${plyCount === 1 ? "ход" : plyCount < 5 ? "хода" : "ходов"}.`);
      update((app) => noteMate(app, today, kind, "mate"));
      toast("Мат засчитан");
      return;
    }
    if (outcome === "stalemate") {
      setTone("bad");
      setMessage("Пат. Король не под шахом, но ходить ему некуда. В зачёт не идёт.");
      update((app) => noteMate(app, today, kind, "stalemate"));
      return;
    }
    if (outcome === "lost") {
      setTone("bad");
      setMessage(kind === "queen" ? "Ферзь потерян." : "Ладья потеряна.");
      update((app) => noteMate(app, today, kind, "lost"));
      return;
    }
    if (outcome === "draw") {
      setTone("bad");
      setMessage("Ничья по правилам. Мат нужно ставить быстрее.");
      update((app) => noteMate(app, today, kind, "draw"));
    }
  }

  function onMove(from: string, to: string, promotion?: string) {
    if (!fen || over || thinking) return false;
    const chess = chessRef.current;
    try {
      chess.move({ from, to, promotion });
    } catch {
      return false;
    }
    const plyCount = moves + 1;
    setMoves(plyCount);
    setFen(chess.fen());
    const outcome = classifyMatePosition(chess, kind);
    if (outcome !== "play") {
      settle(outcome, plyCount);
      return true;
    }
    const mark = token.current;
    setThinking(true);
    setMessage("Соперник думает…");
    void (async () => {
      const ready = await ensureEngine();
      if (!ready || mark !== token.current) return;
      try {
        const engine = await getEngine();
        const result = await engine.search(chess.fen(), { movetime: 320 });
        if (mark !== token.current) return;
        if (result.bestmove && result.bestmove !== "(none)") playUci(chess, result.bestmove);
        setFen(chess.fen());
        const after = classifyMatePosition(chess, kind);
        if (after !== "play") settle(after, plyCount);
        else {
          setThinking(false);
          setMessage("Твой ход");
        }
      } catch {
        if (mark === token.current) {
          setThinking(false);
          setEngineState("error");
          setMessage("Движок остановился. Нажми «Повторить».");
        }
      }
    })();
    return true;
  }

  const day = state.days[today];
  const queen = day?.mateQueen ?? 0;
  const rook = day?.mateRook ?? 0;

  return (
    <main className="board-layout">
      <div className="board-stage" data-fen={fen ?? ""}>
        {fen && <Board fen={fen} orientation="white" interactive={!thinking && !over} premove={state.settings.premove} onMove={onMove} />}
      </div>
      <aside className="board-side">
      <h1>Маты</h1>
      <p className="quiet">Ферзь {queen} из {state.settings.targets.mateQueen} · ладья {rook} из {state.settings.targets.mateRook}. Пат не считается.</p>
      <div className="segmented">
        <button type="button" className={kind === "queen" ? "active" : ""} onClick={() => setKind("queen")}>Ферзь</button>
        <button type="button" className={kind === "rook" ? "active" : ""} onClick={() => setKind("rook")}>Ладья</button>
      </div>
      <div className="action-row">
        <button type="button" className="btn" onClick={() => start(kind, "random")}>Случайная</button>
        <button type="button" className="btn secondary" onClick={() => start(kind, "mate")}>Мат в 1</button>
        <button type="button" className="btn secondary" onClick={() => start(kind, "trap")}>Ловушка на пат</button>
      </div>
      <p className={`status ${tone === "good" ? "ok" : ""} ${tone === "bad" ? "bad" : ""}`} role="status">{message}</p>
      <div className="stat-row">
        <span>{fen ? `Твои ходы: ${moves}` : "Позиция не выбрана"}</span>
        <span>
          {over && "Партия закончена"}
          {!over && engineState === "loading" && "Загружаю Stockfish…"}
          {!over && engineState === "ready" && "Stockfish готов"}
          {!over && engineState === "error" && "Движок не запустился"}
          {!over && engineState === "idle" && "Движок включится с первой позиции"}
        </span>
      </div>
      {engineState === "error" && (
        <button
          type="button"
          className="btn secondary"
          onClick={() => {
            void resetEngine().then(() => ensureEngine());
          }}
        >
          Повторить движок
        </button>
      )}
      <p className="footnote">Движок Stockfish 19 lite защищает одинокого короля. Правый клик рисует стрелку.</p>
      </aside>
    </main>
  );
}
