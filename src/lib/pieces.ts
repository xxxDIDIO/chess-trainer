export const PIECE_SETS = [
  {
    id: "cburnett",
    label: "Классические",
    name: "cburnett",
    author: "Colin M.L. Burnett",
    license: "GPLv2+",
    note: "Обычные фигуры Стаунтона. Лицензия GPLv2+, Colin M.L. Burnett.",
  },
  {
    id: "kiwen-suwi",
    label: "Плоские",
    name: "Kiwen Suwi",
    author: "neverRare",
    license: "CC BY 4.0",
    note: "Минималистичные контуры. CC BY 4.0, neverRare. Можно использовать в продукте с указанием автора.",
  },
  {
    id: "chessnut",
    label: "Контур",
    name: "Chessnut",
    author: "Alexis Luengas",
    license: "Apache 2.0",
    note: "Чёткие контуры, устойчивы на маленьком размере. Apache 2.0, Alexis Luengas.",
  },
] as const;

export type PieceSetId = (typeof PIECE_SETS)[number]["id"];

export const DEFAULT_PIECE_SET: PieceSetId = "cburnett";

const FILES = ["wK", "wQ", "wR", "wB", "wN", "wP", "bK", "bQ", "bR", "bB", "bN", "bP"] as const;

export function isPieceSet(value: unknown): value is PieceSetId {
  return value === "cburnett" || value === "kiwen-suwi" || value === "chessnut";
}

export function pieceSetById(value: unknown) {
  return PIECE_SETS.find((set) => set.id === value) ?? PIECE_SETS[0];
}

export function pieceVars(set: PieceSetId): Record<string, string> {
  const base = import.meta.env.BASE_URL;
  return Object.fromEntries(FILES.map((file) => [`--piece-${file}`, `url("${base}pieces/${set}/${file}.svg")`]));
}

export function pieceSrc(set: PieceSetId, file: string): string {
  return `${import.meta.env.BASE_URL}pieces/${set}/${file}.svg`;
}
