import type { DayLog } from "../types";

export type PuzzleSession = {
  failed: boolean;
  solved: boolean;
  revealed: boolean;
};

export function freshSession(): PuzzleSession {
  return { failed: false, solved: false, revealed: false };
}

/** A wrong move stays on this puzzle. Rating and repetition fail only the first time. */
export function wrongMove(session: PuzzleSession): { session: PuzzleSession; countFail: boolean } {
  return {
    session: { ...session, failed: true },
    countFail: !session.failed && !session.solved && !session.revealed,
  };
}

/** A correct move continues the line. Success is recorded only at the end of a clean line. */
export function rightMove(session: PuzzleSession, isLast: boolean): { session: PuzzleSession; countSuccess: boolean; done: boolean } {
  if (!isLast) return { session, countSuccess: false, done: false };
  return {
    session: { ...session, solved: true },
    countSuccess: !session.failed && !session.revealed,
    done: true,
  };
}

export function showSolution(session: PuzzleSession): PuzzleSession {
  return { ...session, revealed: true };
}

export function solvedToday(day: DayLog | undefined): number {
  if (!day) return 0;
  return new Set([...day.puzzles, ...day.themed, ...day.extra]).size;
}
