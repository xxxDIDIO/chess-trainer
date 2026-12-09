import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useApp } from "../state";
import { DAILY_THEMES, THEME_FILTERS, loadPuzzles, nextPuzzleRating, pickPuzzle } from "../lib/puzzles";
import { notePuzzleAttempt, notePuzzleSolved, rememberPuzzle } from "../lib/actions";
import type { Puzzle } from "../types";
import { PuzzlePlay } from "../components/PuzzlePlay";

type Mode = "main" | "themed" | "extra";

function readMode(value: string | null): Mode {
  if (value === "themed" || value === "extra") return value;
  return "main";
}

export function PuzzlesPage() {
  const { state, today, update } = useApp();
  const [params, setParams] = useSearchParams();
  const mode = readMode(params.get("mode"));
  const theme = params.get("theme") ?? "";
  const [puzzles, setPuzzles] = useState<Puzzle[] | null>(null);
  const [error, setError] = useState("");
  const [current, setCurrent] = useState<Puzzle | null>(null);
  const [delta, setDelta] = useState<number | null>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    let alive = true;
    loadPuzzles()
      .then((pack) => {
        if (alive) setPuzzles(pack);
      })
      .catch(() => {
        if (alive) setError("Не удалось загрузить задачи. Обнови страницу.");
      });
    return () => {
      alive = false;
    };
  }, []);

  const themes = useMemo(() => {
    if (theme) return [theme];
    if (mode === "themed") return DAILY_THEMES;
    return null;
  }, [mode, theme]);

  useEffect(() => {
    if (!puzzles) return;
    const next = pickPuzzle(puzzles, {
      rating: state.settings.puzzleRating,
      themes,
      avoid: state.seenPuzzles,
      excludeId: current?.id,
    });
    setCurrent(next);
    // Only pick when the filters or the round change. Rating updates must not swap the puzzle mid-solve.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puzzles, themes, round]);

  function setMode(next: Mode) {
    const query = new URLSearchParams(params);
    query.set("mode", next);
    if (next !== "themed") query.delete("theme");
    setParams(query);
  }

  function setTheme(next: string) {
    const query = new URLSearchParams(params);
    query.set("mode", "themed");
    if (next) query.set("theme", next);
    else query.delete("theme");
    setParams(query);
  }

  const day = state.days[today];
  const progress =
    mode === "main" ? day?.puzzles.length ?? 0 : mode === "themed" ? day?.themed.length ?? 0 : day?.extra.length ?? 0;
  const target = mode === "main" ? state.settings.targets.puzzles : mode === "themed" ? state.settings.targets.themed : state.settings.targets.extra;

  return (
    <main className="page">
      <header className="page-head">
        <h1>Задачи</h1>
        <p>Первый ход делает соперник. Найди всю линию. В зачёт идёт решение без подсказки «Решение».</p>
      </header>
      <div className="segmented" role="tablist">
        {(
          [
            ["main", "Основные"],
            ["themed", "Темы"],
            ["extra", "Ещё"],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" className={mode === id ? "active" : ""} onClick={() => setMode(id)}>
            {label}
          </button>
        ))}
      </div>
      <div className="chips">
        {THEME_FILTERS.map((filter) => (
          <button
            key={filter.id || "all"}
            type="button"
            className={theme === filter.id && (filter.id || mode === "themed") ? "active" : ""}
            onClick={() => setTheme(filter.id)}
          >
            {filter.label}
          </button>
        ))}
      </div>
      <div className="stat-row">
        <span>Сегодня {Math.min(progress, target)} из {target}</span>
        <span>Рейтинг задач {state.settings.puzzleRating}{delta != null && delta !== 0 ? ` (${delta > 0 ? "+" : ""}${delta})` : ""}</span>
      </div>
      {error && <p className="banner bad">{error}</p>}
      {!error && !current && <p className="banner">Загружаю задачи…</p>}
      {current && (
        <PuzzlePlay
          key={current.id}
          puzzle={current}
          onAttempt={(correct) => {
            const before = state.settings.puzzleRating;
            update((app) => rememberPuzzle(notePuzzleAttempt(app, current, correct), current.id));
            setDelta(nextPuzzleRating(before, current.rating, correct) - before);
          }}
          onFinished={(outcome) => {
            if (outcome === "solved") {
              update((app) => notePuzzleSolved(app, today, mode, current.id));
            }
            if (outcome !== "failed") window.setTimeout(() => setRound((value) => value + 1), outcome === "solved" ? 700 : 400);
          }}
        />
      )}
      {current && (
        <div className="after-board">
          <button type="button" className="btn ghost" onClick={() => setRound((value) => value + 1)}>
            Другая задача
          </button>
        </div>
      )}
      <p className="footnote">Задачи из открытой базы Lichess, лицензия CC0. С chess.com ничего не берётся.</p>
    </main>
  );
}
