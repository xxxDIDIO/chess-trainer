import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Chess } from "chess.js";
import { useApp } from "../state";
import { explorerError, fetchExplorer, openingRu, ratingChipLabel, EXPLORER_RATINGS, type ExplorerData } from "../lib/explorer";
import { LINES, PRESETS, fenAfter, lineMoves, type TrainedLine } from "../lib/openings";
import { noteLine, patchSettings } from "../lib/actions";
import { playUci, sanToRu, uciOf } from "../lib/notation";
import { Board } from "../components/Board";
import { toast } from "../toast";

export function OpeningsPage() {
  const { state, today, update } = useApp();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "lines" ? "lines" : "base";
  const [play, setPlay] = useState<string[]>(PRESETS[0].play);
  const [source, setSource] = useState<"masters" | "lichess">(state.settings.lichessToken ? "lichess" : "masters");
  const [flipped, setFlipped] = useState(false);
  const [data, setData] = useState<ExplorerData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const fen = useMemo(() => fenAfter(play), [play]);
  const ratings = state.settings.explorerRatings;

  useEffect(() => {
    if (source === "lichess" && !state.settings.lichessToken) {
      setData(null);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError("");
    fetchExplorer({
      source,
      play,
      ratings,
      token: state.settings.lichessToken,
      signal: controller.signal,
    })
      .then((next) => {
        setData(next);
        setLoading(false);
      })
      .catch((reason) => {
        if ((reason as { name?: string }).name === "AbortError") return;
        setError(explorerError(reason));
        setLoading(false);
      });
    return () => controller.abort();
  }, [source, play, ratings, state.settings.lichessToken]);

  function toggleRating(rating: number) {
    const has = ratings.includes(rating);
    const next = has ? ratings.filter((item) => item !== rating) : [...ratings, rating].sort((a, b) => a - b);
    if (next.length === 0) return;
    update((app) => patchSettings(app, { explorerRatings: next }));
  }

  function onBoardMove(from: string, to: string, promotion?: string) {
    const chess = new Chess(fen);
    try {
      chess.move({ from, to, promotion });
    } catch {
      return false;
    }
    setPlay((moves) => [...moves, uciOf(from, to, promotion)]);
    return true;
  }

  const total = data ? data.white + data.draws + data.black : 0;

  return (
    <main className="page">
      <header className="page-head">
        <h1>Дебюты</h1>
        <p>Смотри, чем люди отвечают, и прогони три короткие линии, которые входят в план.</p>
      </header>
      <div className="segmented">
        <button type="button" className={tab === "base" ? "active" : ""} onClick={() => setParams({ tab: "base" })}>База</button>
        <button type="button" className={tab === "lines" ? "active" : ""} onClick={() => setParams({ tab: "lines" })}>Линии</button>
      </div>
      {tab === "lines" ? (
        <LineList done={state.days[today]?.linesDone ?? []} onDone={(id) => {
          update((app) => noteLine(app, today, id));
          toast("Линия засчитана");
        }} />
      ) : (
        <>
          <div className="chips">
            {PRESETS.map((preset) => (
              <button key={preset.id} type="button" className={play.join() === preset.play.join() ? "active" : ""} onClick={() => setPlay(preset.play)}>
                {preset.title}
              </button>
            ))}
          </div>
          <div className="segmented slim">
            <button type="button" className={source === "lichess" ? "active" : ""} onClick={() => setSource("lichess")}>Игроки</button>
            <button type="button" className={source === "masters" ? "active" : ""} onClick={() => setSource("masters")}>Мастера</button>
          </div>
          {source === "lichess" && (
            <div className="chips">
              {EXPLORER_RATINGS.map((rating) => (
                <button key={rating} type="button" className={ratings.includes(rating) ? "active" : ""} onClick={() => toggleRating(rating)}>
                  {ratingChipLabel(rating)}
                </button>
              ))}
            </div>
          )}
          {source === "lichess" && !state.settings.lichessToken && (
            <p className="banner">
              База партий с фильтром по рейтингу с марта 2026 открывается только с личным токеном Lichess. Добавь его в настройках или смотри партии мастеров.
            </p>
          )}
          {source === "masters" && (
            <p className="quiet">Сейчас партии мастеров. Это не рейтинг новичков, зато база открыта без токена.</p>
          )}
          <div className="split">
            <div>
              <div className="board-frame">
                <Board fen={fen} orientation={flipped ? "black" : "white"} onMove={onBoardMove} />
              </div>
              <div className="action-row">
                <button type="button" className="btn secondary" onClick={() => setPlay((moves) => moves.slice(0, -1))} disabled={play.length === 0}>Назад</button>
                <button type="button" className="btn ghost" onClick={() => setPlay([])}>В начало</button>
                <button type="button" className="btn ghost" onClick={() => setFlipped((value) => !value)}>Перевернуть</button>
              </div>
            </div>
            <section className="panel">
              <h2>{openingRu(data?.opening?.name)}{data?.opening?.eco ? ` · ${data.opening.eco}` : ""}</h2>
              <p className="quiet">{loading ? "Считаю партии…" : total ? `${total.toLocaleString("ru-RU")} партий` : "Нет данных"}</p>
              {error && <p className="banner bad">{error}</p>}
              <ul className="moves">
                {data?.moves.slice(0, 10).map((move) => {
                  const sum = move.white + move.draws + move.black;
                  const whitePct = sum ? Math.round((move.white / sum) * 100) : 0;
                  return (
                    <li key={move.uci}>
                      <button type="button" onClick={() => setPlay((current) => [...current, move.uci])}>
                        <span className="move-name">{sanToRu(move.san)}</span>
                        <span className="move-pct">{whitePct}% белых</span>
                        <span className="stack" aria-hidden="true">
                          <i style={{ width: `${sum ? (move.white / sum) * 100 : 0}%` }} />
                          <i style={{ width: `${sum ? (move.draws / sum) * 100 : 0}%` }} />
                          <i style={{ width: `${sum ? (move.black / sum) * 100 : 0}%` }} />
                        </span>
                        <span className="quiet">{sum.toLocaleString("ru-RU")}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {data && data.moves.length === 0 && !loading && <p>В базе почти нет партий на этой позиции.</p>}
            </section>
          </div>
        </>
      )}
    </main>
  );
}

function LineList({ done, onDone }: { done: string[]; onDone: (id: string) => void }) {
  const [active, setActive] = useState<TrainedLine>(LINES[0]);
  return (
    <div className="split">
      <div className="line-picker">
        {LINES.map((line) => (
          <button key={line.id} type="button" className={active.id === line.id ? "line-card active" : "line-card"} onClick={() => setActive(line)}>
            <strong>{line.title}</strong>
            <span>{line.subtitle}</span>
            <em>{done.includes(line.id) ? "сегодня пройдена" : line.required ? "в плане" : "дополнительно"}</em>
          </button>
        ))}
      </div>
      <LineTrainer key={active.id} line={active} onDone={() => onDone(active.id)} />
    </div>
  );
}

function LineTrainer({ line, onDone }: { line: TrainedLine; onDone: () => void }) {
  const moves = useMemo(() => lineMoves(line), [line]);
  const chessRef = useRef(new Chess());
  const [index, setIndex] = useState(0);
  const [fen, setFen] = useState(() => new Chess().fen());
  const [message, setMessage] = useState(line.note);
  const [bad, setBad] = useState(false);
  const doneRef = useRef(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    const move = moves[index];
    if (!move) {
      setMessage("Линия выучена. Завтра она снова будет в плане.");
      if (!doneRef.current) {
        doneRef.current = true;
        onDoneRef.current();
      }
      return;
    }
    const userTurn = line.color === "white" ? move.color === "w" : move.color === "b";
    if (userTurn) {
      setMessage("Твой ход");
      return;
    }
    setMessage("Ход соперника");
    const timer = window.setTimeout(() => {
      playUci(chessRef.current, move.uci);
      setFen(chessRef.current.fen());
      setIndex((value) => value + 1);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [index, line.color, moves]);

  function onMove(from: string, to: string, promotion?: string) {
    const move = moves[index];
    if (!move) return false;
    const userTurn = line.color === "white" ? move.color === "w" : move.color === "b";
    if (!userTurn) return false;
    const uci = uciOf(from, to, promotion);
    if (uci !== move.uci) {
      setBad(true);
      setMessage(`В этой линии сейчас ${sanToRu(move.san)}`);
      window.setTimeout(() => setBad(false), 350);
      return false;
    }
    playUci(chessRef.current, uci);
    setFen(chessRef.current.fen());
    setIndex((value) => value + 1);
    return true;
  }

  const userMoves = moves.filter((move) => (line.color === "white" ? move.color === "w" : move.color === "b"));
  const doneUser = moves.slice(0, index).filter((move) => (line.color === "white" ? move.color === "w" : move.color === "b")).length;

  return (
    <section>
      <p className="quiet">{line.note}</p>
      <p className={`status ${index >= moves.length ? "ok" : ""} ${bad ? "bad" : ""}`} role="status">{message}</p>
      <div className={`board-frame ${bad ? "bad" : ""}`}>
        <Board fen={fen} orientation={line.color} interactive={index < moves.length} onMove={onMove} />
      </div>
      <div className="dots" aria-label="Прогресс линии">
        {userMoves.map((move, dot) => (
          <i key={move.uci + dot} className={dot < doneUser ? "on" : ""} />
        ))}
      </div>
      <button
        type="button"
        className="btn ghost"
        onClick={() => {
          chessRef.current = new Chess();
          doneRef.current = false;
          setFen(chessRef.current.fen());
          setIndex(0);
          setMessage(line.note);
        }}
      >
        Сначала
      </button>
    </section>
  );
}
