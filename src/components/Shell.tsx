import { useEffect, useState } from "react";
import { subscribeFocus, type FocusProgress } from "../lib/focusjob";
import { NavLink, useLocation } from "react-router-dom";
import { useApp } from "../state";
import { currentStreak, displayName } from "../lib/plan";
import { suggestLesson } from "../lib/lessons";
import { plural } from "../lib/dates";
import { subscribeToast } from "../toast";
import { soundPrefs } from "../lib/sounds";
import { Icon } from "./Icons";
import { loadVersion } from "../lib/version";

const MAIN = [
  { to: "/", label: "Сегодня", icon: "home" as const, end: true },
  { to: "/puzzles", label: "Задачи", icon: "puzzle" as const, end: false },
  { to: "/rush", label: "Раш", icon: "timer" as const, end: false },
  { to: "/openings", label: "Дебюты", icon: "book" as const, end: false },
];

const MORE = [
  { to: "/mates", label: "Маты" },
  { to: "/games", label: "Партии" },
  { to: "/lessons", label: "Уроки" },
  { to: "/rating", label: "Рейтинг" },
  { to: "/settings", label: "Настройки" },
  { to: "/focus", label: "Слабые места" },
  { to: "/endgame", label: "Окончания" },
  { to: "/vision", label: "Зрение" },
  { to: "/progress", label: "Прогресс" },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const { state, today, user } = useApp();
  const location = useLocation();
  const [more, setMore] = useState(false);
  const [message, setMessage] = useState("");
  const [job, setJob] = useState<FocusProgress>({ running: false, done: 0, total: 0, label: "" });
  const [appVersion, setAppVersion] = useState("");
  const [updateReady, setUpdateReady] = useState(false);
  const moreLinks = [...MORE, user ? { to: "/profile", label: "Профиль" } : { to: "/login", label: "Войти" }];
  const lesson = suggestLesson(state, today);
  const streak = currentStreak(state.days, today, state.settings.targets, lesson.lesson);
  const moreActive = moreLinks.some((item) => location.pathname.startsWith(item.to));
  soundPrefs.enabled = state.settings.sound;
  soundPrefs.volume = state.settings.volume;

  useEffect(() => subscribeFocus(setJob), []);

  useEffect(() => {
    let stop = false;
    const pull = () => {
      void loadVersion().then((info) => {
        if (stop || !info) return;
        setAppVersion(info.version);
        setUpdateReady(info.updateReady);
      });
    };
    pull();
    const timer = window.setInterval(pull, 15000);
    return () => {
      stop = true;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = state.settings.appearance;
  }, [state.settings.appearance]);

  useEffect(() => {
    setMore(false);
    window.scrollTo(0, 0);
  }, [location.pathname]);

  useEffect(() => {
    document.body.style.overflow = more ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [more]);

  useEffect(() => {
    let timer = 0;
    const unsubscribe = subscribeToast((text) => {
      setMessage(text);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setMessage(""), 2200);
    });
    return () => {
      unsubscribe();
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!more) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMore(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [more]);

  const streakText = streak > 0 ? `${streak} ${plural(streak, "день", "дня", "дней")}` : "нет серии";

  return (
    <div className="shell">
      <a className="skip-link" href="#content">К содержанию</a>
      <aside className="sidebar">
        <div className="brand">
          <img src="/favicon.svg" alt="" width="40" height="40" />
          <div>
            <strong>Тренировка</strong>
            <span>{displayName(state.settings.username)}</span>
          </div>
        </div>
        <nav className="side-nav">
          {MAIN.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => (isActive ? "active" : "")}>
              <Icon name={item.icon} />
              {item.label}
            </NavLink>
          ))}
          {moreLinks.map((item) => (
            <NavLink key={item.to} to={item.to} className={({ isActive }) => (isActive ? "active" : "")}>
              {item.label}
            </NavLink>
          ))}
        </nav>
        <p className="side-streak">Серия · {streakText}</p>
        {appVersion && <p className="side-version">Версия {appVersion}</p>}
      </aside>
      <div className="workspace">
        <header className="mobile-bar">
          <img src="/favicon.svg" alt="" width="32" height="32" />
          <strong>Тренировка</strong>
          <span className="pill">{streakText}</span>
          {appVersion && <span className="app-version">Версия {appVersion}</span>}
        </header>
        {updateReady && <div className="update-banner" role="status">Доступно обновление — перезапусти программу</div>}
        {job.running && (
          <div className="job-bar" role="status">
            <span style={{ width: `${job.total ? Math.round((job.done / job.total) * 100) : 0}%` }} />
            <small>{job.label}: {job.done} из {job.total}</small>
          </div>
        )}
        <div id="content">{children}</div>
      </div>
      <nav className="tabbar">
        {MAIN.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => (isActive ? "active" : "")}>
            <Icon name={item.icon} />
            <span>{item.label}</span>
          </NavLink>
        ))}
        <button type="button" className={moreActive ? "active" : ""} onClick={() => setMore(true)} aria-haspopup="dialog">
          <Icon name="more" />
          <span>Ещё</span>
        </button>
      </nav>
      {more && (
        <div className="sheet-back" onClick={() => setMore(false)}>
          <div className="sheet" role="dialog" aria-label="Разделы" onClick={(event) => event.stopPropagation()}>
            <div className="sheet-handle" />
            {moreLinks.map((item) => (
              <NavLink key={item.to} to={item.to} className={({ isActive }) => (isActive ? "active" : "")}>
                {item.label}
              </NavLink>
            ))}
          </div>
        </div>
      )}
      {message && <div className="toast" role="status">{message}</div>}
    </div>
  );
}
