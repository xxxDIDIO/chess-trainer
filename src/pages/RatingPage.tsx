import { useEffect, useState } from "react";
import { useApp } from "../state";
import { chessComError, loadChessCom } from "../lib/chesscom";
import { noteRating } from "../lib/actions";
import { formatDayKey } from "../lib/dates";
import { toast } from "../toast";

export function RatingPage() {
  const { state, today, update } = useApp();
  const [live, setLive] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [manual, setManual] = useState("");
  const points = state.ratings;

  function refresh(force = false) {
    setError("");
    loadChessCom(state.settings.username, force)
      .then((bundle) => setLive(bundle.rating))
      .catch((reason) => setError(chessComError(reason)));
  }

  useEffect(() => {
    refresh(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.settings.username]);

  function save(rating: number, source: "auto" | "manual") {
    if (!Number.isFinite(rating) || rating < 100 || rating > 4000) {
      toast("Нужно число от 100 до 4000");
      return;
    }
    update((current) => noteRating(current, today, Math.round(rating), source));
    if (source === "manual") setManual("");
    toast(`Записал ${Math.round(rating)}`);
  }

  const latest = points.at(-1);

  return (
    <main className="page">
      <header className="page-head">
        <h1>Рейтинг</h1>
        <p>Рапид с chess.com. Точка записывается один раз в день, новая заменяет сегодняшнюю.</p>
      </header>
      <section className="panel rating-hero">
        <div>
          <p className="eyebrow">Последняя запись</p>
          <p className="big-score">{latest ? latest.rating : "—"}</p>
          <p className="quiet">{latest ? formatDayKey(latest.date) : "Пока пусто"}</p>
        </div>
        <div className="action-row column">
          <button type="button" className="btn" onClick={() => refresh(true)}>Обновить с chess.com</button>
          {live != null && (
            <button type="button" className="btn secondary" onClick={() => save(live, "auto")}>
              Записать {live}
            </button>
          )}
          {error && <p className="quiet warn">{error}</p>}
        </div>
      </section>
      <Chart points={points} />
      <form
        className="panel form"
        onSubmit={(event) => {
          event.preventDefault();
          save(Number(manual), "manual");
        }}
      >
        <label>
          Своя цифра
          <input inputMode="numeric" value={manual} onChange={(event) => setManual(event.target.value)} placeholder="456" />
        </label>
        <button type="submit" className="btn">Записать вручную</button>
      </form>
      <ul className="plain-list">
        {points.slice().reverse().slice(0, 14).map((point) => (
          <li key={`${point.date}-${point.source}`}>
            <span>{formatDayKey(point.date)}</span>
            <strong>{point.rating}</strong>
            <span className="quiet">{point.source === "auto" ? "chess.com" : "вручную"}</span>
          </li>
        ))}
      </ul>
    </main>
  );
}

function Chart({ points }: { points: { date: string; rating: number }[] }) {
  if (points.length === 0) return <p className="banner">Когда запишешь рейтинг, здесь появится график.</p>;
  const width = 640;
  const height = 220;
  const pad = 28;
  const ratings = points.map((point) => point.rating);
  const min = Math.min(...ratings) - 15;
  const max = Math.max(...ratings) + 15;
  const span = Math.max(10, max - min);
  const coords = points.map((point, index) => {
    const x = pad + (points.length === 1 ? (width - pad * 2) / 2 : (index / (points.length - 1)) * (width - pad * 2));
    const y = pad + (1 - (point.rating - min) / span) * (height - pad * 2);
    return { ...point, x, y };
  });
  const line = coords.map((point, index) => `${index === 0 ? "M" : "L"}${point.x},${point.y}`).join(" ");
  return (
    <svg className="chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="График рейтинга">
      {[0, 1, 2, 3].map((row) => {
        const y = pad + ((height - pad * 2) / 3) * row;
        const value = Math.round(max - ((max - min) / 3) * row);
        return (
          <g key={row}>
            <line x1={pad} x2={width - pad} y1={y} y2={y} />
            <text x="4" y={y + 4}>{value}</text>
          </g>
        );
      })}
      <path d={line} />
      {coords.map((point) => (
        <circle key={point.date} cx={point.x} cy={point.y} r="4">
          <title>{`${point.date}: ${point.rating}`}</title>
        </circle>
      ))}
    </svg>
  );
}
