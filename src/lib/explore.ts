import { Chess } from "chess.js";
import type { OpeningCourse } from "../openings/italian";
import { sanToRu } from "./notation";

export type ExplainKind = "idea" | "threat" | "mistake" | "plan";

export type ExplainNote = {
  kind: ExplainKind;
  title: string;
  text: string;
  moves: string[];
};

export type BookReply = {
  san: string;
  say: string;
  blurb: string;
  title: string;
  known: boolean;
};

export function positionKey(fen: string): string {
  return fen.split(" ").slice(0, 4).join(" ");
}

export function kindFromText(text: string): ExplainKind {
  if (/ошиб|ловуш|слаб|рано|не бери|не хват|зев/i.test(text)) return "mistake";
  if (/угрож|шах|вилк|связ|мат/i.test(text)) return "threat";
  if (/план|дальше|потом|готов/i.test(text)) return "plan";
  return "idea";
}

/** Course move for the student's side in this exact position, preferring a prepared sideline. */
export function bookReply(course: OpeningCourse, fen: string): BookReply | null {
  const key = positionKey(fen);
  const hits: BookReply[] = [];
  const groups = [
    ...course.deviations.map((line) => ({ line, known: true })),
    ...course.lines.map((line) => ({ line, known: false })),
  ];
  for (const { line, known } of groups) {
    const chess = new Chess();
    for (const step of line.moves) {
      if (positionKey(chess.fen()) === key && step.actor === "you") {
        hits.push({ san: step.san, say: step.say, blurb: line.blurb, title: line.title, known });
        break;
      }
      try {
        chess.move(step.san);
      } catch {
        break;
      }
    }
  }
  return hits.find((hit) => hit.known && (hit.say || hit.blurb)) ?? hits.find((hit) => hit.say) ?? hits[0] ?? null;
}

export function explainPosition(args: {
  playedSan: string | null;
  playedCheck?: boolean;
  playedCapture?: boolean;
  book: BookReply | null;
  engineSan: string | null;
}): ExplainNote[] {
  const notes: ExplainNote[] = [];
  const engineRu = args.engineSan ? sanToRu(args.engineSan) : "";
  const bookRu = args.book ? sanToRu(args.book.san) : "";

  if (args.book?.known && args.book.blurb) {
    notes.push({
      kind: kindFromText(args.book.blurb),
      title: args.book.title,
      text: args.book.blurb,
      moves: [args.book.san, bookRu],
    });
  } else if (args.playedSan) {
    notes.push(classifyPlayed(args.playedSan, Boolean(args.playedCheck), Boolean(args.playedCapture)));
  }

  if (args.book && (args.book.say || args.book.blurb)) {
    const text = args.book.say || args.book.blurb;
    const already = notes.some((note) => note.text === args.book?.blurb);
    if (!already || args.book.say) {
      notes.push({
        kind: "plan",
        title: "Ответ из курса",
        text: args.book.say ? `${args.book.say} Ход курса: ${bookRu}.` : `В курсе здесь играют ${bookRu}. ${text}`,
        moves: [args.book.san, bookRu],
      });
    }
  }

  if (args.engineSan && args.engineSan !== args.book?.san) {
    notes.push({
      kind: "idea",
      title: "Лучший ответ",
      text: args.book
        ? `Движок выбирает ${engineRu}. В курсе на это место записан ${bookRu}. Стрелка показывает ответ движка.`
        : `Лучший ответ ${engineRu}. Так ты развиваешь фигуру или забираешь то, что соперник оставил. Дальше рокируй и держи центр.`,
      moves: [args.engineSan, engineRu],
    });
  } else if (args.engineSan && args.book) {
    notes.push({
      kind: "plan",
      title: "Дальше",
      text: `Курс и движок сходятся на ${bookRu}. Доведи развитие и не открывай своего короля.`,
      moves: [args.book.san, bookRu],
    });
  }

  if (notes.length === 0) {
    notes.push({
      kind: "plan",
      title: "Ход соперника",
      text: "Поставь любой правильный ход соперника. Здесь появится ответ и короткое объяснение.",
      moves: [],
    });
  }
  return notes;
}

function classifyPlayed(san: string, check: boolean, capture: boolean): ExplainNote {
  const shown = sanToRu(san);
  if (check) {
    return { kind: "threat", title: "Шах", text: `Ход ${shown} даёт шах. Сначала убери короля из-под удара, потом думай о материале.`, moves: [san, shown] };
  }
  if (capture) {
    return { kind: "threat", title: "Взятие", text: `Соперник сыграл ${shown} и забрал фигуру. Посмотри, можно ли забрать обратно и не висит ли ещё что-нибудь.`, moves: [san, shown] };
  }
  if (san.startsWith("Q")) {
    return { kind: "mistake", title: "Ранний ферзь", text: `Ферзь вышел ходом ${shown}. Его легко прогнать, и соперник теряет время. Отвечай развитием лёгких фигур.`, moves: [san, shown] };
  }
  if (san.startsWith("O-O")) {
    return { kind: "idea", title: "Рокировка", text: "Соперник увёл короля. Можно спокойно закончить развитие и не спешить со вскрытием.", moves: [san, shown] };
  }
  if (san.startsWith("N") || san.startsWith("B")) {
    return { kind: "idea", title: "Развитие", text: `Ход ${shown} выводит фигуру. Ответь своим развитием и не отдавай центр.`, moves: [san, shown] };
  }
  return { kind: "idea", title: "Ход пешкой", text: `Пешечный ход ${shown}. Если он не бьёт в центр и не открывает фигуру, соперник чуть отстал. Развивайся.`, moves: [san, shown] };
}
