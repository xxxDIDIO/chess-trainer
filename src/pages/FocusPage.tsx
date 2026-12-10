import { useState } from "react";
import { Link } from "react-router-dom";
import { useApp } from "../state";
import { analyzeGames, sideFromName, type SpotGame } from "../lib/weakspots";
import { dateKey } from "../lib/dates";

export function FocusPage() {
  const { update } = useApp();
  const [text, setText] = useState("");
  const [lines, setLines] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    setError("");
    try {
      const name = text.trim().replace(/\/$/, "").split("/").pop() ?? "";
      const lichess = text.includes("lichess.org");
      const response = await fetch(`/api/games/${lichess ? "lichess" : "chesscom"}?user=${encodeURIComponent(name)}`);
      if (!response.ok) throw new Error("Не удалось скачать партии");
      const raw = await response.json() as { white: string; black: string; moves: string[]; winner?: string; opening?: string }[];
      const games: SpotGame[] = raw.map((game) => ({ ...game, you: sideFromName(game.white, game.black, name) }));
      const report = analyzeGames(games);
      setLines(report.lines);
      update((state) => ({ ...state, focusReport: { at: dateKey(), name, lines: report.lines, themes: report.themes, games: report.games } }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Не получилось");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page">
      <h1>Слабые места</h1>
      <p className="quiet">Вставь имя или ссылку на профиль chess.com или Lichess. Разберём последние партии.</p>
      <section className="panel form">
        <input value={text} placeholder="https://www.chess.com/member/Bigbobiss" onChange={(event) => setText(event.target.value)} />
        <button type="button" className="btn" disabled={busy} onClick={() => void run()}>{busy ? "Смотрю партии…" : "Разобрать"}</button>
        {error && <p className="quiet warn">{error}</p>}
        {lines.map((line) => <p key={line}>{line}</p>)}
        {lines.length > 0 && <Link className="btn" to="/puzzles?mode=themed">Задачи на эти темы</Link>}
      </section>
    </main>
  );
}
