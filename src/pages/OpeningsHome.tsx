import { Link, useSearchParams } from "react-router-dom";
import { useApp } from "../state";
import { OPENING_COURSES } from "../openings/catalog";
import { isDue, openingScore, readLine } from "../lib/courseprogress";
import { firstPlayableStep } from "../lib/coursestart";
import { MiniBoard } from "../components/MiniBoard";
import { OpeningsPage } from "./OpeningsPage";

export function OpeningsSection() {
  const [params] = useSearchParams();
  if (params.get("tab")) return <OpeningsPage />;
  return <OpeningsHome />;
}

export function OpeningsHome() {
  const { state, today } = useApp();
  return (
    <main className="page course-home">
      <header className="course-hero">
        <h1>Дебюты</h1>
        <p>Сначала объяснение по ходам, потом та же линия по памяти. Новые дебюты добавляются сюда карточками.</p>
      </header>
      <div className="opening-list">
        {OPENING_COURSES.map((course) => {
          const records = course.lines.map((line) => readLine(state.course, course.id, line.id));
          const score = openingScore(records);
          const due = course.lines.filter((line) => isDue(readLine(state.course, course.id, line.id), today)).length;
          const preview = firstPlayableStep(course.lines[0]).fen;
          return (
            <Link key={course.id} to={`/openings/${course.id}`} className="opening-card">
              <MiniBoard fen={preview} />
              <span className="opening-copy">
                <span className="side-pill">{course.color === "b" ? "За чёрных" : "За белых"}</span>
                <strong>{score.done ? "✓ " : ""}{course.title}</strong>
                <p>{due > 0 ? `Повторить: ${due}` : course.intro[0]}</p>
                <span className="progress-track thin" aria-hidden="true"><span style={{ width: `${score.percent}%` }} /></span>
                <span className="quiet">{score.percent}% · закреплено {score.firm} из {course.lines.length}</span>
              </span>
              <span className="btn">Открыть</span>
            </Link>
          );
        })}
      </div>
      <p className="quiet"><Link to="/openings?tab=base">База ходов</Link> — посмотреть, как чаще играют в этой позиции.</p>
    </main>
  );
}
