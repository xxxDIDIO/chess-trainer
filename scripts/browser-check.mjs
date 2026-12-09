import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { Chess } from "chess.js";

const base = process.env.APP_URL || "http://127.0.0.1:4173";
const shots = "/opt/cursor/artifacts";
const pack = JSON.parse(readFileSync(new URL("../public/puzzles.json", import.meta.url), "utf8"));
const puzzles = new Map(pack.puzzles.map((row) => [row[0], { fen: row[1], moves: String(row[2]).split(" ") }]));

const browser = await chromium.launch({
  executablePath: "/usr/local/bin/google-chrome",
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, locale: "ru-RU" });
const failures = [];

async function shot(name, fullPage = true) {
  await page.screenshot({ path: `${shots}/${name}.png`, fullPage });
}

async function check(name, fn) {
  try {
    await fn();
    console.log("ok", name);
  } catch (error) {
    failures.push(name);
    console.error("FAIL", name, error instanceof Error ? error.message : error);
    await page.screenshot({ path: `${shots}/fail_${name}.png`, fullPage: true }).catch(() => undefined);
  }
}

async function playUci(uci) {
  await page.locator(`[data-square="${uci.slice(0, 2)}"]`).click();
  await page.locator(`[data-square="${uci.slice(2, 4)}"]`).click();
  if (uci.length > 4) {
    const label = { q: "Ф", r: "Л", b: "С", n: "К" }[uci[4]];
    await page.getByRole("button", { name: label, exact: true }).click();
  }
}

function wrongUci(fen, expected) {
  const chess = new Chess(fen);
  const legal = chess.moves({ verbose: true });
  const move = legal.find((item) => {
    const uci = item.from + item.to + (item.promotion ?? "");
    return uci !== expected && !item.promotion;
  });
  return move ? move.from + move.to : null;
}

await check("today", async () => {
  await page.goto(base, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: /Привет, Егор/ }).waitFor();
  await page.getByText(/Рапид \d+/).waitFor({ timeout: 15000 });
  await shot("desktop_today");
  const box = await page.locator(".task").first().boundingBox();
  if (!box || box.height < 40) throw new Error("checklist row is missing");
});

await check("puzzle-solve", async () => {
  await page.goto(`${base}/puzzles`, { waitUntil: "networkidle" });
  await page.getByText("Твой ход", { exact: true }).waitFor({ timeout: 8000 });
  const frame = await page.locator(".board-frame").boundingBox();
  if (!frame || frame.height < 240) throw new Error(`board height ${frame?.height}`);
  const id = await page.locator("[data-puzzle-id]").getAttribute("data-puzzle-id");
  const puzzle = puzzles.get(id);
  if (!puzzle) throw new Error(`unknown puzzle ${id}`);
  const afterOpp = new Chess(puzzle.fen);
  const first = puzzle.moves[0];
  afterOpp.move({ from: first.slice(0, 2), to: first.slice(2, 4), promotion: first[4] });
  const bad = wrongUci(afterOpp.fen(), puzzle.moves[1]);
  if (bad) {
    await playUci(bad);
    await page.getByText(/Не так/).waitFor({ timeout: 4000 });
  }
  for (let index = 1; index < puzzle.moves.length; index += 2) {
    if (index > 1) await page.getByText("Твой ход", { exact: true }).waitFor({ timeout: 5000 });
    await playUci(puzzle.moves[index]);
  }
  await page.getByText("Верно", { exact: true }).waitFor({ timeout: 4000 });
  await shot("desktop_puzzles");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("egor-chess-v1")).days);
  const today = Object.keys(saved).sort().at(-1);
  if (!saved[today].puzzles.includes(id)) throw new Error("solve was not stored");
});

await check("rush", async () => {
  await page.goto(`${base}/rush`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Начать" }).click();
  await page.getByText("Твой ход", { exact: true }).waitFor({ timeout: 8000 });
  const id = await page.locator("[data-puzzle-id]").getAttribute("data-puzzle-id");
  const puzzle = puzzles.get(id);
  const afterOpp = new Chess(puzzle.fen);
  const first = puzzle.moves[0];
  afterOpp.move({ from: first.slice(0, 2), to: first.slice(2, 4), promotion: first[4] });
  const bad = wrongUci(afterOpp.fen(), puzzle.moves[1]);
  if (!bad) throw new Error("no wrong move");
  await playUci(bad);
  await page.locator(".strikes i.used").waitFor({ timeout: 4000 });
  await shot("desktop_rush");
  await page.getByRole("button", { name: "Закончить" }).click();
  await page.getByText("Результат").waitFor();
});

await check("mates", async () => {
  await page.goto(`${base}/mates`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Ловушка на пат" }).click();
  await playUci("d6b6");
  await page.getByRole("status").filter({ hasText: "Пат" }).waitFor({ timeout: 4000 });
  await shot("desktop_mates_stalemate");
  await page.getByRole("button", { name: "Мат в 1" }).click();
  await playUci("b6b7");
  await page.locator(".status", { hasText: "Мат за" }).waitFor({ timeout: 4000 });
  await page.getByRole("button", { name: "Случайная" }).click();
  await page.locator("[data-fen]").waitFor();
  const start = await page.locator("[data-fen]").getAttribute("data-fen");
  const chess = new Chess(start);
  const quiet = chess.moves({ verbose: true }).find((move) => {
    const copy = new Chess(start);
    copy.move(move);
    return !copy.isGameOver() && !move.promotion;
  });
  if (!quiet) throw new Error("no quiet move");
  await playUci(quiet.from + quiet.to);
  await page.getByText("Твой ход", { exact: true }).waitFor({ timeout: 20000 });
  const after = await page.locator("[data-fen]").getAttribute("data-fen");
  if (after === start) throw new Error("engine did not move");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("egor-chess-v1")));
  const now = new Date();
  const key = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const day = saved.days[key];
  if (!day || day.mateStalemates < 1 || day.mateQueen < 1) throw new Error(`mate counts ${day?.mateQueen}/${day?.mateStalemates}`);
});

await check("openings", async () => {
  await page.goto(`${base}/openings`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Итальянская", exact: true }).click();
  await page.locator(".moves button").first().waitFor({ timeout: 15000 });
  const text = await page.locator(".moves").innerText();
  if (!text.includes("%")) throw new Error(text.slice(0, 180));
  await page.locator(".moves button").first().click();
  await shot("desktop_openings");
  await page.getByRole("button", { name: "Линии" }).click();
  await page.getByText("Твой ход", { exact: true }).waitFor({ timeout: 4000 });
  await playUci("e2e4");
  await page.getByText("Ход соперника").waitFor({ timeout: 4000 });
});

await check("review", async () => {
  await page.goto(`${base}/games`, { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "Разобрать" }).first().waitFor({ timeout: 15000 });
  await shot("desktop_games");
  await page.getByRole("link", { name: "Разобрать" }).first().click();
  await page.getByText(/Разбор [1-9]/).waitFor({ timeout: 25000 });
  await page.getByRole("button", { name: "Дальше" }).click();
  await shot("desktop_review");
});

await check("lessons-rating", async () => {
  await page.goto(`${base}/lessons/hanging`, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Висячие фигуры" }).waitFor();
  await shot("desktop_lesson");
  await page.getByRole("button", { name: "Урок пройден" }).click();
  await page.goto(`${base}/rating`, { waitUntil: "networkidle" });
  await page.getByLabel("Своя цифра").fill("461");
  await page.getByRole("button", { name: "Записать вручную" }).click();
  await page.locator(".big-score", { hasText: "461" }).waitFor();
  await page.reload({ waitUntil: "networkidle" });
  await page.locator(".big-score", { hasText: "461" }).waitFor();
  await shot("desktop_rating");
  await page.goto(`${base}/settings`, { waitUntil: "networkidle" });
  await shot("desktop_settings");
});

await page.setViewportSize({ width: 390, height: 844 });
await check("mobile", async () => {
  await page.goto(base, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: /Привет, Егор/ }).waitFor();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (overflow > 8) throw new Error(`today overflow ${overflow}`);
  await shot("mobile_today", false);
  await page.goto(`${base}/puzzles?mode=themed`, { waitUntil: "networkidle" });
  await page.getByText("Твой ход", { exact: true }).waitFor({ timeout: 8000 });
  const board = await page.locator(".board-frame").boundingBox();
  if (!board || board.width > 390 || board.height < 240) throw new Error(`mobile board ${board?.width}x${board?.height}`);
  await shot("mobile_puzzles", false);
  await page.goto(`${base}/mates`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Мат в 1" }).click();
  await shot("mobile_mates", false);
  await page.goto(`${base}/openings`, { waitUntil: "networkidle" });
  await page.locator(".moves button").first().waitFor({ timeout: 15000 });
  await shot("mobile_openings", false);
  await page.goto(`${base}/games`, { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "Разобрать" }).first().waitFor({ timeout: 15000 });
  const gamesOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (gamesOverflow > 8) throw new Error(`games overflow ${gamesOverflow}`);
  await shot("mobile_games", false);
  await page.getByRole("link", { name: "Разобрать" }).first().click();
  await page.getByText(/Разбор [1-9]/).waitFor({ timeout: 25000 });
  const reviewOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (reviewOverflow > 8) throw new Error(`review overflow ${reviewOverflow}`);
  await shot("mobile_review", false);
  await page.getByRole("button", { name: "Ещё" }).click();
  await page.getByRole("dialog", { name: "Разделы" }).waitFor();
  await shot("mobile_more");
});

await browser.close();
if (failures.length) {
  console.error("failed:", failures.join(", "));
  process.exit(1);
}
console.log("browser checks passed");
