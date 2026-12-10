import { useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { useApp } from "../state";
import { authErrorText } from "../lib/account";

type Mode = "login" | "signup";

export function LoginPage() {
  const { user, signIn, signUp } = useApp();
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (password.length < 6) {
      setError("Пароль — минимум 6 символов.");
      return;
    }
    setBusy(true);
    try {
      if (mode === "login") await signIn(email.trim(), password);
      else await signUp(email.trim(), password);
    } catch (reason) {
      setError(authErrorText(reason));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page">
      <section className="panel form">
        <h1>{mode === "signup" ? "Регистрация" : "Вход"}</h1>
        <p className="quiet">Без входа тренировка остаётся в этом браузере. С аккаунтом прогресс общий, пока на компьютере открыто чёрное окно.</p>
        <form className="form" onSubmit={submit}>
          <label>
            Почта
            <input type="email" autoComplete="email" value={email} required onChange={(event) => setEmail(event.target.value)} />
          </label>
          <label>
            Пароль
            <input
              type="password"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              value={password}
              required
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          {error && <p className="quiet warn">{error}</p>}
          <button type="submit" className="btn" disabled={busy}>
            {busy ? "Секунду…" : mode === "signup" ? "Создать аккаунт" : "Войти"}
          </button>
        </form>
        <p className="quiet">Письмо для сброса пароля не отправляется. Запомни пароль. Поменять его можно в профиле после входа.</p>
        <div className="auth-links">
          {mode === "login" ? (
            <button type="button" className="btn ghost" onClick={() => setMode("signup")}>
              Регистрация
            </button>
          ) : (
            <button type="button" className="btn ghost" onClick={() => setMode("login")}>
              Уже есть аккаунт
            </button>
          )}
        </div>
        <p className="quiet">
          <Link to="/">Вернуться к тренировке</Link>
        </p>
      </section>
    </main>
  );
}
