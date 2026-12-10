const Q = Math.LN10 / 400;

function g(rd: number): number {
  return 1 / Math.sqrt(1 + (3 * Q * Q * rd * rd) / (Math.PI * Math.PI));
}

/** A small Glicko step. The puzzle's own uncertainty is treated as modest. */
export function glickoLite(rating: number, rd: number, puzzle: number, correct: boolean): { rating: number; rd: number } {
  const safeRd = Math.max(60, Math.min(350, rd || 180));
  const scale = g(80);
  const expected = 1 / (1 + 10 ** ((-scale * (rating - puzzle)) / 400));
  const score = correct ? 1 : 0;
  const d2 = 1 / (Q * Q * scale * scale * expected * (1 - expected));
  const next = rating + (Q / (1 / (safeRd * safeRd) + 1 / d2)) * scale * (score - expected);
  const nextRd = Math.sqrt(1 / (1 / (safeRd * safeRd) + 1 / d2));
  return {
    rating: Math.round(Math.max(400, Math.min(1800, next))),
    rd: Math.round(Math.max(60, Math.min(350, nextRd))),
  };
}
