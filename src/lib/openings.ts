import { Chess } from "chess.js";
import { playUci } from "./notation";

export type OpeningPreset = {
  id: string;
  title: string;
  play: string[];
};

export type TrainedLine = {
  id: "italian" | "e5" | "d5" | "scandi";
  title: string;
  subtitle: string;
  color: "white" | "black";
  sans: string[];
  note: string;
  required: boolean;
};

export const PRESETS: OpeningPreset[] = [
  { id: "italian", title: "Итальянская", play: ["e2e4", "e7e5", "g1f3", "b8c6", "f1c4"] },
  { id: "e5", title: "1.e4 e5", play: ["e2e4", "e7e5"] },
  { id: "d5", title: "1.d4 d5", play: ["d2d4", "d7d5"] },
  { id: "scandi", title: "1.e4 d5", play: ["e2e4", "d7d5"] },
];

export const LINES: TrainedLine[] = [
  {
    id: "italian",
    title: "Итальянская партия",
    subtitle: "Белыми",
    color: "white",
    sans: ["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "c3", "Nf6", "d3", "d6", "O-O", "O-O"],
    note: "Слон смотрит на f7. c3 и d3 — спокойный центр, без ранних осложнений.",
    required: true,
  },
  {
    id: "e5",
    title: "1…e5",
    subtitle: "Чёрными против 1.e4",
    color: "black",
    sans: ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Ba4", "Nf6", "O-O", "Be7"],
    note: "Испанская: a6 отгоняет слона, конь на f6 бьёт пешку e4, слон e7 готовит рокировку.",
    required: true,
  },
  {
    id: "d5",
    title: "1…d5",
    subtitle: "Чёрными против 1.d4",
    color: "black",
    sans: ["d4", "d5", "Nf3", "Nf6", "e3", "e6", "Bd3", "c5", "c3", "Nc6"],
    note: "Держи центр пешкой d5. Конь f6, потом c5 и конь c6.",
    required: true,
  },
  {
    id: "scandi",
    title: "1…d5 на 1.e4",
    subtitle: "Скандинавская, дополнительно",
    color: "black",
    sans: ["e4", "d5", "exd5", "Qxd5", "Nc3", "Qa5", "d4", "Nf6", "Nf3", "c6"],
    note: "Ферзь забирает на d5 и сразу уходит на a5, чтобы его не съел конь.",
    required: false,
  },
];

export type LineMove = { uci: string; san: string; color: "w" | "b" };

export function lineMoves(line: TrainedLine): LineMove[] {
  const chess = new Chess();
  return line.sans.map((san) => {
    const move = chess.move(san);
    return { uci: move.from + move.to + (move.promotion ?? ""), san: move.san, color: move.color };
  });
}

export function fenAfter(moves: string[]): string {
  const chess = new Chess();
  for (const uci of moves) playUci(chess, uci);
  return chess.fen();
}
