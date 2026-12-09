export type ItemId =
  | "puzzles"
  | "themed"
  | "rush"
  | "lesson"
  | "openings"
  | "games"
  | "review"
  | "mates"
  | "extra"
  | "rating";

export type Targets = {
  puzzles: number;
  themed: number;
  extra: number;
  games: number;
  mateQueen: number;
  mateRook: number;
};

export type ManualFlags = Partial<Record<ItemId, boolean>>;

export type DayLog = {
  puzzles: string[];
  themed: string[];
  extra: string[];
  rushPlays: number;
  rushBestToday: number;
  lessonId: string | null;
  linesDone: string[];
  mateQueen: number;
  mateRook: number;
  mateStalemates: number;
  reviewed: string[];
  gamesSeen: string[];
  ratingLogged: boolean;
  manual: ManualFlags;
};

export type ThemeStat = { solved: number; failed: number };

export type RatingPoint = {
  date: string;
  rating: number;
  source: "auto" | "manual";
};

export type Settings = {
  username: string;
  lichessUsername: string;
  lichessToken: string;
  explorerRatings: number[];
  targets: Targets;
  puzzleRating: number;
  appearance: "dark" | "light";
  boardTheme: "green" | "brown" | "blue" | "wood";
  pieceSet: "cburnett" | "kiwen-suwi" | "chessnut";
  sound: boolean;
  volume: number;
  premove: boolean;
};

export type AppState = {
  settings: Settings;
  days: Record<string, DayLog>;
  themeStats: Record<string, ThemeStat>;
  rushBest: number;
  rushHistory: { date: string; score: number }[];
  ratings: RatingPoint[];
  seenPuzzles: string[];
};

export type Puzzle = {
  id: string;
  fen: string;
  moves: string[];
  rating: number;
  themes: string[];
};

export type ChessComPlayer = {
  username: string;
  rating: number;
  result: string;
};

export type ChessComGame = {
  url: string;
  uuid: string;
  pgn: string;
  time_class: string;
  time_control: string;
  end_time: number;
  white: ChessComPlayer;
  black: ChessComPlayer;
  accuracies?: { white?: number; black?: number };
};
