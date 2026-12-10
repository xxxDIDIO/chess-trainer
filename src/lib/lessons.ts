import type { AppState } from "../types";
import { addDays } from "./dates";

export type LessonId = "hanging" | "fork" | "mate" | "stalemate";

export type Lesson = {
  id: LessonId;
  title: string;
  minutes: number;
  theme: string | null;
  summary: string;
  sections: { heading: string; body: string[]; steps?: string[]; exampleFen?: string }[];
};

export const LESSONS: Lesson[] = [
  {
    id: "hanging",
    title: "Висячие фигуры",
    minutes: 4,
    theme: "hangingPiece",
    summary: "Большинство зевков на твоём уровне — это фигура, которую просто никто не защитил.",
    sections: [
      {
        heading: "Что такое «висит»",
        body: [
          "Фигура висит, если на неё напали, а защитника нет или он дешевле самой фигуры.",
          "Конь на c6 без пешки и без другой фигуры рядом — уже подарок. Ферзь, который смотрит на твою ладью сквозь пустую линию, тоже.",
        ],
        exampleFen: "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3",
      },
      {
        heading: "Пять секунд перед ходом",
        body: ["Не ищи сразу красивый ход. Сначала задай себе четыре вопроса."],
        steps: [
          "Какие мои фигуры сейчас под боем?",
          "Кто их защищает?",
          "Не открою ли я шах или линию своим ходом?",
          "Что висит у соперника — могу ли я это забрать безопасно?",
        ],
      },
      {
        heading: "Частая ошибка",
        body: [
          "Хочется развить атаку и забывается последняя горизонталь или незащищённый слон. Если видишь хороший ход, проверь, не проигрывает ли он фигуру сразу.",
          "Правило: сначала убери или защити своё, потом бей чужое.",
        ],
      },
    ],
  },
  {
    id: "fork",
    title: "Вилки",
    minutes: 4,
    theme: "fork",
    summary: "Вилка — один ход, который нападает сразу на две цели. Чаще всего так прыгает конь.",
    sections: [
      {
        heading: "Где искать",
        body: [
          "Конь бьёт буквой Г и не смотрит, защищают ли фигуры друг друга. Поэтому вилка конём — самая частая.",
          "Пешка тоже делает вилки: один шаг, и она бьёт две фигуры по диагонали.",
        ],
        steps: [
          "Король и ферзь, король и ладья.",
          "Две незащищённые фигуры.",
          "Ладья и фигура, которая не может просто отойти с шахом.",
        ],
      },
      {
        heading: "Как не попасться",
        body: [
          "После каждого хода соперника посмотри клетки, с которых конь бьёт твоего короля. Если с той же клетки он бьёт ещё ферзя или ладью — это вилка.",
          "Не ставь ферзя и короля на клетки одного цвета «через Г» от чужого коня.",
        ],
      },
    ],
  },
  {
    id: "mate",
    title: "Мат ферзём и ладьёй",
    minutes: 5,
    theme: "mateIn1",
    summary: "Лишний ферзь или ладья выигрывают, если не отдавать их и не ставить пат.",
    sections: [
      {
        heading: "Король и ферзь",
        body: [
          "Своим королём оттесняй чужого к краю. Ферзь держит стенку на расстоянии одной клетки, не вплотную.",
          "Мат: чужой король на краю, твой король напротив через клетку, ферзь рядом и под защитой.",
        ],
        steps: [
          "Отрежь короля ферзём по линии.",
          "Подойди своим королём, не давая чужому выйти.",
          "Поставь ферзя вплотную только когда твой король его защищает.",
        ],
      },
      {
        heading: "Король и ладья",
        body: [
          "Ладья отрезает короля по горизонтали или вертикали. Потом короли встают напротив, и ладья даёт мат по краю.",
          "Ладья должна быть под защитой короля, иначе её просто съедят.",
        ],
      },
    ],
  },
  {
    id: "stalemate",
    title: "Пат — это ничья",
    minutes: 3,
    theme: null,
    summary: "Пат случается, когда у короля нет хода, но он не под шахом. Победа пропадает в один ход.",
    sections: [
      {
        heading: "Как отличить от мата",
        body: [
          "Мат: король под боем и уйти некуда. Пат: король не под боем, но ходить тоже некуда.",
          "Перед ходом ферзём или ладьёй посмотри, останется ли у чужого короля хотя бы одна клетка.",
        ],
      },
      {
        heading: "Две ловушки",
        body: [
          "Не ставь ферзя вплотную к королю в углу, если это не шах. Часто это как раз пат.",
          "Не забирай последнюю пешку, если после взятия король заперт без шаха. Иногда пешку лучше оставить.",
        ],
        steps: [
          "Есть ли шах?",
          "Если шаха нет, есть ли у короля хоть одна свободная клетка?",
          "Если клетки нет — не ходи так. Отойди фигурой и оставь королю ход.",
        ],
      },
    ],
  },
];

export function lessonById(id: string | null | undefined): Lesson {
  return LESSONS.find((lesson) => lesson.id === id) ?? LESSONS[0];
}

export function suggestLesson(state: AppState, today: string): { lesson: Lesson; reason: string } {
  let stalemates = 0;
  let mates = 0;
  for (let i = 0; i < 7; i += 1) {
    const day = state.days[addDays(today, -i)];
    if (!day) continue;
    stalemates += day.mateStalemates;
    mates += day.mateQueen + day.mateRook;
  }
  if (stalemates >= 2 && stalemates >= mates) {
    return {
      lesson: lessonById("stalemate"),
      reason: `За неделю патов: ${stalemates}. Сначала разбери, чем пат отличается от мата.`,
    };
  }

  const groups: { id: LessonId; themes: string[] }[] = [
    { id: "hanging", themes: ["hangingPiece"] },
    { id: "fork", themes: ["fork"] },
    { id: "mate", themes: ["mate", "mateIn1", "mateIn2", "backRankMate"] },
  ];
  let worst: { id: LessonId; accuracy: number; solved: number; total: number } | null = null;
  for (const group of groups) {
    let solved = 0;
    let failed = 0;
    for (const theme of group.themes) {
      const stat = state.themeStats[theme];
      if (!stat) continue;
      solved += stat.solved;
      failed += stat.failed;
    }
    const total = solved + failed;
    if (total < 4) continue;
    const accuracy = solved / total;
    if (!worst || accuracy < worst.accuracy) worst = { id: group.id, accuracy, solved, total };
  }
  if (!worst) {
    return {
      lesson: lessonById("hanging"),
      reason: "Для старта — висячие фигуры. На этом уровне чаще всего проигрывают именно так.",
    };
  }
  const percent = Math.round(worst.accuracy * 100);
  return {
    lesson: lessonById(worst.id),
    reason: `По этой теме пока ${worst.solved} из ${worst.total} (${percent}%).`,
  };
}
