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
    <main className={tab === "lines" ? "board-layout lines-open" : "board-layout"}>
      <div className="board-stage">
        {tab === "lines" ? null : (
          <Board fen={fen} orientation={flipped ? "black" : "white"} premove={state.settings.premove} onMove={onBoardMove} />
        )}
      </div>
      <aside className="board-side">
      <h1>Дебюты</h1>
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
          <div className="action-row">
            <button type="button" className="btn secondary" onClick={() => setPlay((moves) => moves.slice(0, -1))} disabled={play.length === 0}>Назад</button>
            <button type="button" className="btn ghost" onClick={() => setPlay([])}>В начало</button>
            <button type="button" className="btn ghost" onClick={() => setFlipped((value) => !value)}>Перевернуть</button>
          </div>
          <section>
              <h2>{openingRu(data?.opening?.name)}{data?.opening?.eco ? ` · ${data.opening.eco}` : ""}</h2>
              <p className="quiet">{loading ? "Считаю партии…" : total ? `${total.toLocaleString("ru-RU")} партий` : "Нет данных"}</p>
              {error && <p className="banner bad">{error}</p>}
              <ul className="moves">
                {data?.moves.slice(0, 10).map((move) => {
                  const parts = wdlPercents(move.white, move.draws, move.black);
                  const sum = move.white + move.draws + move.black;
                  const [whitePct, drawPct, blackPct] = parts;
                  return (
                    <li key={move.uci}>
                      <button
                        type="button"
                        aria-label={`${sanToRu(move.san)}: белые ${whitePct}%, ничьи ${drawPct}%, чёрные ${blackPct}%, ${sum.toLocaleString("ru-RU")} партий`}
                        onClick={() => setPlay((current) => [...current, move.uci])}
                      >
                        <span className="move-name">{sanToRu(move.san)}</span>
                        <span className="quiet move-games">{sum.toLocaleString("ru-RU")}</span>
                        <span className="wdl" aria-hidden="true">
                          <i style={{ width: `${whitePct}%` }} />
                          <i style={{ width: `${drawPct}%` }} />
                          <i style={{ width: `${blackPct}%` }} />
                        </span>
                        <span className="wdl-legend">
                          <span><i className="swatch-w" />{whitePct}%</span>
                          <span><i className="swatch-d" />{drawPct}%</span>
                          <span><i className="swatch-b" />{blackPct}%</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {data && data.moves.length === 0 && !loading && <p>В базе почти нет партий на этой позиции.</p>}
            </section>
        </>
      )}
      </aside>
    </main>
  );
}

function wdlPercents(white: number, draws: number, black: number): [number, number, number] {
  const sum = white + draws + black;
  if (!sum) return [0, 0, 0];
  const raw = [white, draws, black].map((count) => (count / sum) * 100);
  const rounded = raw.map((value) => Math.floor(value));
  let leftover = 100 - rounded.reduce((total, value) => total + value, 0);
  const order = raw
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((a, b) => b.fraction - a.fraction);
  for (const item of order) {
    if (leftover <= 0) break;
    rounded[item.index] += 1;
    leftover -= 1;
  }
  return [rounded[0], rounded[1], rounded[2]];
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
