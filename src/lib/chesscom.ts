import type { ChessComGame } from "../types";
import { dateKeyFromUnix } from "./dates";

const memory = new Map<string, ChessComGame>();
const CACHE_KEY = "egor-chesscom-v1";

export type ChessBundle = { games: ChessComGame[]; rating: number | null; stale?: boolean };

let cache: { username: string; at: number; bundle: ChessBundle } | null = null;
let inflight: { username: string; promise: Promise<ChessBundle> } | null = null;

export function isTenMinute(timeControl: string): boolean {
  return timeControl === "600" || timeControl === "600+0";
}

export function timeControlLabel(timeControl: string): string {
  if (isTenMinute(timeControl)) return "10 минут";
  const match = /^(\d+)(?:\+(\d+))?$/.exec(timeControl);
  if (!match) return timeControl;
  const minutes = Math.round(Number(match[1]) / 60);
  const increment = Number(match[2] ?? 0);
  return increment ? `${minutes}+${increment}` : `${minutes} мин`;
}

export function resultLabel(result: string): { text: string; tone: "ok" | "bad" | "mid" } {
  if (result === "win") return { text: "победа", tone: "ok" };
  if (["agreed", "repetition", "stalemate", "insufficient", "50move", "timevsinsufficient"].includes(result)) {
    return { text: "ничья", tone: "mid" };
  }
  return { text: "поражение", tone: "bad" };
}

export function playerSide(game: ChessComGame, username: string): "w" | "b" | null {
  if (game.white.username.toLowerCase() === username.toLowerCase()) return "w";
  if (game.black.username.toLowerCase() === username.toLowerCase()) return "b";
  return null;
}

export function rememberGames(games: ChessComGame[]): void {
  for (const game of games) memory.set(game.uuid, game);
  try {
    sessionStorage.setItem("egor-games-cache", JSON.stringify([...memory.values()].slice(-80)));
  } catch {
    /* private mode or a full quota */
  }
}

export function recallGame(uuid: string): ChessComGame | null {
  const known = memory.get(uuid);
  if (known) return known;
  try {
    const raw = sessionStorage.getItem("egor-games-cache");
    if (!raw) return null;
    const games = JSON.parse(raw) as ChessComGame[];
    if (!Array.isArray(games)) return null;
    for (const game of games) {
      if (game?.uuid) memory.set(game.uuid, game);
    }
    return memory.get(uuid) ?? null;
  } catch {
    return null;
  }
}

export function chessSources(path: string): string[] {
  const base = import.meta.env.BASE_URL || "/";
  const root = base.endsWith("/") ? base.slice(0, -1) : base;
  const query = encodeURIComponent(path);
  return [
    `https://api.chess.com${path}`,
    `${root}/chesscom${path}`,
    `${root}/api/chess?path=${query}`,
  ];
}

async function fetchJsonOnce(url: string): Promise<unknown> {
  const response = await fetch(url, { headers: { Accept: "application/json" } });
  if (!response.ok) {
    const error = new Error(String(response.status));
    (error as Error & { status?: number }).status = response.status;
    throw error;
  }
  const data = await response.json();
  if (data && typeof data === "object" && "error" in data && !("archives" in data) && !("games" in data) && !("chess_rapid" in data)) {
    throw Object.assign(new Error("bad"), { status: Number((data as { error: number }).error) || 502 });
  }
  return data;
}

export async function fetchChessPath(path: string): Promise<unknown> {
  let last: unknown = new Error("chess.com");
  for (const url of chessSources(path)) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        return await fetchJsonOnce(url);
      } catch (error) {
        last = error;
        const status = typeof error === "object" && error && "status" in error ? Number((error as { status: number }).status) : 0;
        if (attempt === 0 && (status === 403 || status === 429 || status >= 500 || status === 0)) {
          await new Promise((resolve) => setTimeout(resolve, 400));
          continue;
        }
        break;
      }
    }
  }
  throw last;
}

function readStored(username: string): ChessBundle | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as { username?: string; games?: ChessComGame[]; rating?: number | null };
    if (data.username?.toLowerCase() !== username.toLowerCase() || !Array.isArray(data.games)) return null;
    return { games: data.games, rating: typeof data.rating === "number" ? data.rating : null, stale: true };
  } catch {
    return null;
  }
}

function writeStored(username: string, bundle: ChessBundle): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ username, games: bundle.games, rating: bundle.rating, at: Date.now() }));
  } catch {
    /* ignore quota */
  }
}

export function chessComError(error: unknown): string {
  const status = typeof error === "object" && error && "status" in error ? Number((error as { status: number }).status) : 0;
  if (status === 404) return "Игрок не найден. Проверь имя в настройках.";
  if (status === 429) return "chess.com просит подождать минуту.";
  return "chess.com не ответил. Рейтинг можно вписать вручную, партии — отметить галочкой.";
}

function toPath(url: string): string {
  if (url.startsWith("https://api.chess.com")) return url.slice("https://api.chess.com".length);
  if (url.startsWith("/chesscom")) return url.slice("/chesscom".length);
  return url;
}

async function fetchBundle(username: string): Promise<ChessBundle> {
  const safe = encodeURIComponent(username);
  const [archivesRaw, statsRaw] = await Promise.all([
    fetchChessPath(`/pub/player/${safe}/games/archives`),
    fetchChessPath(`/pub/player/${safe}/stats`).catch(() => null),
  ]);
  const archives = (archivesRaw as { archives?: string[] }).archives ?? [];
  const months = archives.slice(-2);
  const packs = await Promise.all(months.map((url) => fetchChessPath(toPath(url)).catch(() => ({ games: [] }))));
  const games = packs
    .flatMap((pack) => ((pack as { games?: ChessComGame[] }).games ?? []))
    .filter((game) => game && typeof game.pgn === "string" && typeof game.url === "string")
    .sort((a, b) => b.end_time - a.end_time);
  rememberGames(games);
  const rating = (statsRaw as { chess_rapid?: { last?: { rating?: number } } } | null)?.chess_rapid?.last?.rating;
  const bundle: ChessBundle = { games, rating: typeof rating === "number" ? rating : null };
  writeStored(username, bundle);
  return bundle;
}

export function loadChessCom(username: string, force = false): Promise<ChessBundle> {
  const key = username.toLowerCase();
  if (!force && cache && cache.username === key && Date.now() - cache.at < 60_000) {
    return Promise.resolve(cache.bundle);
  }
  if (!force && inflight && inflight.username === key) return inflight.promise;
  const promise = fetchBundle(username)
    .then((bundle) => {
      cache = { username: key, at: Date.now(), bundle };
      inflight = null;
      return bundle;
    })
    .catch((error) => {
      inflight = null;
      const stored = readStored(username);
      if (stored) return stored;
      throw error;
    });
  inflight = { username: key, promise };
  return promise;
}

export function tenMinuteOnDate(games: ChessComGame[], date: string): ChessComGame[] {
  return games.filter((game) => isTenMinute(game.time_control) && dateKeyFromUnix(game.end_time) === date);
}
