export const EXPLORER_RATINGS = [0, 1000, 1200, 1400, 1600, 1800, 2000, 2200, 2500];

export type ExplorerMove = {
  uci: string;
  san: string;
  white: number;
  draws: number;
  black: number;
  averageRating?: number;
  opening?: { eco?: string; name?: string } | null;
};

export type ExplorerData = {
  white: number;
  draws: number;
  black: number;
  moves: ExplorerMove[];
  opening?: { eco?: string; name?: string } | null;
};

const NAMES: [string, string][] = [
  ["Italian Game", "Итальянская партия"],
  ["Giuoco Piano", "Тихий итальянский"],
  ["Two Knights Defense", "Защита двух коней"],
  ["Ruy Lopez", "Испанская партия"],
  ["Scotch Game", "Шотландская партия"],
  ["Philidor Defense", "Защита Филидора"],
  ["Petrov", "Русская партия"],
  ["Russian Game", "Русская партия"],
  ["King's Pawn Game", "Королевская пешка"],
  ["Queen's Pawn Game", "Ферзевая пешка"],
  ["Queen's Gambit", "Ферзевый гамбит"],
  ["Scandinavian Defense", "Скандинавская защита"],
  ["Center Game", "Центральный дебют"],
  ["Bishop's Opening", "Дебют слона"],
  ["Vienna Game", "Венская партия"],
  ["Four Knights Game", "Четыре коня"],
  ["London System", "Лондонская система"],
  ["Slav Defense", "Славянская защита"],
  ["French Defense", "Французская защита"],
  ["Caro-Kann", "Защита Каро—Канн"],
  ["Sicilian", "Сицилианская защита"],
  ["Pirc Defense", "Защита Пирца"],
  ["English Opening", "Английское начало"],
];

export function openingRu(name?: string | null): string {
  if (!name) return "Начало партии";
  const found = NAMES.find(([english]) => name.startsWith(english));
  return found ? found[1] : name;
}

export function ratingChipLabel(rating: number): string {
  if (rating === 0) return "<1000";
  return String(rating);
}

export function explorerUrl(options: { source: "masters" | "lichess"; play: string[]; ratings: number[] }): string {
  const params = new URLSearchParams();
  params.set("moves", "12");
  params.set("topGames", "0");
  params.set("recentGames", "0");
  if (options.play.length > 0) params.set("play", options.play.join(","));
  if (options.source === "masters") return `https://explorer.lichess.ovh/masters?${params.toString()}`;
  params.set("variant", "standard");
  params.set("speeds", "rapid,classical");
  params.set("ratings", (options.ratings.length > 0 ? options.ratings : [0, 1000, 1200]).join(","));
  return `https://explorer.lichess.ovh/lichess?${params.toString()}`;
}

export async function fetchExplorer(options: {
  source: "masters" | "lichess";
  play: string[];
  ratings: number[];
  token?: string;
  signal?: AbortSignal;
}): Promise<ExplorerData> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (options.source === "lichess" && options.token) headers.Authorization = `Bearer ${options.token}`;
  const response = await fetch(explorerUrl(options), { headers, signal: options.signal });
  if (!response.ok) {
    const error = new Error(String(response.status));
    (error as Error & { status?: number }).status = response.status;
    throw error;
  }
  const data = (await response.json()) as ExplorerData;
  const moves = Array.isArray(data.moves) ? data.moves : [];
  return {
    white: data.white ?? 0,
    draws: data.draws ?? 0,
    black: data.black ?? 0,
    opening: data.opening ?? null,
    moves: moves
      .filter((move) => move && typeof move.uci === "string")
      .sort((a, b) => b.white + b.draws + b.black - (a.white + a.draws + a.black)),
  };
}

export function explorerError(error: unknown): string {
  const status = typeof error === "object" && error && "status" in error ? Number((error as { status: number }).status) : 0;
  if (status === 401) return "Токен Lichess не подошёл. Создай новый в настройках.";
  if (status === 429) return "Lichess просит подождать минуту и открыть позицию снова.";
  return "База дебютов сейчас не отвечает.";
}
