import { useState } from "react";
import { Chess } from "chess.js";
import { Board } from "../components/Board";
import { ENDGAME_GROUPS, ENDGAME_LEVELS, ENDGAMES, type EndgameDrill, type EndgameGroup, type EndgameLevel } from "../lib/endgame";
import { getEngine } from "../lib/engine";
import { playUci } from "../lib/notation";
import { ExplainCard } from "../components/ExplainCard";

export function EndgamePage() {
  const [group, setGroup] = useState<"all" | EndgameGroup>("all");
  const [level, setLevel] = useState<"all" | EndgameLevel>("all");
  const [drill, setDrill] = useState<EndgameDrill>(ENDGAMES[0]);
  const [fen, setFen] = useState(ENDGAMES[0].fen);
  const [note, setNote] = useState(ENDGAMES[0].hint);
  const shown = ENDGAMES.filter((item) => (group === "all" || item.group === group) && (level === "all" || item.level === level));

  function choose(next: EndgameDrill) {
    setDrill(next);
    setFen(next.fen);
    setNote(next.hint);
  }

  function filterGroup(next: "all" | EndgameGroup) {
    setGroup(next);
    const list = ENDGAMES.filter((item) => (next === "all" || item.group === next) && (level === "all" || item.level === level));
    if (!list.some((item) => item.id === drill.id) && list[0]) choose(list[0]);
  }

  function filterLevel(next: "all" | EndgameLevel) {
    setLevel(next);
    const list = ENDGAMES.filter((item) => (group === "all" || item.group === group) && (next === "all" || item.level === next));
    if (!list.some((item) => item.id === drill.id) && list[0]) choose(list[0]);
  }

  async function onMove(from: string, to: string, promotion?: string) {
    const chess = new Chess(fen);
    try {
      chess.move({ from, to, promotion });
    } catch {
      return false;
    }
    if (chess.isCheckmate()) {
      setFen(chess.fen());
      setNote("Мат. Так и надо.");
      return true;
    }
    setFen(chess.fen());
    try {
      const engine = await getEngine();
      const info = await engine.search(chess.fen(), { movetime: 180 });
      if (info.bestmove && info.bestmove !== "(none)") playUci(chess, info.bestmove);
      setFen(chess.fen());
      setNote(chess.isCheckmate() ? "Тебя поставили мат. Попробуй ещё раз." : drill.hint);
    } catch {
      setNote("Движок не ответил. Ход белых принят.");
    }
    return true;
  }

  return (
    <main className="board-layout">
      <div className="board-stage">
        <Board
          fen={fen}
          orientation="white"
          onMove={(from, to, promotion) => {
            const chess = new Chess(fen);
            try {
              chess.move({ from, to, promotion });
            } catch {
              return false;
            }
            void onMove(from, to, promotion);
            return true;
          }}
        />
      </div>
      <aside className="board-side">
        <h1>Окончания</h1>
        <div className="chips" role="group" aria-label="Фигуры">
          {ENDGAME_GROUPS.map((item) => (
            <button key={item.id} type="button" className={item.id === group ? "active" : ""} onClick={() => filterGroup(item.id)}>{item.label}</button>
          ))}
        </div>
        <div className="chips" role="group" aria-label="Сложность">
          {ENDGAME_LEVELS.map((item) => (
            <button key={item.id} type="button" className={item.id === level ? "active" : ""} onClick={() => filterLevel(item.id)}>{item.label}</button>
          ))}
        </div>
        <div className="chips">
          {shown.map((item) => (
            <button key={item.id} type="button" className={item.id === drill.id ? "active" : ""} onClick={() => choose(item)}>{item.title}</button>
          ))}
        </div>
        <ExplainCard kind={drill.level === "hard" ? "plan" : "idea"} title={drill.title} text={note} />
        <button type="button" className="btn ghost" onClick={() => choose(drill)}>Сначала</button>
        <p className="quiet">Компьютер отвечает коротким поиском. Ты играешь белыми.</p>
      </aside>
    </main>
  );
}
