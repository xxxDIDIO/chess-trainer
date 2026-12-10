import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Chess } from "chess.js";
import { useApp } from "../state";
import { Board } from "../components/Board";
import { explainMove } from "../lib/deepfocus";
import { MARK_LABEL } from "../lib/analysis";
import { applyMove, sanToRu } from "../lib/notation";
import { ExplainCard } from "../components/ExplainCard";

export function FocusReviewPage() {
  const { state } = useApp();
  const [params] = useSearchParams();
  const game = state.focusGames[params.get("id") ?? ""];
  const [ply, setPly] = useState(0);
  const fen = useMemo(() => {
    if (!game) return "";
    const chess = new Chess();
    for (const san of game.sans.slice(0, ply)) {
      try {
        if (!applyMove(chess, san)) break;
      } catch {
        break;
      }
    }
    return chess.fen();
  }, [game, ply]);
  if (!game) {
    return <main className="page"><p>Эта партия ещё не разобрана.</p><Link to="/focus">К слабым местам</Link></main>;
  }
  const marked = game.moves.find((move) => move.ply === ply - 1) ?? game.moves.find((move) => move.ply === ply);
  const showBest = marked && marked.best.length >= 4 && marked.uci.slice(0, 4) !== marked.best.slice(0, 4);
  const best = showBest ? { from: marked.best.slice(0, 2), to: marked.best.slice(2, 4) } : null;
  return (
    <main className="board-layout">
      <div className="board-stage">
        <Board fen={fen} orientation={game.you === "w" ? "white" : "black"} interactive={false} hint={best} arrows={best ? [best] : []} />
      </div>
      <aside className="board-side">
        <p className="eyebrow"><Link to="/focus">Слабые места</Link></p>
        <h1>{game.opening}</h1>
        <p>Точность {game.accuracy}%. {game.you === "w" ? "Белые" : "Чёрные"}.</p>
        <div className="play-actions">
          <button type="button" className="btn ghost" onClick={() => setPly((value) => Math.max(0, value - 1))}>Назад</button>
          <button type="button" className="btn ghost" onClick={() => setPly((value) => Math.min(game.sans.length, value + 1))}>Вперёд</button>
        </div>
        <ul className="plain-list">
          {game.moves.map((move) => (
            <li key={move.ply}>
              <button type="button" onClick={() => setPly(move.ply + 1)}>
                {move.san} · {MARK_LABEL[move.mark]} · {move.accuracy}%
              </button>
            </li>
          ))}
        </ul>
        {marked && <ExplainCard kind="mistake" title="Почему этот ход" text={explainMove(marked.tags, sanOf(marked.fen, marked.best))} moves={[sanOf(marked.fen, marked.best)]} />}
      </aside>
    </main>
  );
}

function sanOf(fen: string, uci: string): string {
  if (uci.length < 4) return uci;
  try {
    const chess = new Chess(fen);
    const move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    return move ? sanToRu(move.san) : uci;
  } catch {
    return uci;
  }
}
