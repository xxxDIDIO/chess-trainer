import { useState } from "react";
import { useApp } from "../state";
import { patchSettings } from "../lib/actions";
import { defaultState, exportState, normalizeState } from "../lib/storage";
import type { Targets } from "../types";
import { PIECE_SETS, pieceSetById, pieceSrc } from "../lib/pieces";
import { toast } from "../toast";

const BOARD_THEMES = [
  { id: "green", label: "Зелёная" },
  { id: "brown", label: "Коричневая" },
  { id: "blue", label: "Синяя" },
  { id: "wood", label: "Дерево" },
] as const;

const FIELDS: { key: keyof Targets; label: string }[] = [
  { key: "puzzles", label: "Задачи" },
  { key: "themed", label: "Темы" },
  { key: "extra", label: "Ещё задачи" },
  { key: "games", label: "Партии на 10 минут" },
  { key: "mateQueen", label: "Мат ферзём" },
  { key: "mateRook", label: "Мат ладьёй" },
];

export function SettingsPage() {
  const { state, update, replace } = useApp();
  const [showToken, setShowToken] = useState(false);
  const [armed, setArmed] = useState(false);

  function setTarget(key: keyof Targets, value: string) {
    const number = Math.max(0, Math.min(200, Math.round(Number(value) || 0)));
    update((current) => patchSettings(current, { targets: { [key]: number } }));
  }

  return (
    <main className="page">
      <header className="page-head">
        <h1>Настройки</h1>
        <p>Всё хранится в этом браузере. Ноль в числе выключает пункт плана.</p>
      </header>
      <section className="panel form">
        <h2>Доска и звук</h2>
        <div className="segmented">
          <button type="button" className={state.settings.appearance === "dark" ? "active" : ""} onClick={() => update((current) => patchSettings(current, { appearance: "dark" }))}>Тёмная</button>
          <button type="button" className={state.settings.appearance === "light" ? "active" : ""} onClick={() => update((current) => patchSettings(current, { appearance: "light" }))}>Светлая</button>
        </div>
        <div className="chips" role="radiogroup" aria-label="Цвет доски">
          {BOARD_THEMES.map((theme) => (
            <button
              key={theme.id}
              type="button"
              role="radio"
              aria-checked={state.settings.boardTheme === theme.id}
              data-board={theme.id}
              className={state.settings.boardTheme === theme.id ? "theme-chip active" : "theme-chip"}
              onClick={() => update((current) => patchSettings(current, { boardTheme: theme.id }))}
            >
              <span className="board-swatch" aria-hidden="true"><i /><i /></span>
              {theme.label}
            </button>
          ))}
        </div>
        <div className="piece-choices" role="radiogroup" aria-label="Набор фигур">
          {PIECE_SETS.map((set) => (
            <button
              key={set.id}
              type="button"
              role="radio"
              aria-checked={state.settings.pieceSet === set.id}
              className={state.settings.pieceSet === set.id ? "active" : ""}
              onClick={() => update((current) => patchSettings(current, { pieceSet: set.id }))}
            >
              <span className="piece-sample" data-board={state.settings.boardTheme}>
                <img src={pieceSrc(set.id, "wN")} alt="" />
                <img src={pieceSrc(set.id, "bN")} alt="" />
              </span>
              {set.label}
            </button>
          ))}
        </div>
        <p className="quiet">{pieceSetById(state.settings.pieceSet).note}</p>
        <label>
          <input type="checkbox" checked={state.settings.sound} onChange={(event) => update((current) => patchSettings(current, { sound: event.target.checked }))} /> Звуки
        </label>
        <label>
          <input type="checkbox" checked={state.settings.reduceMotion} onChange={(event) => update((current) => patchSettings(current, { reduceMotion: event.target.checked }))} /> Меньше анимации
        </label>
        <label>
          Громкость
          <input type="range" min={0} max={1} step={0.05} value={state.settings.volume} onChange={(event) => update((current) => patchSettings(current, { volume: Number(event.target.value) }))} />
        </label>
        <p className="quiet">
          Фигуры: классические cburnett — Colin M.L. Burnett, GPLv2+; Kiwen Suwi — neverRare, CC BY 4.0; Chessnut — Alexis Luengas, Apache 2.0.
          Звуки Lichess, AGPL-3.0. Доска chessground, GPL-3.0. Stockfish, GPL-3.0.
        </p>
      </section>
      <section className="panel form">
        <label>
          Имя на chess.com
          <input
            value={state.settings.username}
            placeholder="Bigbobiss"
            autoCapitalize="off"
            autoCorrect="off"
            onChange={(event) => update((current) => patchSettings(current, { username: event.target.value.trim() }))}
          />
        </label>
      </section>
      <section className="panel form">
        <h2>План на день</h2>
        <label>
          Задач в день
          <input
            type="number"
            min={5}
            max={100}
            inputMode="numeric"
            value={state.settings.dailyGoal}
            onChange={(event) => update((current) => patchSettings(current, { dailyGoal: Number(event.target.value) || 15 }))}
          />
        </label>
        {FIELDS.map((field) => (
          <label key={field.key}>
            {field.label}
            <input
              type="number"
              min={0}
              max={200}
              inputMode="numeric"
              value={state.settings.targets[field.key]}
              onChange={(event) => setTarget(field.key, event.target.value)}
            />
          </label>
        ))}
      </section>
      <section className="panel form">
        <h2>Токен Lichess</h2>
        <p className="quiet">
          Нужен только для базы дебютов с фильтром по рейтингу. Создай его на{" "}
          <a href="https://lichess.org/account/oauth/token" target="_blank" rel="noreferrer">странице токенов</a>
          , галочки прав можно не ставить. В резервную копию токен не попадает.
        </p>
        <label>
          Токен
          <input
            type={showToken ? "text" : "password"}
            value={state.settings.lichessToken}
            autoCapitalize="off"
            autoCorrect="off"
            onChange={(event) => update((current) => patchSettings(current, { lichessToken: event.target.value.trim() }))}
          />
        </label>
        <button type="button" className="btn ghost" onClick={() => setShowToken((value) => !value)}>
          {showToken ? "Скрыть" : "Показать"}
        </button>
      </section>
      <section className="panel form">
        <h2>Рейтинг задач</h2>
        <p className="quiet">Сейчас {state.settings.puzzleRating}. От него зависит, какие задачи попадаются.</p>
        <button type="button" className="btn secondary" onClick={() => update((current) => patchSettings(current, { puzzleRating: 700 }))}>
          Вернуть 700
        </button>
      </section>
      <section className="panel form">
        <h2>Копия данных</h2>
        <div className="action-row">
          <button
            type="button"
            className="btn secondary"
            onClick={() => {
              const blob = new Blob([exportState(state)], { type: "application/json" });
              const url = URL.createObjectURL(blob);
              const link = document.createElement("a");
              link.href = url;
              link.download = "egor-chess-backup.json";
              link.click();
              URL.revokeObjectURL(url);
            }}
          >
            Скачать
          </button>
          <label className="btn ghost file">
            Загрузить
            <input
              type="file"
              accept="application/json"
              onChange={async (event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                try {
                  const parsed = normalizeState(JSON.parse(await file.text()));
                  if (!parsed.settings.lichessToken) parsed.settings.lichessToken = state.settings.lichessToken;
                  replace(parsed);
                  toast("Данные загружены");
                } catch {
                  toast("Файл не подошёл");
                }
              }}
            />
          </label>
        </div>
        <button
          type="button"
          className="btn danger"
          onClick={() => {
            if (!armed) {
              setArmed(true);
              return;
            }
            const token = state.settings.lichessToken;
            const next = defaultState();
            next.settings.lichessToken = token;
            replace(next);
            setArmed(false);
            toast("План очищен");
          }}
        >
          {armed ? "Точно сбросить" : "Сбросить прогресс"}
        </button>
      </section>
    </main>
  );
}
