import { Navigate, useNavigate } from "react-router-dom";
import { useApp } from "../state";
import { patchSettings } from "../lib/actions";

export function ProfilePage() {
  const { state, user, update, signOut } = useApp();
  const navigate = useNavigate();
  if (!user) return <Navigate to="/login" replace />;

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
        <p className="quiet">После входа прогресс с этого телефона сливается с аккаунтом и открывается на другом устройстве.</p>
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
    </main>
  );
}
