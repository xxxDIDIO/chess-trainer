import { useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Chess } from "chess.js";
import { useApp } from "../state";
import { Board } from "../components/Board";
import { Celebrate, motionReduced } from "../components/Celebrate";
import { courseById } from "../openings/catalog";
import type { CourseLine, CourseMove } from "../openings/italian";
import { sanToRu } from "../lib/notation";
import { celebrationFor, isDue, LINE_LABEL, lineView, markClean, markStudied, openingScore, readLine, writeLine } from "../lib/courseprogress";
import { kindFromText } from "../lib/explore";
import { ExplainCard } from "../components/ExplainCard";
import { OpeningExplore } from "./OpeningExplore";

type Mode = "learn" | "practice" | "odd" | "explore";

export function CoursePage() {
  const { courseId = "italian" } = useParams();
  const course = courseById(courseId);
  const { state, today, update } = useApp();
  const [lineId, setLineId] = useState(course?.lines[0]?.id ?? "");
  const [mode, setMode] = useState<Mode>("learn");
  const [ply, setPly] = useState(0);
  const [wrong, setWrong] = useState("");
  const [hint, setHint] = useState(false);
  const [celebrate, setCelebrate] = useState<{ title: string; text: string; strong: boolean } | null>(null);
  const dirty = useRef(false);
  const reply = useRef<number | null>(null);
  const pool = mode === "odd" ? course?.deviations ?? [] : course?.lines ?? [];
  const line = pool.find((item) => item.id === lineId) ?? pool[0];

  const fen = useMemo(() => (line ? fenAt(line, ply) : ""), [line, ply]);
  const move = line?.moves[ply];
  const showGuide = move && move.actor === "you" && (mode === "learn" || hint || Boolean(wrong));
  const guide = showGuide ? squares(fen, move.san) : null;

  if (!course || !line) {
    return <main className="page"><p>Такого дебюта нет.</p><Link to="/openings">К дебютам</Link></main>;
  }

  const records = course.lines.map((item) => readLine(state.course, course.id, item.id));
  const score = openingScore(records);
  const devRecords = course.deviations.map((item) => readLine(state.course, course.id, item.id));
  const devScore = openingScore(devRecords);
  const side = course.color === "b" ? "black" : "white";

  function restart(next = line?.id ?? "", nextMode = mode) {
    if (reply.current != null) window.clearTimeout(reply.current);
    const list = nextMode === "odd" ? course?.deviations ?? [] : course?.lines ?? [];
    let id = list.some((item) => item.id === next) ? next : list[0]?.id ?? "";
    if (nextMode === "odd" && next === "" && course) {
      const open = course.deviations.filter((item) => lineView(readLine(state.course, course.id, item.id)) !== "mastered");
      const source = open.length > 0 ? open : course.deviations;
      id = source[Math.floor(Math.random() * source.length)]?.id ?? id;
    }
    setLineId(id);
    setMode(nextMode);
    setPly(0);
    setWrong("");
    setHint(false);
    dirty.current = false;
  }

  function finish(current: CourseLine, clean: boolean) {
    if (!course) return;
    const memory = clean && (mode === "practice" || mode === "odd");
    const prev = readLine(state.course, course.id, current.id);
    const preview = memory ? markClean(prev, today) : markStudied(prev);
    const prize = celebrationFor(lineView(prev), lineView(preview));
    update((app) => {
      const latest = readLine(app.course, course.id, current.id);
      const next = memory ? markClean(latest, today) : markStudied(latest);
      return { ...app, course: writeLine(app.course, course.id, current.id, next) };
    });
    if (prize) setCelebrate(prize);
  }

  function advance(current: CourseLine, at: number) {
    const next = at + 1;
    if (next >= current.moves.length) {
      setPly(next);
      finish(current, !dirty.current && !hint);
      return;
    }
    setPly(next);
    const following = current.moves[next];
    if (following?.actor === "opp") {
      reply.current = window.setTimeout(() => advance(current, next), 520);
    }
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
      dirty.current = true;
      setWrong(`Нужен ход ${sanToRu(move.san)}.`);
      setHint(true);
      return false;
    }
    setWrong("");
    if (line) advance(line, ply);
    return true;
  }

  const oppName = course.color === "b" ? "Ответ белых." : "Ответ чёрных.";
  const list = mode === "odd" ? course.deviations : course.lines;
  const menu = (
    <>
      <p className="eyebrow"><Link to="/openings">Дебюты</Link></p>
      <h1>{score.done ? "✓ " : ""}{course.title}</h1>
      <p className="quiet">{score.percent}% · закреплено {score.firm} из {course.lines.length}</p>
      <div className="segmented">
        <button type="button" className={mode === "learn" ? "active" : ""} onClick={() => restart(line.id, "learn")}>Объяснение</button>
        <button type="button" className={mode === "practice" ? "active" : ""} onClick={() => restart(line.id, "practice")}>По памяти</button>
        <button type="button" className={mode === "odd" ? "active" : ""} onClick={() => restart("", "odd")}>Нестандартные</button>
        <button type="button" className={mode === "explore" ? "active" : ""} onClick={() => restart(course.lines.some((item) => item.id === line.id) ? line.id : course.lines[0].id, "explore")}>Ход соперника</button>
      </div>
      {mode === "odd" ? (
        <>
          <h2>Что делать, если соперник сыграл…</h2>
          <p className="quiet">Освоено {devScore.firm} из {course.deviations.length}. Стрелка — после ошибки или по кнопке.</p>
          <button type="button" className="btn secondary" onClick={() => restart("", "odd")}>Другой ответ</button>
        </>
      ) : null}
      <ul className="plain-list">
        {list.map((item) => {
          const record = readLine(state.course, course.id, item.id);
          const view = lineView(record);
          const due = isDue(record, today);
          return (
            <li key={item.id}>
              <button type="button" onClick={() => restart(item.id, mode === "explore" && !course.lines.some((row) => row.id === item.id) ? "odd" : mode)}>
                {(view === "firm" || view === "mastered") ? "✓ " : ""}{item.title}
              </button>
              <span className="quiet">{LINE_LABEL[view]}{due ? " · повторить" : ""}</span>
            </li>
          );
        })}
      </ul>
    </>
  );

  if (mode === "explore") {
    return <OpeningExplore course={course} line={line} menu={menu} />;
  }

  return (
    <main className="board-layout">
      <div className="board-stage">
        <Board
          fen={fen}
          orientation={side}
          interactive={Boolean(move && move.actor === "you")}
          hint={guide}
          onMove={onMove}
        />
      </div>
      <aside className="board-side">
        {menu}
        <h2>{line.title}</h2>
        <ExplainCard kind={kindFromText(line.blurb)} title={line.title} text={line.blurb} />
        {move?.say ? <ExplainCard kind={move.actor === "you" ? "plan" : "idea"} title={move.actor === "you" ? "Твой ход" : oppName} text={move.say} moves={[move.san]} /> : move ? <p className="lede">{move.actor === "you" ? "Твой ход." : oppName}</p> : <p className="lede">Линия пройдена. {(mode === "practice" || mode === "odd") && !dirty.current && !hint ? "Чисто, это засчитано." : "Можно ещё раз по памяти."}</p>}
        {wrong && <p className="quiet warn">{wrong}</p>}
        {mode !== "learn" && move?.actor === "you" && (
          <button type="button" className="btn secondary" onClick={() => setHint(true)}>Подсказка</button>
        )}
      </aside>
      {celebrate && (
        <Celebrate
          title={celebrate.title}
          text={celebrate.text}
          strong={celebrate.strong}
          reduce={motionReduced(state.settings.reduceMotion)}
          onClose={() => setCelebrate(null)}
        />
      )}
    </main>
  );
}

function fenAt(line: CourseLine, ply: number): string {
  const chess = new Chess();
  for (const step of line.moves.slice(0, ply)) chess.move(step.san);
  return chess.fen();
}

function squares(fen: string, san: string): { from: string; to: string } | null {
  try {
    const move = new Chess(fen).move(san);
    return move ? { from: move.from, to: move.to } : null;
  } catch {
    return null;
  }
}

export type { CourseMove };
