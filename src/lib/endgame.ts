export type EndgameGroup = "queen" | "rook" | "bishop" | "pawn";
export type EndgameLevel = "easy" | "hard";

export type EndgameDrill = {
  id: string;
  title: string;
  fen: string;
  hint: string;
  group: EndgameGroup;
  level: EndgameLevel;
};

export const ENDGAME_GROUPS: { id: "all" | EndgameGroup; label: string }[] = [
  { id: "all", label: "Все" },
  { id: "queen", label: "Ферзь" },
  { id: "rook", label: "Ладья" },
  { id: "bishop", label: "Слон" },
  { id: "pawn", label: "Пешка" },
];

export const ENDGAME_LEVELS: { id: "all" | EndgameLevel; label: string }[] = [
  { id: "all", label: "Любая" },
  { id: "easy", label: "Проще" },
  { id: "hard", label: "Сложнее" },
];

export const ENDGAMES: EndgameDrill[] = [
  {
    id: "queen",
    title: "Мат ферзём",
    group: "queen",
    level: "easy",
    fen: "4k3/8/4K3/8/8/8/8/4Q3 w - - 0 1",
    hint: "Король отрезает чёрного, ферзь даёт мат с края. Не ставь ферзя вплотную без защиты.",
  },
  {
    id: "queen-pawn",
    title: "Ферзь против пешки",
    group: "queen",
    level: "easy",
    fen: "8/8/8/8/8/6k1/6p1/5QK1 w - - 0 1",
    hint: "Пешка на предпоследней и её держит король. Не бери её сразу: дай шах и забери, когда король отойдёт.",
  },
  {
    id: "queen-rook",
    title: "Ферзь против ладьи",
    group: "queen",
    level: "hard",
    fen: "4k3/8/4K3/8/8/8/8/4Q2r w - - 0 1",
    hint: "Ферзь выигрывает у ладьи, но ладья может дать вечный шах. Не подставляй ферзя и отрезай короля.",
  },
  {
    id: "rook",
    title: "Мат ладьёй",
    group: "rook",
    level: "easy",
    fen: "4k3/8/4K3/8/8/8/8/4R3 w - - 0 1",
    hint: "Отрежь короля ладьёй по линии, свой король держит оппозицию, мат с края.",
  },
  {
    id: "two-rooks",
    title: "Мат двумя ладьями",
    group: "rook",
    level: "easy",
    fen: "6k1/8/8/8/8/8/8/R3K2R w - - 0 1",
    hint: "Ладьи по очереди отрезают короля. Не ставь их на соседнюю линию, где король их съест.",
  },
  {
    id: "lucena",
    title: "Ладейное: Лусена",
    group: "rook",
    level: "hard",
    fen: "3K4/3P1k2/8/8/8/8/3R4/r7 w - - 0 1",
    hint: "Пешка на седьмой, свой король впереди. Уведи короля соперника шахом и построй мост ладьёй, чтобы пешка прошла.",
  },
  {
    id: "philidor",
    title: "Ладейное: Филидор",
    group: "rook",
    level: "hard",
    fen: "4k3/8/4R3/3p4/8/8/4K3/r7 w - - 0 1",
    hint: "Защита. Держи ладью на шестой горизонтали, чтобы король соперника не подошёл. Сзади пешки вставай только когда она пошла далеко.",
  },
  {
    id: "bishops",
    title: "Мат двумя слонами",
    group: "bishop",
    level: "hard",
    fen: "k7/8/1K6/8/8/8/8/2B2B2 w - - 0 1",
    hint: "Слоны держат соседние диагонали и отрезают короля. Загоняй его в угол своим королём.",
  },
  {
    id: "bishop-knight",
    title: "Слон и конь",
    group: "bishop",
    level: "hard",
    fen: "6k1/8/6K1/8/8/2B5/8/6N1 w - - 0 1",
    hint: "Долгий мат. Гони короля в угол того цвета, который держит слон. Здесь это угол h8.",
  },
  {
    id: "pawn",
    title: "Король и пешка",
    group: "pawn",
    level: "easy",
    fen: "8/4k3/8/4P3/4K3/8/8/8 w - - 0 1",
    hint: "Веди пешку, король занимает оппозицию. Если король соперника встал напротив, не двигай пешку слишком рано.",
  },
  {
    id: "opposition",
    title: "Оппозиция",
    group: "pawn",
    level: "easy",
    fen: "8/4k3/8/4K3/8/4P3/8/8 w - - 0 1",
    hint: "Короли друг напротив друга, пешка ещё сзади. Обойди королём, не толкай пешку, пока король не занял ключевое поле.",
  },
  {
    id: "opposition-near",
    title: "Король напротив пешки",
    group: "pawn",
    level: "easy",
    fen: "8/8/4k3/8/4P3/4K3/8/8 w - - 0 1",
    hint: "Чёрный король стоит напротив пешки. Если толкнуть её сразу, часто ничья. Сначала обойди королём.",
  },
  {
    id: "opposition-side",
    title: "Обход сбоку",
    group: "pawn",
    level: "hard",
    fen: "8/8/8/3k4/8/3P4/3K4/8 w - - 0 1",
    hint: "Король соперника сбоку. Займи оппозицию или обойди на ключевое поле перед пешкой.",
  },
];
