import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Chess } from "chess.js";
import { useApp } from "../state";
import { Board } from "../components/Board";
import { Celebrate, motionReduced } from "../components/Celebrate";
import { OPENING_COURSES, courseById } from "../openings/catalog";
import type { CourseLine, CourseMove } from "../openings/italian";
import { sanToRu } from "../lib/notation";
import { celebrationFor, isDue, LINE_LABEL, lineView, markClean, markStudied, openingScore, readLine, writeLine } from "../lib/courseprogress";
import { ExplainCard } from "../components/ExplainCard";
import { OpeningExplore } from "./OpeningExplore";
import { MiniBoard } from "../components/MiniBoard";
import { MODE_CARDS, chapterAction, chapterIdeas, completionActions, firstPlayableStep, listedMoves, memoryHintAfter, nextChapterId, secretMode, statusChange, stepText, type CompletionAction, type HintLevel } from "../lib/coursestart";

type Mode = "learn" | "practice" | "odd" | "explore";

export function CoursePage() {
  const { courseId = "italian" } = useParams();
  const navigate = useNavigate();
  const course = courseById(courseId);
  const { state, today, update } = useApp();
  const [lineId, setLineId] = useState(course?.lines[0]?.id ?? "");
  const [mode, setMode] = useState<Mode>("learn");
  const [ply, setPly] = useState(0);
  const [wrong, setWrong] = useState("");
  const [hintLevel, setHintLevel] = useState<HintLevel>(0);
  const [celebrate, setCelebrate] = useState<{ title: string; text: string; strong: boolean } | null>(null);
  const [playing, setPlaying] = useState(false);
  const [reached, setReached] = useState(0);
  const [result, setResult] = useState<{ before: "new" | "studied" | "firm" | "mastered"; after: "new" | "studied" | "firm" | "mastered"; clean: boolean } | null>(null);
  const dirty = useRef(false);
  const hintRef = useRef(false);
  const hold = useRef(false);
  const pool = mode === "odd" ? course?.deviations ?? [] : course?.lines ?? [];
  const line = pool.find((item) => item.id === lineId) ?? pool[0];

  const fen = useMemo(() => (line ? fenAt(line, ply) : ""), [line, ply]);
  const move = line?.moves[ply];
  const secret = secretMode(mode);
  const target = move && move.actor === "you" ? squares(fen, move.san) : null;
  const guide = target && mode === "learn"
    ? target
    : target && secret && hintLevel >= 1
      ? { from: target.from, to: hintLevel >= 2 ? target.to : undefined }
      : null;
  hintRef.current = hintLevel > 0;
  const pace = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("fast") === "1" ? 20 : 480;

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
    setReached(0);
    setResult(null);
    setWrong("");
    setHintLevel(0);
    dirty.current = false;
    hintRef.current = false;
    hold.current = false;
  }

  function finish(current: CourseLine, clean: boolean) {
    if (!course) return;
    const memory = clean && (mode === "practice" || mode === "odd");
    const prev = readLine(state.course, course.id, current.id);
    const preview = memory ? markClean(prev, today) : markStudied(prev);
    const before = lineView(prev);
    const after = lineView(preview);
    const prize = celebrationFor(before, after) ?? {
      title: memory && clean ? "Чисто" : "Глава пройдена",
      text: memory && clean ? "Линия сыграна без ошибок." : "Можно закрепить её по памяти или открыть следующую.",
      strong: Boolean(memory && clean),
    };
    update((app) => {
      const latest = readLine(app.course, course.id, current.id);
      const next = memory ? markClean(latest, today) : markStudied(latest);
      return { ...app, course: writeLine(app.course, course.id, current.id, next) };
    });
    setResult({ before, after, clean: Boolean(memory && clean) });
    setCelebrate(prize);
  }

  function advance(current: CourseLine, at: number) {
    const next = at + 1;
    setPly(next);
    setReached((value) => Math.max(value, next));
    if (next >= current.moves.length) finish(current, !dirty.current && !hintRef.current);
  }

  useEffect(() => {
    if (!playing || mode === "explore" || !line || hold.current) return;
    const step = line.moves[ply];
    if (!step || step.actor !== "opp") return;
    const timer = window.setTimeout(() => advance(line, ply), pace);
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
      hintRef.current = true;
      setWrong(secret ? "Неверно." : `Нужен ход ${sanToRu(move.san)}.`);
      setHintLevel((level) => memoryHintAfter(level, "wrong"));
      return false;
    }
    setWrong("");
    setHintLevel(0);
    hold.current = false;
    if (line) advance(line, ply);
    return true;
  }

  function askHint() {
    dirty.current = true;
    hintRef.current = true;
    setHintLevel((level) => memoryHintAfter(level, "button"));
  }

  function jump(to: number) {
    hold.current = true;
    setPly(Math.max(0, Math.min(to, reached)));
  }

  function goForward() {
    if (!line || ply >= line.moves.length) return;
    if (mode !== "learn" && ply >= reached) return;
    hold.current = true;
    const next = ply + 1;
    setPly(next);
    setReached((value) => Math.max(value, next));
    if (next >= line.moves.length && !result) finish(line, false);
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

  const finished = ply >= line.moves.length;
  const shown = line.moves[Math.min(ply, line.moves.length - 1)];
  const chapterIndex = list.findIndex((item) => item.id === line.id);
  const nextLine = chapterIndex >= 0 ? list[chapterIndex + 1] : undefined;
  const other = OPENING_COURSES.find((item) => item.id !== course.id);
  const actions = completionActions({
    mode,
    hasNext: Boolean(nextLine),
    hasDeviations: course.deviations.length > 0,
    otherTitle: other ? other.title : "",
  });

  function runAction(action: CompletionAction) {
    setCelebrate(null);
    if (action.id === "memory") {
      restart(line.id, "practice");
      setPlaying(true);
      return;
    }
    if (action.id === "next" && nextLine) {
      restart(nextLine.id, mode);
      setPlaying(true);
      return;
    }
    if (action.id === "again") {
      restart(line.id, mode);
      setPlaying(true);
      return;
    }
    if (action.id === "odd") {
      restart(course?.deviations[0]?.id ?? "", "odd");
      setPlaying(true);
      return;
    }
    if (action.id === "other" && other) {
      setPlaying(false);
      navigate(`/openings/${other.id}`);
      return;
    }
    setPlaying(false);
  }

  if (playing && mode === "explore") {
    return (
      <OpeningExplore
        course={course}
        line={line}
        menu={<button type="button" className="btn ghost" onClick={() => setPlaying(false)}>К главам</button>}
        actions={actions}
        ideas={chapterIdeas(line)}
        onAction={runAction}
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
            <button key={card.id} type="button" data-mode-choice={card.id} className={mode === card.id ? "mode-card active" : "mode-card"} onClick={() => setMode(card.id)}>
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
              <button key={item.id} type="button" data-chapter={item.id} className="chapter-card" onClick={() => begin(item.id)}>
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
    <main className="board-layout" data-lesson="1" data-mode={mode} data-secret={secret ? "1" : "0"} data-ply={String(ply)} data-actor={move?.actor ?? "done"} data-hint={String(hintLevel)}>
      <div className="board-stage" data-fen={fen} data-orientation={side}>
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
        <div className="play-actions">
          <button type="button" className="btn secondary" onClick={() => jump(ply - 1)} disabled={ply === 0}>Назад</button>
          <strong>Ход {Math.min(ply + 1, line.moves.length)} из {line.moves.length}</strong>
          <button type="button" className="btn secondary" onClick={goForward} disabled={mode !== "learn" && ply >= reached}>Вперёд</button>
        </div>
        <ol className="move-list">
          {listedMoves(line.moves.map((step, index) => ({ ...step, index })), ply, secret).map((step) => (
            <li key={`${step.san}-${step.index}`}>
              <button type="button" className={step.index === ply ? "active" : ""} disabled={step.index > reached} onClick={() => jump(step.index)}>{sanToRu(step.san)}</button>
            </li>
          ))}
        </ol>
        {finished && result ? (
          <section className="completion-card">
            <h2>{statusChange(result.before, result.after)}</h2>
            <ul className="idea-list">
              {chapterIdeas(line).map((idea) => <li key={idea}>{idea}</li>)}
            </ul>
            <div className="completion-actions">
              {actions.map((action) => (
                <button key={action.id} type="button" className={action.id === "memory" || action.id === "next" ? "btn block" : "btn secondary block"} onClick={() => runAction(action)}>{action.label}</button>
              ))}
            </div>
          </section>
        ) : secret ? (
          <p className="lede">{move?.actor === "you" ? "Найди ход сам." : "Соперник ходит."}</p>
        ) : shown ? (
          <ExplainCard kind={shown.actor === "you" ? "plan" : "idea"} title={shown.actor === "you" ? "Твой ход" : oppName} text={stepText(shown, course.color)} moves={[shown.san]} />
        ) : null}
        {!finished && secret && ply > 0 && line.moves[ply - 1] ? (
          <ExplainCard kind="idea" title="Что это было" text={stepText(line.moves[ply - 1], course.color)} moves={[line.moves[ply - 1].san]} />
        ) : null}
        {wrong && <p className="quiet warn">{wrong}</p>}
        {secret && move?.actor === "you" && (
          <button type="button" className="btn secondary" onClick={askHint}>{hintLevel === 0 ? "Подсказка" : hintLevel === 1 ? "Показать ход" : "Ход показан"}</button>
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
