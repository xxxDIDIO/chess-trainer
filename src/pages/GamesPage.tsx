import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useApp } from "../state";
import { chessComError, isTenMinute, loadChessCom, playerSide, resultLabel, timeControlLabel } from "../lib/chesscom";
import { noteGames } from "../lib/actions";
import { dateKeyFromUnix, formatDayKey } from "../lib/dates";
import type { ChessComGame } from "../types";

export function GamesPage() {
  const { state, today, update } = useApp();
  const [games, setGames] = useState<ChessComGame[] | null>(null);
  const [error, setError] = useState("");
  const [onlyTen, setOnlyTen] = useState(true);

  function load(force = false) {
    setError("");
    loadChessCom(state.settings.username, force)
      .then((bundle) => {
        setGames(bundle.games);
        update((current) => noteGames(current, bundle.games));
      })
      .catch((reason) => setError(chessComError(reason)));
  }

  useEffect(() => {
    load(false);
    // username changes should refetch
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.settings.username]);

  const visible = (games ?? []).filter((game) => (onlyTen ? isTenMinute(game.time_control) : true)).slice(0, 40);
  const reviewed = new Set(state.days[today]?.reviewed ?? []);

  return (
    <main className="page">
      <header className="page-head">
        <h1>Партии</h1>
        <p>В план входят только 10 минут без добавки. 15+10 видно в списке, но не закрывает день.</p>
      </header>
      <div className="action-row">
        <button type="button" className={onlyTen ? "btn" : "btn secondary"} onClick={() => setOnlyTen((value) => !value)}>
          {onlyTen ? "Только 10 минут" : "Все контроли"}
        </button>
        <button type="button" className="btn ghost" onClick={() => load(true)}>Обновить</button>
        <a className="btn secondary" href="https://www.chess.com/play/online" target="_blank" rel="noreferrer">Играть</a>
      </div>
      {error && <p className="banner bad">{error}</p>}
      {!games && !error && <p className="banner">Загружаю партии…</p>}
      {games && visible.length === 0 && <p className="banner">Пока нет партий с таким фильтром.</p>}
      <ul className="game-list">
        {visible.map((game) => {
          const side = playerSide(game, state.settings.username);
          const me = side === "b" ? game.black : game.white;
          const them = side === "b" ? game.white : game.black;
          const result = resultLabel(me.result);
          const ten = isTenMinute(game.time_control);
          const isToday = dateKeyFromUnix(game.end_time) === today;
          return (
            <li key={game.uuid}>
              <div>
                <strong>{formatDayKey(dateKeyFromUnix(game.end_time))} · {timeControlLabel(game.time_control)}</strong>
                <p>
                  {side === "b" ? "Чёрными" : "Белыми"} против {them.username}
                  <span className={`result ${result.tone}`}>{result.text}</span>
                  <span className="quiet">{me.rating}</span>
                </p>
                {!ten && <p className="quiet">Не входит в план</p>}
                {ten && isToday && <p className="quiet">{reviewed.has(game.url) ? "Разбор сегодня отмечен" : "Нужен разбор сегодня"}</p>}
              </div>
              <div className="game-actions">
                <Link className="btn" to={`/review/${game.uuid}`}>Разобрать</Link>
                <a className="btn ghost" href={game.url} target="_blank" rel="noreferrer">chess.com</a>
              </div>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
