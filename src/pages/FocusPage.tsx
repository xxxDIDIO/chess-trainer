import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useApp } from "../state";
import { assembleReport, collectPersonal, idsToAnalyze, weeklyTasks } from "../lib/deepfocus";
import { runFocus, subscribeFocus, type FetchedGame, type FocusProgress } from "../lib/focusjob";
import { sideFromName } from "../lib/weakspots";
import { scheduleReview } from "../lib/srs";
import { dateKey } from "../lib/dates";
import { patchSettings } from "../lib/actions";
import type { FocusGame } from "../types";
import { ExplainCard } from "../components/ExplainCard";

export function FocusPage() {
  const { state, today, update } = useApp();
  const report = state.focusReport;
  const [text, setText] = useState(report?.name || state.settings.username || "");
  const [error, setError] = useState("");
  const [progress, setProgress] = useState<FocusProgress>({ running: false, done: 0, total: 0, label: "" });

  useEffect(() => subscribeFocus(setProgress), []);

  async function run() {
    setError("");
    const rawName = text.trim();
    const lichess = rawName.includes("lichess.org");
    const name = rawName.replace(/\/$/, "").split("/").pop() ?? "";
    const source = lichess ? "lichess" : "chesscom";
    const max = state.settings.focusCount;
    try {
      const response = await fetch(`/api/games/${source}?user=${encodeURIComponent(name)}&max=${max}`);
      if (!response.ok) throw new Error("Не удалось скачать партии");
      const fetched = (await response.json()) as FetchedGame[];
      const fresh = fetched.filter((game) => idsToAnalyze([game.id], state.focusGames).length > 0);
      const apply = (game: FocusGame) => {
        update((current) => {
          const focusGames = { ...current.focusGames, [game.id]: game };
          const puzzles = collectPersonal([game]).filter((item) => !current.personalPuzzles.some((have) => have.id === item.id));
          let reviews = current.reviews;
          for (const puzzle of puzzles) reviews = scheduleReview(reviews, puzzle.id, false, today);
          return { ...current, focusGames, personalPuzzles: [...current.personalPuzzles, ...puzzles].slice(-80), reviews };
        });
      };
      await runFocus(fresh, (game) => (sideFromName(game.white, game.black, name) === "white" ? "w" : "b"), state.settings.focusMs, apply);
      update((current) => {
        const chosen = fetched.map((game) => current.focusGames[game.id]).filter(Boolean);
        const next = assembleReport(chosen, current.focusReport, { at: dateKey(), name, source });
        return { ...current, focusReport: next };
      });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Не получилось");
    }
  }

  const width = progress.total ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <main className="page">
      <h1>Слабые места</h1>
      <p className="quiet">Последние партии разбирает Stockfish (GPL-3.0, лёгкая сеть). Пока идёт разбор, можно открывать другие разделы.</p>
      <section className="panel form">
        <label>
          Имя или ссылка
          <input value={text} placeholder="https://www.chess.com/member/Bigbobiss" onChange={(event) => setText(event.target.value)} />
        </label>
        <label>
          Сколько партий: {state.settings.focusCount}
          <input type="range" min={5} max={50} value={state.settings.focusCount} onChange={(event) => update((current) => patchSettings(current, { focusCount: Number(event.target.value) }))} />
        </label>
        <label>
          Время на ход: {state.settings.focusMs} мс
          <input type="range" min={300} max={500} step={50} value={state.settings.focusMs} onChange={(event) => update((current) => patchSettings(current, { focusMs: Number(event.target.value) }))} />
        </label>
        <button type="button" className="btn" disabled={progress.running} onClick={() => void run()}>{progress.running ? "Разбираю…" : "Обновить"}</button>
        {progress.running && (
          <div className="bar" aria-label={progress.label}>
            <span style={{ width: `${width}%` }} />
          </div>
        )}
        {progress.running && <p className="quiet">{progress.label}: {progress.done} из {progress.total}</p>}
        {error && <p className="quiet warn">{error}</p>}
      </section>
      {report && (
        <>
          <section className="panel">
            <h2>Главное</h2>
            <p>Средняя точность {report.accuracy}% за {report.games} партий.</p>
            {report.top.map((item) => (
              <article key={item.key}>
                <ExplainCard kind="mistake" title={`${item.title} · ${item.count}`} text={item.meaning} />
                <ExplainCard kind="plan" title="Как исправить" text={`${item.fix} ${item.delta}`.trim()} />
                <Link to={item.href}>Тренировать</Link>
              </article>
            ))}
            {report.deltas.map((line) => <p key={line}>{line}</p>)}
            <p className="quiet">
              Ошибки по стадии: дебют {report.counts.opening ?? 0}, середина {report.counts.middle ?? 0}, окончание {report.counts.end ?? 0}.
              Цейтнот {report.counts.time ?? 0}.
            </p>
          </section>
          {report.openings?.length > 0 && (
            <section className="panel">
              <h2>Дебюты белыми и чёрными</h2>
              <ul className="plain-list">
                {report.openings.map((row) => (
                  <li key={row.name}><span>{row.name}</span><span>+{row.wins} −{row.losses} ={row.draws}</span></li>
                ))}
              </ul>
            </section>
          )}
          <section className="panel">
            <h2>Точность партий</h2>
            <div className="bars">
              {report.list.map((game) => (
                <div key={game.id} className="bar-col" title={game.opening}>
                  <span style={{ height: `${game.accuracy}%` }} />
                  <small>{game.accuracy}</small>
                </div>
              ))}
            </div>
            <ul className="plain-list">
              {report.list.map((game) => (
                <li key={game.id}>
                  <Link to={`/focus/game?id=${encodeURIComponent(game.id)}`}>{game.opening}</Link>
                  <span>{game.you === "w" ? "белые" : "чёрные"} · {game.accuracy}% · {game.result === "win" ? "победа" : game.result === "loss" ? "поражение" : "ничья"}</span>
                </li>
              ))}
            </ul>
          </section>
          {report.lines.map((line) => <p key={line}>{line}</p>)}
          <p className="quiet">План из этих слабостей виден на странице «Сегодня». Свои ошибки — в задачах, вкладка «Мои ошибки».</p>
        </>
      )}
      <p className="footnote">Движок Stockfish, GPL-3.0. Текст лицензии: /stockfish/COPYING.txt</p>
    </main>
  );
}

export function weeklyPlan(report: { counts: Record<string, number> } | null) {
  if (!report) return [];
  return weeklyTasks(report.counts);
}
