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
  reduceMotion: boolean;
  volume: number;
  premove: boolean;
  dailyGoal: number;
  puzzleRd: number;
  focusCount: number;
  focusMs: number;
};

export type PuzzleAttempt = { date: string; ok: boolean; ms: number; rating: number };

export type ReviewItem = { id: string; due: string; step: number };

export type FocusMove = {
  ply: number;
  san: string;
  uci: string;
  best: string;
  mark: "best" | "good" | "inaccuracy" | "mistake" | "blunder";
  accuracy: number;
  tags: string[];
  fen: string;
};

export type FocusGame = {
  id: string;
  opening: string;
  you: "w" | "b";
  white: string;
  black: string;
  accuracy: number;
  result: string;
  sans: string[];
  moves: FocusMove[];
};

export type FocusTop = {
  key: string;
  title: string;
  meaning: string;
  fix: string;
  count: number;
  delta: string;
  href: string;
};

export type FocusReport = {
  at: string;
  name: string;
  source: "chesscom" | "lichess";
  lines: string[];
  themes: string[];
  games: number;
  accuracy: number;
  samples: number;
  counts: Record<string, number>;
  deltas: string[];
  top: FocusTop[];
  openings: { name: string; wins: number; losses: number; draws: number }[];
  list: { id: string; opening: string; you: "w" | "b"; accuracy: number; result: string }[];
};

export type LineRecord = {
  studied: boolean;
  cleanRuns: number;
  cleanDays: string[];
  due: string;
};

export type CourseProgress = {
  practiced: string[];
  lines: Record<string, LineRecord>;
};

export type AppState = {
  settings: Settings;
  days: Record<string, DayLog>;
  themeStats: Record<string, ThemeStat>;
  rushBest: number;
  rushHistory: { date: string; score: number }[];
  ratings: RatingPoint[];
  seenPuzzles: string[];
  attempts: PuzzleAttempt[];
  reviews: ReviewItem[];
  focusReport: FocusReport | null;
  focusGames: Record<string, FocusGame>;
  personalPuzzles: Puzzle[];
  course: CourseProgress;
};

export type Puzzle = {
  id: string;
  fen: string;
  moves: string[];
  rating: number;
  themes: string[];
  /** The solver moves first. Used for mistakes taken from the player's own games. */
  userFirst?: boolean;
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
