import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useApp } from "../state";
import { loadChessCom, playerSide, recallGame } from "../lib/chesscom";
import { noteReview } from "../lib/actions";
import { dateKeyFromUnix } from "../lib/dates";
import { formatEval, replayPgn, summarizeReview, type ReplayMove, type SearchInfo } from "../lib/analysis";
import { sanOfUci, sanToRu } from "../lib/notation";
import { getEngine, resetEngine } from "../lib/engine";
import { Board } from "../components/Board";
import { EvalBar } from "../components/EvalBar";
import type { ChessComGame } from "../types";
import { toast } from "../toast";

export function ReviewPage() {
  const { uuid = "" } = useParams();
  const { state, update } = useApp();
  const [game, setGame] = useState<ChessComGame | null>(() => recallGame(uuid));
  const [missing, setMissing] = useState(false);
  const [replay, setReplay] = useState<{ fens: string[]; moves: ReplayMove[] } | null>(null);
  const [evals, setEvals] = useState<(SearchInfo | null)[]>([]);
  const [progress, setProgress] = useState(0);
  const [ply, setPly] = useState(0);
  const [error, setError] = useState("");
  const [wide, setWide] = useState(() => window.matchMedia("(min-width: 960px)").matches);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 960px)");
    const onChange = () => setWide(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const known = recallGame(uuid);
    if (known) {
      setGame(known);
      setMissing(false);
      return;
    }
    let alive = true;
    loadChessCom(state.settings.username)
      .then((bundle) => {
        if (!alive) return;
        const found = bundle.games.find((item) => item.uuid === uuid) ?? null;
        setGame(found);
        setMissing(!found);
      })
      .catch(() => {
        if (alive) setMissing(true);
      });
    return () => {
      alive = false;
    };
  }, [uuid, state.settings.username]);

  useEffect(() => {
    if (!game) return;
    let cancel = false;
    setError("");
    setProgress(0);
    setPly(0);
    let parsed: { fens: string[]; moves: ReplayMove[] };
    try {
      parsed = replayPgn(game.pgn);
    } catch {
      setError("Не удалось прочитать партию.");
      return;
    }
    setReplay(parsed);
    const results: (SearchInfo | null)[] = Array(parsed.fens.length).fill(null);
    setEvals(results.slice());
    void (async () => {
      try {
        const engine = await getEngine();
        if (cancel) return;
        let failures = 0;
        for (let index = 0; index < parsed.fens.length; index += 1) {
          if (cancel) return;
          try {
            results[index] = await engine.search(parsed.fens[index], { movetime: 140 });
            failures = 0;
          } catch {
            results[index] = null;
            failures += 1;
            if (failures >= 3) throw new Error("engine");
          }
          if (cancel) return;
          setEvals(results.slice());
          setProgress(index + 1);
        }
      } catch {
        if (!cancel) setError("Разбор остановился. Можно отметить его вручную или запустить ещё раз.");
      }
    })();
    return () => {
      cancel = true;
    };
  }, [game]);

  const side = game ? playerSide(game, state.settings.username) ?? "w" : "w";
  const summary = useMemo(() => (replay ? summarizeReview(replay.moves, evals, side) : null), [replay, evals, side]);
  const info = evals[ply] ?? null;
  const played = replay && ply > 0 ? replay.moves[ply - 1] : null;
  const missed = replay && ply > 0 ? evals[ply - 1] : null;
  const bestSan = missed && replay ? sanOfUci(replay.fens[ply - 1], missed.bestmove) : null;
  const mark = played && summary ? summary.marks[ply - 1] : null;
  const finished = replay != null && progress >= replay.fens.length && replay.fens.length > 0;

  useEffect(() => {
    if (!finished || !game) return;
    update((current) => noteReview(current, dateKeyFromUnix(game.end_time), game.url));
  }, [finished, game, update]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (event.key === "ArrowLeft") setPly((value) => Math.max(0, value - 1));
      if (event.key === "ArrowRight" && replay) setPly((value) => Math.min(replay.moves.length, value + 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [replay]);

  if (missing) {
    return (
      <main className="page">
        <p className="banner bad">Партия не найдена.</p>
        <Link to="/games">К списку</Link>
      </main>
    );
  }
  if (!game || !replay) {
    return (
      <main className="page">
        <p className="banner">{error || "Открываю партию…"}</p>
      </main>
    );
  }

  const arrow = info && info.bestmove && info.bestmove !== "(none)"
    ? [{ from: info.bestmove.slice(0, 2), to: info.bestmove.slice(2, 4) }]
    : [];
  const chessComAcc = side === "w" ? game.accuracies?.white : game.accuracies?.black;

  function jumpToBlunder() {
    if (!summary) return;
    const index = summary.marks.findIndex((item, moveIndex) => moveIndex >= ply && (item === "blunder" || item === "mistake"));
    if (index >= 0) setPly(index + 1);
  }

  return (
    <main className="page wide">
      <header className="page-head">
        <p className="eyebrow"><Link to="/games">Партии</Link></p>
        <h1>{game.white.username} — {game.black.username}</h1>
        <p>Ты играл {side === "w" ? "белыми" : "чёрными"}. Оценка — короткий поиск Stockfish, это не разбор chess.com.</p>
      </header>
      <div className="review-grid">
        <EvalBar cp={info?.cp ?? null} mate={info?.mate ?? null} vertical={wide} />
        <div className={`board-frame ${mark === "blunder" || mark === "mistake" ? "bad" : ""}`}>
          <Board
            fen={replay.fens[ply]}
            orientation={side === "w" ? "white" : "black"}
            interactive={false}
            lastMove={played ? [played.from, played.to] : null}
            lastTone={mark === "blunder" || mark === "mistake" ? "bad" : "good"}
            arrows={arrow}
          />
        </div>
        <section className="panel review-side">
          <div className="stat-row">
            <span>Точность {summary?.accuracy != null ? `${summary.accuracy}%` : "…"}</span>
            <span>Зевки {summary?.blunders ?? 0}</span>
            <span>Ошибки {summary?.mistakes ?? 0}</span>
          </div>
          {chessComAcc != null && <p className="quiet">chess.com указал {Math.round(chessComAcc)}%</p>}
          <p className="quiet">Разбор {progress} из {replay.fens.length}{info ? ` · сейчас ${formatEval(info.cp, info.mate)}` : ""}</p>
          {mark && bestSan && mark !== "best" && mark !== "good" && (
            <p className="banner">Лучше было {sanToRu(bestSan)}.</p>
          )}
          {error && <p className="banner bad">{error}</p>}
          <div className="action-row">
            <button type="button" className="btn secondary" onClick={() => setPly((value) => Math.max(0, value - 1))}>Назад</button>
            <button type="button" className="btn secondary" onClick={() => setPly((value) => Math.min(replay.moves.length, value + 1))}>Дальше</button>
            <button type="button" className="btn ghost" onClick={jumpToBlunder}>К ошибке</button>
          </div>
          <div className="move-list">
            {rows(replay.moves, summary?.marks ?? []).map((row) => (
              <div key={row.number} className="move-row">
                <span>{row.number}.</span>
                {row.white && (
                  <button type="button" className={ply === row.whiteIndex ? "current" : ""} onClick={() => setPly(row.whiteIndex)}>
                    {sanToRu(row.white.san)} <MarkGlyph mark={row.whiteMark} />
                  </button>
                )}
                {row.black && (
                  <button type="button" className={ply === row.blackIndex ? "current" : ""} onClick={() => setPly(row.blackIndex)}>
                    {sanToRu(row.black.san)} <MarkGlyph mark={row.blackMark} />
                  </button>
                )}
              </div>
            ))}
          </div>
          <button
            type="button"
            className="btn"
            onClick={() => {
              update((current) => noteReview(current, dateKeyFromUnix(game.end_time), game.url));
              toast("Разбор отмечен");
            }}
          >
            {finished ? "Разбор в плане" : "Отметить разбор"}
          </button>
          {error && (
            <button type="button" className="btn ghost" onClick={() => void resetEngine().then(() => setGame({ ...game }))}>
              Запустить разбор снова
            </button>
          )}
        </section>
      </div>
    </main>
  );
}

function MarkGlyph({ mark }: { mark: string | null }) {
  if (mark === "blunder") return <em className="mark bad">??</em>;
  if (mark === "mistake") return <em className="mark bad">?</em>;
  if (mark === "inaccuracy") return <em className="mark mid">?!</em>;
  return null;
}

function rows(moves: ReplayMove[], marks: (string | null)[]) {
  const out: {
    number: number;
    white?: ReplayMove;
    black?: ReplayMove;
    whiteIndex: number;
    blackIndex: number;
    whiteMark: string | null;
    blackMark: string | null;
  }[] = [];
  for (let index = 0; index < moves.length; index += 2) {
    out.push({
      number: out.length + 1,
      white: moves[index],
      black: moves[index + 1],
      whiteIndex: index + 1,
      blackIndex: index + 2,
      whiteMark: marks[index] ?? null,
      blackMark: marks[index + 1] ?? null,
    });
  }
  return out;
}
