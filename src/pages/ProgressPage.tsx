import { useApp } from "../state";
import { badges } from "../lib/badges";
import { suggestLesson } from "../lib/lessons";
import { addDays } from "../lib/dates";

export function ProgressPage() {
  const { state, today } = useApp();
  const lesson = suggestLesson(state, today);
  const items = badges(state, today, lesson.lesson);
  const weekStart = addDays(today, -6);
  const week = state.attempts.filter((item) => item.date >= weekStart && item.date <= today);
  const solved = week.filter((item) => item.ok).length;
  const percent = week.length ? Math.round((solved / week.length) * 100) : 0;
  const seconds = week.length ? Math.round(week.reduce((sum, item) => sum + item.ms, 0) / week.length / 1000) : 0;
  const byDay = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(weekStart, index);
    const rows = week.filter((item) => item.date === date);
    return { date, n: rows.length };
  });
  const max = Math.max(1, ...byDay.map((day) => day.n));

  return (
    <main className="page">
      <h1>Прогресс</h1>
      <section className="panel">
        <h2>Неделя</h2>
        <p>Решено {solved} из {week.length} ({percent}%). Среднее время задачи: {seconds} с.</p>
        <div className="bars">
          {byDay.map((day) => (
            <div key={day.date} className="bar-col">
              <span style={{ height: `${(day.n / max) * 100}%` }} />
              <small>{day.date.slice(8)}</small>
            </div>
          ))}
        </div>
        <p className="quiet">Рейтинг задач сейчас {state.settings.puzzleRating}.</p>
        <ul className="plain-list">
          {state.ratings.slice(-8).map((point) => (
            <li key={point.date}><span>{point.date}</span><span>{point.rating}</span></li>
          ))}
        </ul>
      </section>
      <section className="panel">
        <h2>Значки</h2>
        <ul className="plain-list">
          {items.map((badge) => (
            <li key={badge.id}><strong>{badge.earned ? "●" : "○"} {badge.title}</strong><span className="quiet">{badge.detail}</span></li>
          ))}
        </ul>
      </section>
    </main>
  );
}
