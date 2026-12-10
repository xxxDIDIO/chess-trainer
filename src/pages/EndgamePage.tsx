import { useState } from "react";
import { Chess } from "chess.js";
import { Board } from "../components/Board";
import { ENDGAMES, type EndgameDrill } from "../lib/endgame";
import { getEngine } from "../lib/engine";
import { playUci } from "../lib/notation";

export function EndgamePage() {
  const [drill, setDrill] = useState<EndgameDrill>(ENDGAMES[0]);
  const [fen, setFen] = useState(ENDGAMES[0].fen);
  const [note, setNote] = useState(ENDGAMES[0].hint);

  function choose(next: EndgameDrill) {
    setDrill(next);
    setFen(next.fen);
    setNote(next.hint);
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
        <div className="chips">
          {ENDGAMES.map((item) => (
            <button key={item.id} type="button" className={item.id === drill.id ? "active" : ""} onClick={() => choose(item)}>{item.title}</button>
          ))}
        </div>
        <p>{note}</p>
        <button type="button" className="btn ghost" onClick={() => choose(drill)}>Сначала</button>
        <p className="quiet">Компьютер отвечает коротким поиском.</p>
      </aside>
    </main>
  );
}
