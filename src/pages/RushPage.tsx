import { useEffect, useRef, useState } from "react";
import { useApp } from "../state";
import { loadPuzzles, pickPuzzle } from "../lib/puzzles";
import { noteRush } from "../lib/actions";
import type { Puzzle } from "../types";
import { PuzzlePlay } from "../components/PuzzlePlay";
import { toast } from "../toast";

const RUSH_SECONDS = 5 * 60;

export function RushPage() {
  const { state, today, update } = useApp();
  const [pack, setPack] = useState<Puzzle[] | null>(null);
  const [running, setRunning] = useState(false);
  const [left, setLeft] = useState(RUSH_SECONDS);
  const [score, setScore] = useState(0);
  const [strikes, setStrikes] = useState(0);
  const [target, setTarget] = useState(700);
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [over, setOver] = useState(false);
  const scoreRef = useRef(0);
  const strikesRef = useRef(0);
  const targetRef = useRef(700);
  const ended = useRef(false);
  const seen = useRef<string[]>([]);

  useEffect(() => {
    loadPuzzles().then(setPack).catch(() => setPack([]));
  }, []);

  useEffect(() => {
    if (!running || over) return;
    const timer = window.setInterval(() => {
      setLeft((value) => {
        if (value <= 1) {
          window.clearInterval(timer);
          endRun();
          return 0;
        }
        return value - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
    // endRun is stable enough for one session; the timer is cleared when running flips
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, over]);

  function draw(rating: number, exclude?: string) {
    if (!pack) return null;
    return pickPuzzle(pack, { rating, avoid: seen.current, excludeId: exclude });
  }

  function endRun() {
    if (ended.current) return;
    ended.current = true;
    setRunning(false);
    setOver(true);
    const result = scoreRef.current;
    update((app) => noteRush(app, today, result));
    if (result > 0) toast(`Раш: ${result}`);
  }

  function nextPuzzle(rating: number) {
    const next = draw(rating, puzzle?.id);
    if (next) seen.current = [...seen.current, next.id].slice(-40);
    setPuzzle(next);
  }

  function start() {
    const startRating = Math.max(450, state.settings.puzzleRating - 80);
    ended.current = false;
    scoreRef.current = 0;
    strikesRef.current = 0;
    targetRef.current = startRating;
    seen.current = [];
    setScore(0);
    setStrikes(0);
    setTarget(startRating);
    setLeft(RUSH_SECONDS);
    setOver(false);
    setRunning(true);
    const first = draw(startRating);
    if (first) seen.current = [first.id];
    setPuzzle(first);
  }

  const minutes = Math.floor(left / 60);
  const seconds = String(left % 60).padStart(2, "0");

  return (
    <main className="page">
      <header className="page-head">
        <h1>Раш · 5 минут</h1>
        <p>Три ошибки заканчивают попытку. После каждой решённой задачи берутся чуть более трудные.</p>
      </header>
      {!running && !over && (
        <section className="panel center">
          <p className="big-score">{state.rushBest}</p>
          <p className="quiet">Лучший результат</p>
          <button type="button" className="btn" onClick={start} disabled={!pack}>
            {pack ? "Начать" : "Загружаю задачи…"}
          </button>
        </section>
      )}
      {running && puzzle && (
        <>
          <div className="rush-bar">
            <strong className={left <= 30 ? "danger" : ""}>{minutes}:{seconds}</strong>
            <span className="big-score inline">{score}</span>
            <span className="strikes" aria-label={`Ошибки ${strikes} из 3`}>
              {[0, 1, 2].map((index) => (
                <i key={index} className={index < strikes ? "used" : ""} />
              ))}
            </span>
          </div>
          <PuzzlePlay
            key={puzzle.id}
            puzzle={puzzle}
            strict
            onAttempt={() => undefined}
            onFinished={(outcome) => {
              if (!running || ended.current) return;
              if (outcome === "solved") {
                scoreRef.current += 1;
                setScore(scoreRef.current);
                targetRef.current = Math.min(1500, targetRef.current + 45);
                setTarget(targetRef.current);
                window.setTimeout(() => nextPuzzle(targetRef.current), 650);
                return;
              }
              strikesRef.current += 1;
              setStrikes(strikesRef.current);
              if (strikesRef.current >= 3) {
                window.setTimeout(endRun, 500);
                return;
              }
              targetRef.current = Math.max(400, targetRef.current - 25);
              setTarget(targetRef.current);
              window.setTimeout(() => nextPuzzle(targetRef.current), 650);
            }}
          />
          <p className="quiet">Уровень задач около {target}</p>
          <button type="button" className="btn ghost" onClick={endRun}>
            Закончить
          </button>
        </>
      )}
      {over && (
        <section className="panel center">
          <p className="eyebrow">Результат</p>
          <p className="big-score">{score}</p>
          <p className="quiet">Лучший за всё время: {Math.max(state.rushBest, score)}</p>
          <button type="button" className="btn" onClick={start}>
            Ещё раз
          </button>
        </section>
      )}
      {!running && state.rushHistory.length > 0 && (
        <ul className="plain-list">
          {state.rushHistory.slice(-5).reverse().map((item, index) => (
            <li key={`${item.date}-${index}`}>{item.date}: {item.score}</li>
          ))}
        </ul>
      )}
    </main>
  );
}
