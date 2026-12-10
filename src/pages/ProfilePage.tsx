import { useEffect, useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useApp } from "../state";
import { patchSettings } from "../lib/actions";
import {
  authErrorText,
  changePassword,
  confirmEmailChange,
  deleteAccount,
  loadConfig,
  loadSessions,
  logoutAll,
  requestEmailChange,
  saveProfile,
  telegramPin,
} from "../lib/account";
import { loadVersion } from "../lib/version";

const PRESETS = [
  ["preset:king", "Король"],
  ["preset:queen", "Ферзь"],
  ["preset:knight", "Конь"],
  ["preset:rook", "Ладья"],
];

export function ProfilePage() {
  const { state, user, update, signOut, patchUser } = useApp();
  const navigate = useNavigate();
  const [nickname, setNickname] = useState(user?.nickname ?? "");
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sessions, setSessions] = useState<{ id: string; created: string; device?: string; current: boolean }[]>([]);
  const [telegram, setTelegram] = useState(false);
  const [pin, setPin] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [appVersion, setAppVersion] = useState("");

  useEffect(() => {
    void loadSessions().then(setSessions);
    void loadConfig().then((config) => setTelegram(config.telegram));
    void loadVersion().then((info) => setAppVersion(info?.version ?? ""));
  }, []);

  if (!user) return <Navigate to="/login" replace />;

  async function run(action: () => Promise<void>) {
    setError("");
    setNote("");
    try {
      await action();
    } catch (reason) {
      setError(authErrorText(reason));
    }
  }

  return (
    <main className="page">
      <section className="panel form">
        <h1>Профиль</h1>
        <p className="quiet">{user.email}{user.verified ? "" : " · почта ещё не подтверждена"}</p>
        {appVersion && <p className="quiet">Версия программы: {appVersion}</p>}
        <label>
          Имя на сайте
          <input value={nickname} onChange={(event) => setNickname(event.target.value)} />
        </label>
        <div className="auth-links">
          {PRESETS.map(([id, label]) => (
            <button key={id} type="button" className="btn ghost" onClick={() => void run(async () => patchUser(await saveProfile(nickname, id)))}>{label}</button>
          ))}
        </div>
        <label>
          Своя картинка, до 80 КБ
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              if (file.size > 80_000) {
                setError("Картинка больше 80 КБ.");
                return;
              }
              const reader = new FileReader();
              reader.onload = () => {
                const avatar = String(reader.result ?? "");
                void run(async () => patchUser(await saveProfile(nickname, avatar)));
              };
              reader.readAsDataURL(file);
            }}
          />
        </label>
        {user.avatar?.startsWith("data:image") && <img className="avatar" src={user.avatar} alt="" />}
        <label>
          Имя на chess.com
          <input value={state.settings.username} placeholder="Bigbobiss" autoCapitalize="off" onChange={(event) => update((current) => patchSettings(current, { username: event.target.value.trim() }))} />
        </label>
        <label>
          Имя на Lichess
          <input value={state.settings.lichessUsername} autoCapitalize="off" onChange={(event) => update((current) => patchSettings(current, { lichessUsername: event.target.value.trim() }))} />
        </label>
        <button type="button" className="btn" onClick={() => void run(async () => patchUser(await saveProfile(nickname, user.avatar ?? "")))}>Сохранить имя</button>
        {error && <p className="quiet warn">{error}</p>}
        {note && <p className="quiet">{note}</p>}
      </section>
      <section className="panel form">
        <h2>Сеансы</h2>
        <ul className="plain-list">
          {sessions.map((session) => (
            <li key={session.id}><span>{session.current ? "Это устройство" : "Другое устройство"}</span><span className="quiet">{session.device || "браузер"}</span></li>
          ))}
        </ul>
        <button type="button" className="btn secondary" onClick={() => void run(async () => { await logoutAll(); navigate("/"); })}>Выйти со всех устройств</button>
        <button type="button" className="btn ghost" onClick={() => void signOut().then(() => navigate("/"))}>Выйти здесь</button>
      </section>
      <section className="panel form">
        <h2>Новый пароль</h2>
        <form className="form" onSubmit={(event: FormEvent) => { event.preventDefault(); void run(async () => { await changePassword(password); setPassword(""); setNote("Пароль обновлён."); }); }}>
          <input type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} />
          <button className="btn" type="submit">Сохранить пароль</button>
        </form>
      </section>
      <section className="panel form">
        <h2>Новая почта</h2>
        <form className="form" onSubmit={(event: FormEvent) => { event.preventDefault(); void run(async () => { if (!code) { await requestEmailChange(email.trim()); setNote("Код ушёл на новую почту. Если почта не настроена, смотри чёрное окно."); } else { patchUser(await confirmEmailChange(code.trim())); setNote("Почта обновлена."); } }); }}>
          <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="новая почта" />
          <input value={code} onChange={(event) => setCode(event.target.value)} placeholder="код" />
          <button className="btn" type="submit">{code ? "Подтвердить почту" : "Прислать код"}</button>
        </form>
      </section>
      {telegram && (
        <section className="panel form">
          <h2>Telegram</h2>
          <button type="button" className="btn secondary" onClick={() => void run(async () => setPin(await telegramPin()))}>Получить код</button>
          {pin && <p>Напиши боту: /start {pin}</p>}
        </section>
      )}
      <section className="panel form">
        <h2>Данные</h2>
        <a className="btn secondary" href="/api/account/export">Скачать JSON</a>
        <button type="button" className="btn ghost" onClick={() => void run(async () => { const answer = window.prompt("Чтобы удалить аккаунт, введи пароль") ?? ""; if (!answer) return; await deleteAccount(answer); navigate("/"); })}>Удалить аккаунт</button>
      </section>
    </main>
  );
}
