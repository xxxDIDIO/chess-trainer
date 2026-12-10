import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useApp } from "../state";
import { buildChecklist, currentStreak, displayName, hasActivity, isComplete, type CheckItem } from "../lib/plan";
import { solvedToday } from "../lib/puzzleflow";
import { weeklyTasks } from "../lib/deepfocus";
import { suggestLesson } from "../lib/lessons";
import { addDays, formatDayKey, formatLongDate, plural } from "../lib/dates";
import { chessComError, loadChessCom } from "../lib/chesscom";
import { noteGames, noteRating, toggleManual } from "../lib/actions";
import { Icon } from "../components/Icons";
import { toast } from "../toast";

export function TodayPage() {
  const { state, today, update } = useApp();
  const [selected, setSelected] = useState(today);
  const todayRef = useRef(today);
  const lesson = suggestLesson(state, selected);
  const streakLesson = suggestLesson(state, today);
  const items = buildChecklist(state.days[selected], state.settings.targets, lesson.lesson);
  const doneCount = items.filter((item) => item.done).length;
  const streak = currentStreak(state.days, today, state.settings.targets, streakLesson.lesson);
  const [liveRating, setLiveRating] = useState<number | null>(null);
  const [gamesError, setGamesError] = useState("");
  const [loadingGames, setLoadingGames] = useState(true);

  useEffect(() => {
    const previous = todayRef.current;
    todayRef.current = today;
    if (previous !== today) {
      setSelected((current) => (current === previous || current > today ? today : current));
    }
  }, [today]);

  useEffect(() => {
    let alive = true;
    if (!state.settings.username) {
      setLoadingGames(false);
      return;
    }
    setLoadingGames(true);
    loadChessCom(state.settings.username)
      .then((bundle) => {
        if (!alive) return;
        setLiveRating(bundle.rating);
        setGamesError("");
        update((current) => noteGames(current, bundle.games));
      })
      .catch((error) => {
        if (alive) setGamesError(chessComError(error));
      })
      .finally(() => {
        if (alive) setLoadingGames(false);
      });
    return () => {
      alive = false;
    };
  }, [state.settings.username, update]);

  function onToggle(item: CheckItem) {
    if (item.auto) {
      toast("Уже засчитано по тренировке");
      return;
    }
    update((current) => toggleManual(current, selected, item.id));
  }

  const ratio = items.length ? doneCount / items.length : 0;
  const cells = Array.from({ length: 28 }, (_, index) => {
    const key = addDays(today, index - 27);
    const day = state.days[key];
    const status = day && isComplete(day, state.settings.targets, lesson.lesson) ? "done" : hasActivity(day) ? "partial" : "none";
    return { key, status, today: key === today, selected: key === selected };
  });

  const [year, month, day] = selected.split("-").map(Number);
  const selectedLabel = formatLongDate(new Date(year, month - 1, day));

  return (
    <main className="page">
      <section className="hero">
        <div>
          <div className="day-nav">
            <button type="button" className="day-step" aria-label="Предыдущий день" onClick={() => setSelected(addDays(selected, -1))}>
              ←
            </button>
            <p className="eyebrow">{selectedLabel}</p>
            <button
              type="button"
              className="day-step"
              aria-label="Следующий день"
              disabled={selected === today}
              onClick={() => setSelected(addDays(selected, 1))}
            >
              →
            </button>
          </div>
          <h1>Привет, {displayName(state.settings.username)}</h1>
          <p className="lede">
            {`Сделано ${doneCount} из ${items.length}.`}
            {selected === today && doneCount === items.length ? " План на сегодня закрыт. Можно просто поиграть ещё партию." : ""}
          </p>
          {selected === today && state.days[addDays(today, -1)] && !isComplete(state.days[addDays(today, -1)], state.settings.targets, streakLesson.lesson) && (
            <p className="quiet">Вчерашний день не закрыт. Стрелкой назад можно доделать его сейчас.</p>
          )}
          <p className="quiet">Задачи сегодня: {Math.min(solvedToday(state.days[today]), state.settings.dailyGoal)} из {state.settings.dailyGoal}</p>
          <div className="bar" aria-hidden="true">
            <span style={{ width: `${Math.min(100, (solvedToday(state.days[today]) / state.settings.dailyGoal) * 100)}%` }} />
          </div>
          {state.focusReport && weeklyTasks(state.focusReport.counts).length > 0 && (
            <div>
              <p className="quiet">План на неделю по слабым местам</p>
              {weeklyTasks(state.focusReport.counts).map((item) => (
                <p key={item.title}><Link to={item.href}>{item.title}</Link> — {item.detail}</p>
              ))}
            </div>
          )}
          {liveRating != null && <p className="rating-chip">Рапид {liveRating}</p>}
        </div>
        <div className="hero-side">
          <Ring value={ratio} label={`${doneCount}/${items.length}`} />
          <p className="streak-line">
            {streak > 0 ? `Серия ${streak} ${plural(streak, "день", "дня", "дней")}` : "Собери первый закрытый день"}
          </p>
        </div>
      </section>

      <section className="calendar-card">
        <div className="section-head">
          <h2>Последние 4 недели</h2>
        </div>
        <div className="calendar">
          {cells.map((cell) => (
            <button
              key={cell.key}
              type="button"
              className={`dot ${cell.status} ${cell.today ? "is-today" : ""} ${cell.selected ? "is-selected" : ""}`}
              aria-label={formatDayKey(cell.key)}
              aria-pressed={cell.selected}
              onClick={() => setSelected(cell.key)}
            />
          ))}
        </div>
      </section>

      <ol className="tasks">
        {items.map((item, index) => (
          <li key={item.id} className={item.done ? "task done" : "task"}>
            <button
              type="button"
              className="tick"
              aria-pressed={item.done}
              aria-label={item.done ? `${item.title}: сделано` : `${item.title}: отметить`}
              onClick={() => onToggle(item)}
            >
              {item.done ? <Icon name="check" /> : <span>{index + 1}</span>}
            </button>
            <div className="task-body">
              <Link to={item.href}>
                <div className="task-top">
                  <strong>{item.title}</strong>
                  <span>{item.target > 0 ? `${Math.min(item.current, item.target)}/${item.target}` : "—"}</span>
                </div>
                <div className="bar" aria-hidden="true">
                  <span style={{ width: `${item.target > 0 ? Math.min(100, (item.current / item.target) * 100) : item.done ? 100 : 0}%` }} />
                </div>
                <p>{item.detail}</p>
              </Link>
              {item.id === "games" && (
                <div className="task-extra">
                  <a className="btn" href="https://www.chess.com/play/online" target="_blank" rel="noreferrer">
                    Играть на chess.com
                  </a>
                  {loadingGames && <span className="quiet">Смотрю партии…</span>}
                  {gamesError && <span className="quiet warn">{gamesError}</span>}
                </div>
              )}
              {item.id === "rating" && selected === today && liveRating != null && !item.done && (
                <div className="task-extra">
                  <button
                    type="button"
                    className="btn secondary"
                    onClick={() => {
                      update((current) => noteRating(current, selected, liveRating, "auto"));
                      toast(`Записал ${liveRating}`);
                    }}
                  >
                    Записать {liveRating}
                  </button>
                </div>
              )}
              {item.id === "lesson" && <p className="quiet">{lesson.reason}</p>}
            </div>
          </li>
        ))}
      </ol>
    </main>
  );
}

function Ring({ value, label }: { value: number; label: string }) {
  const radius = 42;
  const length = 2 * Math.PI * radius;
  return (
    <svg className="ring" viewBox="0 0 100 100" role="img" aria-label={`Прогресс ${label}`}>
      <circle className="ring-track" cx="50" cy="50" r={radius} />
      <circle
        className="ring-value"
        cx="50"
        cy="50"
        r={radius}
        strokeDasharray={length}
        strokeDashoffset={length * (1 - Math.max(0, Math.min(1, value)))}
      />
      <text x="50" y="54" textAnchor="middle">
        {label}
      </text>
    </svg>
  );
}
