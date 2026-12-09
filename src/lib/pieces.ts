export const PIECE_SETS = [
  {
    id: "spatial",
    label: "Мягкие",
    name: "Spatial",
    author: "Maurizio Monge",
    license: "MIT",
    note: "Мягкая светотень, близко к современному «нео». Можно использовать в продукте: сохраните текст лицензии MIT.",
  },
  {
    id: "kiwen-suwi",
    label: "Плоские",
    name: "Kiwen Suwi",
    author: "neverRare",
    license: "CC BY 4.0",
    note: "Минималистичные контуры, хорошо читаются на маленькой доске. Можно использовать в продукте с указанием автора.",
  },
  {
    id: "chessnut",
    label: "Контур",
    name: "Chessnut",
    author: "Alexis Luengas",
    license: "Apache 2.0",
    note: "Чёткие контуры, самый устойчивый вид на маленьком размере. Можно использовать в продукте: сохраните лицензию Apache 2.0.",
  },
] as const;

export type PieceSetId = (typeof PIECE_SETS)[number]["id"];

export const DEFAULT_PIECE_SET: PieceSetId = "spatial";

const FILES = ["wK", "wQ", "wR", "wB", "wN", "wP", "bK", "bQ", "bR", "bB", "bN", "bP"] as const;

export function isPieceSet(value: unknown): value is PieceSetId {
  return PIECE_SETS.some((set) => set.id === value);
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
