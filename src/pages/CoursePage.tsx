import { useEffect, useMemo, useRef, useState } from "react";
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
import { MiniBoard } from "../components/MiniBoard";
import { MODE_CARDS, chapterAction, firstPlayableStep, nextChapterId } from "../lib/coursestart";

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
  const [playing, setPlaying] = useState(false);
  const dirty = useRef(false);
  const hintRef = useRef(false);
  const pool = mode === "odd" ? course?.deviations ?? [] : course?.lines ?? [];
  const line = pool.find((item) => item.id === lineId) ?? pool[0];

  const fen = useMemo(() => (line ? fenAt(line, ply) : ""), [line, ply]);
  const move = line?.moves[ply];
  const showGuide = move && move.actor === "you" && (mode === "learn" || hint || Boolean(wrong));
  const guide = showGuide ? squares(fen, move.san) : null;
  hintRef.current = hint;

  const records = course?.lines.map((item) => readLine(state.course, course.id, item.id)) ?? [];
  const score = openingScore(records);
  const devRecords = course?.deviations.map((item) => readLine(state.course, course.id, item.id)) ?? [];
  const devScore = openingScore(devRecords);
  const side = course?.color === "b" ? "black" : "white";

  function restart(next = line?.id ?? "", nextMode = mode) {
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
    setPly(next);
    if (next >= current.moves.length) finish(current, !dirty.current && !hintRef.current);
  }

  useEffect(() => {
    if (!playing || mode === "explore" || !line) return;
    const step = line.moves[ply];
    if (!step || step.actor !== "opp") return;
    const timer = window.setTimeout(() => advance(line, ply), 480);
    return () => window.clearTimeout(timer);
  }, [playing, mode, line, ply]);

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

  function begin(id: string) {
    restart(id, mode);
    setPlaying(true);
  }

  if (!course || !line) {
    return <main className="page"><p>Такого дебюта нет.</p><Link to="/openings">К дебютам</Link></main>;
  }

  const oppName = course.color === "b" ? "Ответ белых." : "Ответ чёрных.";
  const sideLabel = course.color === "b" ? "За чёрных" : "За белых";
  const list = mode === "odd" ? course.deviations : course.lines;
  const views = list.map((item) => lineView(readLine(state.course, course.id, item.id)));
  const dues = list.map((item) => isDue(readLine(state.course, course.id, item.id), today));
  const firstId = nextChapterId(list, views, dues);

  if (playing && mode === "explore") {
    return (
      <OpeningExplore
        course={course}
        line={line}
        menu={<button type="button" className="btn ghost" onClick={() => setPlaying(false)}>К главам</button>}
      />
    );
  }

  if (!playing) {
    return (
      <main className="page course-home">
        <header className="course-hero">
          <p className="eyebrow"><Link to="/openings">Все дебюты</Link></p>
          <p className="side-pill">{sideLabel}</p>
          <h1>{course.title}</h1>
          <p>{course.intro[0]}</p>
          <div className="progress-track" aria-hidden="true"><span style={{ width: `${score.percent}%` }} /></div>
          <p className="quiet">{score.percent}% · закреплено {score.firm} из {course.lines.length}</p>
          <button type="button" className="btn block" onClick={() => begin(firstId)}>Начать с первой непройденной главы</button>
        </header>
        <div className="mode-grid" role="group" aria-label="Режим">
          {MODE_CARDS.map((card) => (
            <button key={card.id} type="button" className={mode === card.id ? "mode-card active" : "mode-card"} onClick={() => setMode(card.id)}>
              <span className="mode-icon" aria-hidden="true">{card.icon}</span>
              <strong>{card.title}</strong>
              <small>{card.text}</small>
            </button>
          ))}
        </div>
        {mode === "odd" && <p className="quiet">Освоено {devScore.firm} из {course.deviations.length}. Стрелка после ошибки или по кнопке.</p>}
        <div className="chapter-list">
          {list.map((item, index) => {
            const view = views[index];
            const due = dues[index];
            const action = chapterAction(view, due);
            const preview = firstPlayableStep(item);
            return (
              <button key={item.id} type="button" className="chapter-card" onClick={() => begin(item.id)}>
                <MiniBoard fen={preview.fen} />
                <span className="chapter-copy">
                  <span className="chap-num">Глава {index + 1}</span>
                  <strong>{item.title}</strong>
                  <span className="chapter-blurb">{item.blurb}</span>
                  <span className={`status-badge ${view}`}>{badgeText(view)}{due ? " · повторить" : ""}</span>
                  <span className="progress-track thin" aria-hidden="true"><span style={{ width: `${viewPercent(view)}%` }} /></span>
                </span>
                <span className="btn">{action}</span>
              </button>
            );
          })}
        </div>
      </main>
    );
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
        <button type="button" className="btn ghost" onClick={() => setPlaying(false)}>К главам</button>
        <h1>{line.title}</h1>
        <p className="quiet">{sideLabel} · {MODE_CARDS.find((card) => card.id === mode)?.title}</p>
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

function badgeText(view: "new" | "studied" | "firm" | "mastered"): string {
  if (view === "firm") return `${LINE_LABEL.firm} ✓`;
  if (view === "mastered") return `${LINE_LABEL.mastered} ★`;
  return LINE_LABEL[view];
}

function viewPercent(view: "new" | "studied" | "firm" | "mastered"): number {
  if (view === "mastered") return 100;
  if (view === "firm") return 70;
  if (view === "studied") return 40;
  return 0;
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
