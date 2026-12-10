import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useApp } from "../state";
import { DAILY_THEMES, THEME_FILTERS, loadPuzzles, pickPuzzle } from "../lib/puzzles";
import { dueReviews } from "../lib/srs";
import { glickoLite } from "../lib/glicko";
import { notePuzzleAttempt, notePuzzleSolved, rememberPuzzle } from "../lib/actions";
import type { Puzzle } from "../types";
import { PuzzlePlay } from "../components/PuzzlePlay";

type Mode = "main" | "themed" | "extra" | "mine";

function readMode(value: string | null): Mode {
  if (value === "themed" || value === "extra" || value === "mine") return value;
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
    if (mode === "themed") return state.focusReport?.themes?.length ? state.focusReport.themes : DAILY_THEMES;
    return null;
  }, [mode, theme, state.focusReport]);

  useEffect(() => {
    if (!puzzles) return;
    if (mode === "mine") {
      const due = dueReviews(state.reviews, today).map((item) => state.personalPuzzles.find((puzzle) => puzzle.id === item.id)).find(Boolean);
      const pool = state.personalPuzzles.filter((puzzle) => puzzle.id !== current?.id);
      setCurrent(due ?? pool[0] ?? state.personalPuzzles[0] ?? null);
      return;
    }
    const due = dueReviews(state.reviews, today)[0];
    const forced = due ? puzzles.find((puzzle) => puzzle.id === due.id) : undefined;
    if (forced) {
      setCurrent(forced);
      return;
    }
    const next = pickPuzzle(puzzles, {
      rating: state.settings.puzzleRating,
      themes,
      avoid: state.seenPuzzles,
      excludeId: current?.id,
      boost: themes ? null : state.focusReport?.themes,
    });
    setCurrent(next);
    // Rating, repetition and the solved counter update state. They must not replace the puzzle.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puzzles, themes, round, today, mode]);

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
    mode === "mine"
      ? state.personalPuzzles.length
      : mode === "main"
        ? day?.puzzles.length ?? 0
        : mode === "themed"
          ? day?.themed.length ?? 0
          : day?.extra.length ?? 0;
  const target = mode === "mine" ? Math.max(1, state.personalPuzzles.length) : mode === "main" ? state.settings.targets.puzzles : mode === "themed" ? state.settings.targets.themed : state.settings.targets.extra;

  const filters = (
    <>
      <h1>Задачи</h1>
      <p className="quiet">Первый ход — соперника. Найди всю линию.</p>
      <div className="segmented" role="tablist">
        {(
          [
            ["main", "Основные"],
            ["themed", "Темы"],
            ["extra", "Ещё"],
            ["mine", "Мои ошибки"],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" className={mode === id ? "active" : ""} onClick={() => setMode(id)}>
            {label}
          </button>
        ))}
      </div>
      <label className="quiet">
        Тема
        <select value={theme} onChange={(event) => setTheme(event.target.value)}>
          {THEME_FILTERS.map((filter) => (
            <option key={filter.id || "all"} value={filter.id}>{filter.label}</option>
          ))}
        </select>
      </label>
      <div className="stat-row">
        <span>Сегодня {Math.min(progress, target)} из {target}</span>
        <span>Рейтинг {state.settings.puzzleRating}{delta != null && delta !== 0 ? ` (${delta > 0 ? "+" : ""}${delta})` : ""}</span>
      </div>
      <button type="button" className="btn ghost" onClick={() => setRound((value) => value + 1)}>Другая задача</button>
      <p className="footnote">Задачи Lichess, CC0. Правый клик — стрелка, повторный клик снимает её, левый клик стирает все.</p>
    </>
  );

  if (mode === "mine" && state.personalPuzzles.length === 0) {
    return (
      <main className="page">
        <h1>Мои ошибки</h1>
        <p>Своих задач пока нет. Разбери партии в разделе «Слабые места».</p>
      </main>
    );
  }

  if (error || !current) {
    return (
      <main className="board-layout">
        <div className="board-stage" />
        <aside className="board-side">{filters}{error ? <p className="banner bad">{error}</p> : <p className="banner">Загружаю задачи…</p>}</aside>
      </main>
    );
  }

  return (
    <PuzzlePlay
      key={current.id}
      puzzle={current}
      side={filters}
      onAttempt={(correct) => {
        const before = state.settings.puzzleRating;
        update((app) => rememberPuzzle(notePuzzleAttempt(app, current, correct, today, 0), current.id));
        setDelta(glickoLite(before, state.settings.puzzleRd, current.rating, correct).rating - before);
      }}
      onFinished={(outcome) => {
        if (outcome === "solved") update((app) => notePuzzleSolved(app, today, mode === "mine" ? "themed" : mode, current.id));
      }}
      onNext={() => setRound((value) => value + 1)}
    />
  );
}
