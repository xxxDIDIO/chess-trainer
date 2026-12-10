import { useEffect, useState, type ReactNode } from "react";
import { Chess } from "chess.js";
import { Board } from "../components/Board";
import { ExplainStack } from "../components/ExplainCard";
import type { CourseLine, OpeningCourse } from "../openings/italian";
import { bookReply, explainPosition, type ExplainNote } from "../lib/explore";
import type { CompletionAction } from "../lib/coursestart";
import { getEngine } from "../lib/engine";
import { sanOfUci, sanToRu } from "../lib/notation";

type Node = { fen: string; san: string };

export function OpeningExplore({
  course,
  line,
  menu,
  actions,
  ideas,
  onAction,
}: {
  course: OpeningCourse;
  line: CourseLine;
  menu: ReactNode;
  actions: CompletionAction[];
  ideas: string[];
  onAction: (action: CompletionAction) => void;
}) {
  const [nodes, setNodes] = useState<Node[]>(() => mainLine(line));
  const [cursor, setCursor] = useState(0);
  const [notes, setNotes] = useState<ExplainNote[]>([]);
  const [arrowSan, setArrowSan] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fen = nodes[cursor]?.fen ?? new Chess().fen();
  const turn = fen.split(" ")[1];
  const opponent = course.color === "w" ? "b" : "w";
  const oppTurn = turn === opponent;
  const orientation = course.color === "b" ? "black" : "white";
  const arrow = arrowSan ? squares(fen, arrowSan) : null;

  useEffect(() => {
    setNodes(mainLine(line));
    setCursor(0);
  }, [line]);

  useEffect(() => {
    let cancel = false;
    const book = bookReply(course, fen);
    if (oppTurn) {
      setArrowSan(null);
      setBusy(false);
      setNotes([{
        kind: "plan",
        title: "Ход соперника",
        text: nodes[cursor]?.san
          ? "Ответ уже на доске. Поставь следующий ход соперника: любой, который разрешают правила."
          : "Поставь любой правильный ход соперника. Потом появится стрелка и объяснение, почему так отвечать.",
        moves: [],
      }]);
      return;
    }
    const previous = cursor > 0 ? nodes[cursor - 1] : null;
    let playedCheck = false;
    let playedCapture = false;
    if (previous && nodes[cursor]?.san) {
      try {
        const back = new Chess(previous.fen);
        const move = back.move(nodes[cursor].san);
        playedCheck = Boolean(move.san.includes("+") || move.san.includes("#"));
        playedCapture = Boolean(move.captured);
      } catch {
        playedCheck = false;
      }
    }
    setBusy(true);
    setArrowSan(book?.san ?? null);
    void (async () => {
      let engineSan: string | null = null;
      try {
        const engine = await getEngine();
        const result = await engine.search(fen, { movetime: 420 });
        engineSan = sanOfUci(fen, result.bestmove);
      } catch {
        engineSan = null;
      }
      if (cancel) return;
      setArrowSan(engineSan || book?.san || null);
      setNotes(explainPosition({
        playedSan: nodes[cursor]?.san || null,
        playedCheck,
        playedCapture,
        book,
        engineSan,
      }));
      setBusy(false);
    })();
    return () => {
      cancel = true;
    };
  }, [course, fen, oppTurn, cursor, nodes]);

  function pushMove(san: string) {
    const chess = new Chess(fen);
    const played = chess.move(san);
    if (!played) return false;
    const next = { fen: chess.fen(), san: played.san };
    const following = nodes[cursor + 1];
    if (following && following.san === played.san) {
      setCursor(cursor + 1);
      return true;
    }
    setNodes([...nodes.slice(0, cursor + 1), next]);
    setCursor(cursor + 1);
    return true;
  }

  function onMove(from: string, to: string, promotion?: string) {
    const chess = new Chess(fen);
    let played;
    try {
      played = chess.move({ from, to, promotion });
    } catch {
      return false;
    }
    if (!oppTurn && played.san !== arrowSan) return false;
    return pushMove(played.san);
  }

  return (
    <main className="board-layout" data-lesson="1" data-mode="explore">
      <div className="board-stage" data-fen={fen} data-orientation={orientation}>
        <Board fen={fen} orientation={orientation} interactive hint={arrow} onMove={onMove} />
      </div>
      <aside className="board-side">
        {menu}
        <h2>Ход соперника</h2>
        <p><strong>Ход {Math.min(cursor + 1, Math.max(line.moves.length, 1))} из {line.moves.length}</strong></p>
        <p>{oppTurn ? "Поставь любой ход соперника." : busy ? "Думаю над ответом…" : "Стрелка — лучший ответ за тебя."}</p>
        <ol className="move-list">
          {nodes.slice(1).map((node, index) => (
            <li key={`${node.san}-${index}`}>
              <button type="button" className={index + 1 === cursor ? "active" : ""} onClick={() => setCursor(index + 1)}>{sanToRu(node.san)}</button>
            </li>
          ))}
        </ol>
        <div className="action-row">
          <button type="button" className="btn secondary" onClick={() => setCursor((value) => Math.max(0, value - 1))}>Назад</button>
          <button type="button" className="btn secondary" onClick={() => setCursor((value) => Math.min(nodes.length - 1, value + 1))}>Вперёд</button>
          <button type="button" className="btn ghost" onClick={() => { setNodes((list) => list.slice(0, Math.max(1, cursor))); setCursor((value) => Math.max(0, value - 1)); }}>Отменить</button>
        </div>
        <button type="button" className="btn ghost" onClick={() => { setNodes(mainLine(line)); setCursor(0); }}>К главной линии</button>
        {!oppTurn && arrowSan && (
          <button type="button" className="btn" onClick={() => pushMove(arrowSan)}>Поставить ответ</button>
        )}
        {cursor > 0 && cursor === line.moves.length && nodes.slice(1).every((node, index) => node.san === line.moves[index]?.san) ? (
          <section className="completion-card">
            <h2>Линия пройдена</h2>
            <ul className="idea-list">{ideas.map((idea) => <li key={idea}>{idea}</li>)}</ul>
            <div className="completion-actions">
              {actions.map((action) => (
                <button key={action.id} type="button" className={action.id === "memory" || action.id === "next" ? "btn block" : "btn secondary block"} onClick={() => onAction(action)}>{action.label}</button>
              ))}
            </div>
          </section>
        ) : (
          <ExplainStack notes={notes} />
        )}
      </aside>
    </main>
  );
}

function mainLine(line: CourseLine): Node[] {
  const chess = new Chess();
  const nodes: Node[] = [{ fen: chess.fen(), san: "" }];
  for (const step of line.moves) {
    try {
      const played = chess.move(step.san);
      if (!played) break;
      nodes.push({ fen: chess.fen(), san: played.san });
    } catch {
      break;
    }
  }
  return nodes;
}

function squares(fen: string, san: string): { from: string; to: string } | null {
  try {
    const move = new Chess(fen).move(san);
    return move ? { from: move.from, to: move.to } : null;
  } catch {
    return null;
  }
}
