import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { useApp } from "../state";
import { authErrorText, loadConfig, requestReset, resendCode, resetPassword, verifyCode, type PublicConfig } from "../lib/account";

type Mode = "login" | "signup" | "reset" | "verify";

export function LoginPage() {
  const { user, signIn, signUp } = useApp();
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [config, setConfig] = useState<PublicConfig>({ google: false, telegram: false, devMail: true });

  useEffect(() => {
    void loadConfig().then(setConfig);
  }, []);

  if (user?.verified) return <Navigate to="/" replace />;
  const verifying = Boolean(user && user.verified === false) || mode === "verify";

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setNotice("");
    setBusy(true);
    try {
      if (verifying && mode !== "reset") {
        await verifyCode(code.trim());
        window.location.assign("/");
        return;
      }
      if (mode === "reset") {
        if (!code) {
          await requestReset(email.trim());
          setNotice(config.devMail ? "Код написан в чёрном окне программы." : "Код отправлен на почту. Он действует 10 минут.");
          setCode(" ");
          setCode("");
        } else {
          await resetPassword(email.trim(), code.trim(), password);
          setNotice("Пароль обновлён. Теперь войди.");
          setMode("login");
          setCode("");
        }
      } else if (mode === "login") {
        await signIn(email.trim(), password);
      } else {
        await signUp(email.trim(), password);
        setNotice(config.devMail ? "Код написан в чёрном окне программы." : "Код отправлен на почту. Он действует 10 минут.");
      }
    } catch (reason) {
      setError(authErrorText(reason));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page">
      <section className="panel form">
        <h1>{verifying ? "Код из почты" : mode === "signup" ? "Регистрация" : mode === "reset" ? "Новый пароль" : "Вход"}</h1>
        <p className="quiet">Без входа тренировка остаётся в этом браузере. Синхронизация включается после кода из 6 цифр.</p>
        <form className="form" onSubmit={submit}>
          {!verifying && (
            <label>
              Почта
              <input type="email" autoComplete="email" value={email} required onChange={(event) => setEmail(event.target.value)} />
            </label>
          )}
          {(mode !== "reset" || code !== "") && !verifying && (
            <label>
              Пароль
              <input type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} required={mode !== "reset"} onChange={(event) => setPassword(event.target.value)} />
            </label>
          )}
          {(verifying || (mode === "reset" && notice)) && (
            <label>
              Код
              <input inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(event) => setCode(event.target.value)} />
            </label>
          )}
          {mode === "reset" && notice && (
            <label>
              Новый пароль
              <input type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} />
            </label>
          )}
          {error && <p className="quiet warn">{error}</p>}
          {notice && <p className="quiet">{notice}</p>}
          <button type="submit" className="btn" disabled={busy}>
            {busy ? "Секунду…" : verifying ? "Подтвердить" : mode === "signup" ? "Создать аккаунт" : mode === "reset" ? "Дальше" : "Войти"}
          </button>
        </form>
        {verifying && (
          <button type="button" className="btn ghost" onClick={() => void resendCode().then(() => setNotice("Если минута прошла, новый код отправлен.")).catch((reason) => setError(authErrorText(reason)))}>
            Прислать код ещё раз
          </button>
        )}
        {config.google && !verifying && (
          <a className="btn secondary" href="/api/auth/google">Войти через Google</a>
        )}
        <div className="auth-links">
          {mode !== "signup" && !verifying && <button type="button" className="btn ghost" onClick={() => setMode("signup")}>Регистрация</button>}
          {mode !== "login" && <button type="button" className="btn ghost" onClick={() => { setMode("login"); setNotice(""); }}>Уже есть аккаунт</button>}
          {mode === "login" && <button type="button" className="btn ghost" onClick={() => { setMode("reset"); setNotice(""); setCode(""); }}>Забыл пароль</button>}
        </div>
        <p className="quiet"><Link to="/">Вернуться к тренировке</Link></p>
      </section>
    </main>
  );
}
