import { useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { useApp } from "../state";
import { authErrorText, sendPasswordReset, setNewPassword } from "../lib/account";

type Mode = "login" | "signup" | "reset" | "password";

export function LoginPage() {
  const { user, signIn, signUp } = useApp();
  const [mode, setMode] = useState<Mode>(() => (sessionStorage.getItem("egor-set-password") === "1" ? "password" : "login"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  if (user && mode !== "password") return <Navigate to="/" replace />;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (mode !== "reset" && password.length < 6) {
      setError("Пароль — минимум 6 символов.");
      return;
    }
    setBusy(true);
    try {
      if (mode === "login") {
        await signIn(email.trim(), password);
      } else if (mode === "signup") {
        const result = await signUp(email.trim(), password);
        if (!result.active) {
          setNotice("Письмо ушло на почту. Открой его, подтверди адрес и потом войди.");
          setMode("login");
          setPassword("");
        }
      } else if (mode === "reset") {
        await sendPasswordReset(email.trim());
        setNotice("Если такой адрес есть, письмо для нового пароля уже отправлено.");
      } else {
        await setNewPassword(password);
        setMode("login");
        setNotice("Пароль обновлён.");
        setPassword("");
      }
    } catch (reason) {
      setError(authErrorText(reason));
    } finally {
      setBusy(false);
    }
  }

  const title = mode === "signup" ? "Регистрация" : mode === "reset" ? "Новый пароль" : mode === "password" ? "Задай пароль" : "Вход";

  return (
    <main className="page">
      <section className="panel form">
        <h1>{title}</h1>
        <p className="quiet">Без входа тренировка остаётся на этом телефоне. С аккаунтом прогресс подхватывается и на другом.</p>
        <form className="form" onSubmit={submit}>
          {mode !== "password" && (
            <label>
              Почта
              <input type="email" autoComplete="email" value={email} required onChange={(event) => setEmail(event.target.value)} />
            </label>
          )}
          {mode !== "reset" && (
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
          )}
          {error && <p className="quiet warn">{error}</p>}
          {notice && <p className="quiet">{notice}</p>}
          <button type="submit" className="btn" disabled={busy}>
            {busy ? "Секунду…" : mode === "signup" ? "Создать аккаунт" : mode === "reset" ? "Прислать письмо" : mode === "password" ? "Сохранить пароль" : "Войти"}
          </button>
        </form>
        <div className="auth-links">
          {mode !== "login" && (
            <button type="button" className="btn ghost" onClick={() => setMode("login")}>
              Уже есть аккаунт
            </button>
          )}
          {mode !== "signup" && mode !== "password" && (
            <button type="button" className="btn ghost" onClick={() => setMode("signup")}>
              Регистрация
            </button>
          )}
          {mode === "login" && (
            <button type="button" className="btn ghost" onClick={() => setMode("reset")}>
              Забыл пароль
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
