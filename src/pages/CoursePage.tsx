import { useMemo, useState } from "react";
import { Chess } from "chess.js";
import { useApp } from "../state";
import { Board } from "../components/Board";
import { ITALIAN, type CourseLine } from "../openings/italian";
import { sanToRu } from "../lib/notation";

export function CoursePage() {
  const { state, update } = useApp();
  const [lineId, setLineId] = useState(ITALIAN.lines[0].id);
  const [ply, setPly] = useState(0);
  const [wrong, setWrong] = useState("");
  const line = ITALIAN.lines.find((item) => item.id === lineId) ?? ITALIAN.lines[0];
  const fen = useMemo(() => fenAt(line, ply), [line, ply]);
  const move = line.moves[ply];
  const done = state.course.practiced.includes(line.id);

  function restart(next = lineId) {
    setLineId(next);
    setPly(0);
    setWrong("");
  }

  function onMove(from: string, to: string, promotion?: string) {
    if (!move || move.actor !== "you") return false;
    const chess = new Chess(fen);
    let played;
    try {
      played = chess.move({ from, to, promotion });
    } catch {
      return false;
    }
    if (played.san !== move.san) {
      setWrong(`Нужен ход ${sanToRu(move.san)}. ${move.say}`);
      return false;
    }
    setWrong("");
    advance(line, ply);
    return true;
  }

  function advance(current: CourseLine, at: number) {
    const next = at + 1;
    if (next >= current.moves.length) {
      if (current.practice) {
        update((app) => ({ ...app, course: { practiced: [...new Set([...app.course.practiced, current.id])] } }));
      }
      setPly(next);
      return;
    }
    setPly(next);
    if (current.moves[next].actor === "opp") {
      window.setTimeout(() => advance(current, next), 400);
    }
  }

  return (
    <main className="board-layout">
      <div className="board-stage">
        <Board fen={fen} orientation="white" interactive={Boolean(move && move.actor === "you")} onMove={onMove} />
      </div>
      <aside className="board-side">
        <h1>{ITALIAN.title}</h1>
        {ITALIAN.intro.map((text) => <p key={text} className="quiet">{text}</p>)}
        <div className="chips">
          {ITALIAN.lines.map((item) => (
            <button key={item.id} type="button" className={item.id === line.id ? "active" : ""} onClick={() => restart(item.id)}>{item.title}</button>
          ))}
        </div>
        <h2>{line.title}</h2>
        <p>{line.blurb}</p>
        {move ? <p className="lede">{move.actor === "you" ? "Твой ход." : "Ход чёрных."} {move.say}</p> : <p className="lede">Линия пройдена.{done ? " Засчитано." : ""}</p>}
        {wrong && <p className="quiet warn">{wrong}</p>}
        {move?.actor === "opp" && <button type="button" className="btn" onClick={() => advance(line, ply)}>Показать ответ чёрных</button>}
      </aside>
    </main>
  );
}

function fenAt(line: CourseLine, ply: number): string {
  const chess = new Chess();
  for (const move of line.moves.slice(0, ply)) chess.move(move.san);
  return chess.fen();
}
