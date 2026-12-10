const FILES = "abcdefgh";

const KNIGHT = [
  [1, 2],
  [2, 1],
  [-1, 2],
  [-2, 1],
  [1, -2],
  [2, -1],
  [-1, -2],
  [-2, -1],
];

export function squareName(file: number, rank: number): string {
  return `${FILES[file]}${rank + 1}`;
}

export function parseSquare(name: string): { file: number; rank: number } | null {
  if (!/^[a-h][1-8]$/.test(name)) return null;
  return { file: FILES.indexOf(name[0]), rank: Number(name[1]) - 1 };
}

export function knightAttacks(square: string): string[] {
  const at = parseSquare(square);
  if (!at) return [];
  const out: string[] = [];
  for (const [df, dr] of KNIGHT) {
    const file = at.file + df;
    const rank = at.rank + dr;
    if (file >= 0 && file < 8 && rank >= 0 && rank < 8) out.push(squareName(file, rank));
  }
  return out.sort();
}

export function randomSquare(rand = Math.random): string {
  return squareName(Math.floor(rand() * 8), Math.floor(rand() * 8));
}

/** Squares in board order: rank 8 on top for White, rank 1 on top for Black. Files run left to right from that side. */
export function boardSquares(side: "w" | "b"): string[] {
  const files = side === "w" ? [..."abcdefgh"] : [..."hgfedcba"];
  const ranks = side === "w" ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8];
  return ranks.flatMap((rank) => files.map((file) => `${file}${rank}`));
}

export function boardFiles(side: "w" | "b"): string[] {
  return side === "w" ? [..."abcdefgh"] : [..."hgfedcba"];
}

export function boardRanks(side: "w" | "b"): number[] {
  return side === "w" ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8];
}

export const VISION_ABOUT = {
  name: {
    kind: "idea" as const,
    title: "Имена клеток",
    text: "Клетка называется буквой вертикали и номером горизонтали. У белых a1 слева внизу, h8 справа вверху. Найди клетку из задания по этим подписям.",
  },
  knight: {
    kind: "plan" as const,
    title: "Ход конём",
    text: "Конь ходит буквой Г: две клетки прямо и одна вбок. Он перепрыгивает через фигуры. Отметь все такие клетки, которые ещё на доске.",
  },
};
