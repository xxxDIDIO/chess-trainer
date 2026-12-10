import { Link, useSearchParams } from "react-router-dom";
import { useApp } from "../state";
import { OPENING_COURSES } from "../openings/catalog";
import { isDue, openingScore, readLine, LINE_LABEL } from "../lib/courseprogress";
import { OpeningsPage } from "./OpeningsPage";

export function OpeningsSection() {
  const [params] = useSearchParams();
  if (params.get("tab")) return <OpeningsPage />;
  return <OpeningsHome />;
}

export function OpeningsHome() {
  const { state, today } = useApp();
  return (
    <main className="page">
      <header className="page-head">
        <h1>Дебюты</h1>
        <p>Сначала объяснение по ходам, потом та же линия по памяти. Новые дебюты добавляются сюда карточками.</p>
      </header>
      <div className="lesson-grid">
        {OPENING_COURSES.map((course) => {
          const records = course.lines.map((line) => readLine(state.course, course.id, line.id));
          const score = openingScore(records);
          const due = course.lines.filter((line) => isDue(readLine(state.course, course.id, line.id), today)).length;
          return (
            <Link key={course.id} to={`/openings/${course.id}`} className="lesson-card">
              <strong>{score.done ? "✓ " : ""}{course.title}</strong>
              <span>{score.percent}% · закреплено {score.firm} из {course.lines.length}</span>
              <p>{due > 0 ? `Повторить: ${due}` : course.color === "b" ? "Чёрными. От установки до типичных ошибок." : "Белыми. От идей до типичных ловушек."}</p>
            </Link>
          );
        })}
      </div>
      <p className="quiet"><Link to="/openings?tab=base">База ходов</Link> — посмотреть, как чаще играют в этой позиции.</p>
      <p className="quiet">Статусы веток: {LINE_LABEL.new}, {LINE_LABEL.studied}, {LINE_LABEL.firm} ✓, {LINE_LABEL.mastered} ✓.</p>
    </main>
  );
}
