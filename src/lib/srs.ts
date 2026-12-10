export type ReviewItem = { id: string; due: string; step: number };

const GAPS = [1, 3, 7];

export function scheduleReview(reviews: ReviewItem[], id: string, correct: boolean, today: string): ReviewItem[] {
  const rest = reviews.filter((item) => item.id !== id);
  if (correct) return rest;
  const prev = reviews.find((item) => item.id === id);
  const step = prev ? Math.min(2, prev.step + 1) : 0;
  return [...rest, { id, due: addIso(today, GAPS[step]), step }];
}

export function dueReviews(reviews: ReviewItem[], today: string): ReviewItem[] {
  return reviews.filter((item) => item.due <= today);
}

function addIso(key: string, days: number): string {
  const [y, m, d] = key.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + days);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}
