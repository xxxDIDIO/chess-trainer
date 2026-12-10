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

const FILTER_KEY = "egor-chess-mate-filter";

function remembered(params: URLSearchParams): { kind: MateKind; preset: Preset } {
  let kind: MateKind = "queen";
  let preset: Preset = "random";
  try {
    const [savedKind, savedPreset] = (localStorage.getItem(FILTER_KEY) ?? "").split(":");
    if (savedKind === "rook") kind = "rook";
    if (savedPreset === "mate" || savedPreset === "trap") preset = savedPreset;
  } catch {
    /* storage can be blocked */
  }
  if (params.get("kind") === "rook") kind = "rook";
  const url = params.get("preset");
  if (url === "mate" || url === "trap" || url === "random") preset = url;
  return { kind, preset };
}

function chooseFen(kind: MateKind, preset: Preset, used: Set<string>): string {
  if (preset === "mate") return MATE_PRESETS[kind].mate;
  if (preset === "trap") return MATE_PRESETS[kind].trap;
  const pool = fensFor(kind);
  const fresh = pool.filter((item) => !used.has(item));
  const source = fresh.length > 0 ? fresh : pool;
  const fenNext = source[Math.floor(Math.random() * source.length)] ?? pool[0];
  if (fresh.length === 0) used.clear();
  used.add(fenNext);
  return fenNext;
}

function presetMessage(preset: Preset): string {
  return preset === "trap" ? "Здесь есть и мат, и пат. Проверь, останется ли у короля клетка." : "Твой ход. Не отдавай фигуру и не ставь пат.";
}

export function MatesPage() {
  const { state, today, update } = useApp();
  const [params] = useSearchParams();
  const boot = useRef(remembered(params));
  const used = useRef<Set<string>>(new Set());
  const opening = useRef(chooseFen(boot.current.kind, boot.current.preset, used.current));
  const [kind, setKind] = useState<MateKind>(boot.current.kind);
  const [preset, setPreset] = useState<Preset>(boot.current.preset);
  const [fen, setFen] = useState<string>(opening.current);
  const [moves, setMoves] = useState(0);
  const [thinking, setThinking] = useState(false);
  const [message, setMessage] = useState(presetMessage(boot.current.preset));
  const [tone, setTone] = useState<"" | "good" | "bad">("");
  const [over, setOver] = useState(false);
  const [engineState, setEngineState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const chessRef = useRef(new Chess(opening.current));
  const token = useRef(0);

  useEffect(() => {
    void ensureEngine();
    // load the engine once, the position is already on the board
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

  function start(nextKind: MateKind, nextPreset: Preset) {
    token.current += 1;
    setKind(nextKind);
    setPreset(nextPreset);
    try {
      localStorage.setItem(FILTER_KEY, `${nextKind}:${nextPreset}`);
    } catch {
      /* ignore */
    }
    const fenNext = chooseFen(nextKind, nextPreset, used.current);
    chessRef.current = new Chess(fenNext);
    setFen(fenNext);
    setMoves(0);
    setOver(false);
    setThinking(false);
    setTone("");
    setMessage(presetMessage(nextPreset));
    void ensureEngine();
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
        <button type="button" className={kind === "queen" ? "active" : ""} onClick={() => start("queen", preset)}>Ферзь</button>
        <button type="button" className={kind === "rook" ? "active" : ""} onClick={() => start("rook", preset)}>Ладья</button>
      </div>
      <div className="chips" role="group" aria-label="Позиция">
        <button type="button" className={preset === "random" ? "active" : ""} onClick={() => start(kind, "random")}>Случайная</button>
        <button type="button" className={preset === "mate" ? "active" : ""} onClick={() => start(kind, "mate")}>Мат в 1 ход</button>
        <button type="button" className={preset === "trap" ? "active" : ""} onClick={() => start(kind, "trap")}>Ловушка на пат</button>
      </div>
      <p className={`status ${tone === "good" ? "ok" : ""} ${tone === "bad" ? "bad" : ""}`} role="status">{message}</p>
      <div className="stat-row">
        <span>Твои ходы: {moves}</span>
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
