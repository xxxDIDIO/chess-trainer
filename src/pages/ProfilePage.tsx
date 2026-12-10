import { useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useApp } from "../state";
import { patchSettings } from "../lib/actions";
import { authErrorText, changePassword } from "../lib/account";

export function ProfilePage() {
  const { state, user, update, signOut } = useApp();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  if (!user) return <Navigate to="/login" replace />;

  async function onPassword(event: FormEvent) {
    event.preventDefault();
    setNote("");
    setError("");
    if (password.length < 6) {
      setError("Пароль — минимум 6 символов.");
      return;
    }
    try {
      await changePassword(password);
      setPassword("");
      setNote("Пароль обновлён.");
    } catch (reason) {
      setError(authErrorText(reason));
    }
  }

  return (
    <main className="page">
      <section className="panel form">
        <h1>Профиль</h1>
        <p className="quiet">{user.email}</p>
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
        <label>
          Имя на Lichess
          <input
            value={state.settings.lichessUsername}
            autoCapitalize="off"
            autoCorrect="off"
            onChange={(event) => update((current) => patchSettings(current, { lichessUsername: event.target.value.trim() }))}
          />
        </label>
        <p className="quiet">После входа прогресс с этого браузера сливается с аккаунтом. Другой телефон увидит его, пока на компьютере открыто чёрное окно.</p>
        <button
          type="button"
          className="btn secondary"
          onClick={() => {
            void signOut().then(() => navigate("/"));
          }}
        >
          Выйти
        </button>
      </section>
      <section className="panel form">
        <h2>Новый пароль</h2>
        <form className="form" onSubmit={onPassword}>
          <label>
            Пароль
            <input type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} />
          </label>
          {error && <p className="quiet warn">{error}</p>}
          {note && <p className="quiet">{note}</p>}
          <button type="submit" className="btn">Сохранить пароль</button>
        </form>
      </section>
    </main>
  );
}
