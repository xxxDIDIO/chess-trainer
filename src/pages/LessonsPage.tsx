import { Link, useParams } from "react-router-dom";
import { useApp } from "../state";
import { LESSONS, lessonById, suggestLesson } from "../lib/lessons";
import { noteLesson } from "../lib/actions";
import { toast } from "../toast";
import { Board } from "../components/Board";

export function LessonsPage() {
  const { state, today } = useApp();
  const suggestion = suggestLesson(state, today);
  return (
    <main className="page">
      <header className="page-head">
        <h1>Уроки</h1>
        <p>Короткие объяснения своими словами. В конце — задачи на ту же тему.</p>
      </header>
      <Link className="feature" to={`/lessons/${suggestion.lesson.id}`}>
        <span className="eyebrow">Сейчас полезнее всего</span>
        <strong>{suggestion.lesson.title}</strong>
        <p>{suggestion.reason}</p>
      </Link>
      <div className="lesson-grid">
        {LESSONS.map((lesson) => (
          <Link key={lesson.id} to={`/lessons/${lesson.id}`} className="lesson-card">
            <strong>{lesson.title}</strong>
            <span>{lesson.minutes} мин</span>
            <p>{lesson.summary}</p>
          </Link>
        ))}
      </div>
    </main>
  );
}

export function LessonPage() {
  const { id } = useParams();
  const lesson = lessonById(id);
  const { state, today, update } = useApp();
  const done = state.days[today]?.lessonId === lesson.id;
  const statThemes = lesson.theme ? [lesson.theme] : [];
  const solved = statThemes.reduce((sum, theme) => sum + (state.themeStats[theme]?.solved ?? 0), 0);
  const failed = statThemes.reduce((sum, theme) => sum + (state.themeStats[theme]?.failed ?? 0), 0);

  function mark() {
    update((current) => noteLesson(current, today, lesson.id));
    toast("Урок засчитан");
  }

  return (
    <main className="page reading">
      <p className="eyebrow"><Link to="/lessons">Все уроки</Link></p>
      <h1>{lesson.title}</h1>
      <p className="lede">{lesson.summary}</p>
      {solved + failed > 0 && (
        <p className="quiet">По задачам этой темы: {solved} верно из {solved + failed}.</p>
      )}
      {lesson.sections.map((section) => (
        <section key={section.heading}>
          <h2>{section.heading}</h2>
          {section.body.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
          {section.exampleFen && (
            <div className="lesson-board">
              <Board fen={section.exampleFen} orientation="white" interactive={false} />
            </div>
          )}
          {section.steps && (
            <ol>
              {section.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          )}
        </section>
      ))}
      <div className="action-row">
        {lesson.theme ? (
          <Link className="btn" to={`/puzzles?mode=themed&theme=${lesson.theme}`} onClick={mark}>
            К задачам
          </Link>
        ) : (
          <Link className="btn" to="/mates?preset=trap&kind=queen" onClick={mark}>
            Патовая ловушка
          </Link>
        )}
        <button type="button" className="btn secondary" onClick={mark}>
          {done ? "Урок засчитан" : "Урок пройден"}
        </button>
      </div>
    </main>
  );
}
