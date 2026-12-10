import { expect, test, type Page } from "@playwright/test";
import { Chess } from "chess.js";
import { OPENING_COURSES } from "../src/openings/catalog";
import type { CourseLine, OpeningCourse } from "../src/openings/italian";
import { sanToRu } from "../src/lib/notation";
import { completionActions, type LessonMode } from "../src/lib/coursestart";

async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

async function clickSquare(page: Page, square: string, orientation: "white" | "black") {
  const board = page.locator("cg-board");
  const box = await board.boundingBox();
  if (!box) throw new Error("доска не видна");
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]) - 1;
  const x = orientation === "white" ? file : 7 - file;
  const y = orientation === "white" ? 7 - rank : rank;
  await page.mouse.click(box.x + ((x + 0.5) * box.width) / 8, box.y + ((y + 0.5) * box.height) / 8);
}

async function playSan(page: Page, san: string) {
  const fen = await page.locator("[data-fen]").getAttribute("data-fen");
  const orientation = (await page.locator("[data-orientation]").getAttribute("data-orientation")) as "white" | "black";
  const chess = new Chess(fen ?? undefined);
  const move = chess.move(san);
  if (!move) throw new Error(`не сыграть ${san} из ${fen}`);
  await clickSquare(page, move.from, orientation);
  await page.waitForTimeout(30);
  await clickSquare(page, move.to, orientation);
}

async function openChapter(page: Page, course: OpeningCourse, line: CourseLine, mode: LessonMode) {
  await page.goto(`/openings/${course.id}?fast=1`);
  await page.locator(`[data-mode-choice="${mode}"]`).click();
  await page.locator(`[data-chapter="${line.id}"]`).click();
  await expect(page.locator("[data-lesson]")).toBeVisible();
  await expect(page.locator("[data-orientation]")).toHaveAttribute("data-orientation", course.color === "b" ? "black" : "white");
}

async function dismissCelebrate(page: Page) {
  const next = page.getByRole("button", { name: "Дальше" });
  if (await next.count()) {
    await page.waitForTimeout(500);
    await next.click();
  }
}

async function playScripted(page: Page, line: CourseLine, secret: boolean) {
  for (let index = 0; index < line.moves.length; index += 1) {
    const step = line.moves[index];
    if (step.actor === "opp") {
      await page.waitForFunction((ply) => Number(document.querySelector("[data-lesson]")?.getAttribute("data-ply")) > ply, index);
      continue;
    }
    await page.waitForFunction((ply) => {
      const lesson = document.querySelector("[data-lesson]");
      return lesson?.getAttribute("data-ply") === String(ply) && lesson.getAttribute("data-actor") === "you";
    }, index);
    if (secret) {
      await expect(page.locator(".move-list button")).toHaveCount(index);
      await expect(page.locator(".hint-mark")).toHaveCount(0);
    }
    await playSan(page, step.san);
  }
  await expect(page.locator(".completion-card")).toBeVisible();
  await dismissCelebrate(page);
}

test("memory hint covers only the mistaken move", async ({ page }) => {
  const course = OPENING_COURSES[0];
  const line = course.lines[0];
  await openChapter(page, course, line, "practice");
  await page.waitForFunction(() => document.querySelector("[data-lesson]")?.getAttribute("data-actor") === "you");
  const answer = line.moves.find((move) => move.actor === "you")!;
  await expect(page.locator(".move-list")).not.toContainText(sanToRu(answer.san));
  await expect(page.locator(".hint-mark")).toHaveCount(0);
  await playSan(page, "a3");
  await expect(page.locator(".board-side")).toContainText("Неверно");
  await expect(page.locator(".board-side")).not.toContainText(sanToRu(answer.san));
  await expect(page.locator(".hint-mark")).toHaveCount(1);
  await expect(page.locator(".hint-mark polygon")).toHaveCount(0);
  await page.getByRole("button", { name: "Показать ход" }).click();
  await expect(page.locator(".hint-mark polygon")).toHaveCount(1);
  await playSan(page, answer.san);
  const nextUser = line.moves.filter((move) => move.actor === "you")[1];
  await page.waitForFunction(() => document.querySelector("[data-lesson]")?.getAttribute("data-hint") === "0" && document.querySelector("[data-lesson]")?.getAttribute("data-actor") === "you");
  await expect(page.locator(".hint-mark")).toHaveCount(0);
  await expect(page.locator(".move-list")).not.toContainText(sanToRu(nextUser.san));
  await expect(page.locator(".board-side")).toContainText("Найди ход сам");
});

for (const course of OPENING_COURSES) {
  for (const mode of ["learn", "practice"] as const) {
    test(`${course.id} ${mode}: every chapter plays to the end`, async ({ page }) => {
      for (const line of course.lines) {
        await openChapter(page, course, line, mode);
        await playScripted(page, line, mode === "practice");
        const labels = completionActions({
          mode,
          hasNext: line.id !== course.lines[course.lines.length - 1].id,
          hasDeviations: course.deviations.length > 0,
          otherTitle: "x",
        }).map((action) => action.label);
        for (const label of labels) {
          if (label === "x") continue;
          await expect(page.locator(".completion-card")).toContainText(label === "x" ? "" : label);
        }
      }
    });
  }

  test(`${course.id} odd: every sideline plays to the end`, async ({ page }) => {
    for (const line of course.deviations) {
      await openChapter(page, course, line, "odd");
      await playScripted(page, line, true);
      await expect(page.locator(".completion-card")).toContainText("Пройти ещё раз");
    }
  });

  test(`${course.id} explore: every chapter reaches the book ending`, async ({ page }) => {
    for (const line of course.lines) {
      await openChapter(page, course, line, "explore");
      for (let step = 0; step < line.moves.length; step += 1) {
        await page.getByRole("button", { name: "Вперёд" }).click();
      }
      await expect(page.locator(".completion-card")).toBeVisible();
      await expect(page.locator(".completion-card")).toContainText("Закрепить по памяти");
    }
  });
}

test("completion buttons open the next chapter, memory mode, and the menu", async ({ page }) => {
  const course = OPENING_COURSES[1];
  const line = course.lines[0];
  await openChapter(page, course, line, "learn");
  await playScripted(page, line, false);
  await page.getByRole("button", { name: "Закрепить по памяти" }).click();
  await expect(page.locator("[data-mode]")).toHaveAttribute("data-mode", "practice");
  await expect(page.locator("[data-secret]")).toHaveAttribute("data-secret", "1");
  await page.getByRole("button", { name: "К главам" }).click();
  await expect(page.getByRole("heading", { name: course.title })).toBeVisible();
  await page.locator(`[data-chapter="${line.id}"]`).click();
  await playScripted(page, line, true);
  await page.getByRole("button", { name: "Следующая глава" }).click();
  await expect(page.locator("h1")).toHaveText(course.lines[1].title);
});

test("studied status stays after reload", async ({ page }) => {
  const course = OPENING_COURSES[0];
  const line = course.lines[0];
  await openChapter(page, course, line, "learn");
  await playScripted(page, line, false);
  await page.reload();
  await expect(page.locator(`[data-chapter="${line.id}"]`)).toContainText("изучено");
});

test("opening pages do not scroll sideways", async ({ page }) => {
  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: width === 360 ? 740 : 800 });
    await page.goto("/openings?fast=1");
    await noHorizontalScroll(page);
    await page.goto("/openings/kid?fast=1");
    await noHorizontalScroll(page);
    await page.locator("[data-chapter]").first().click();
    await expect(page.locator("[data-lesson]")).toBeVisible();
    await noHorizontalScroll(page);
  }
});

test("other sections still open", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Привет/ })).toBeVisible();
  await page.goto("/mates");
  await expect(page.getByRole("heading", { name: "Маты" })).toBeVisible();
  await expect(page.locator("cg-board")).toBeVisible();
  await expect(page.getByRole("button", { name: "Случайная" })).toHaveClass(/active/);
  await page.goto("/endgame");
  await expect(page.getByRole("heading", { name: "Окончания" })).toBeVisible();
  await page.getByRole("button", { name: "Ферзь", exact: true }).click();
  await expect(page.getByRole("button", { name: "Мат ферзём" })).toBeVisible();
  await page.goto("/vision");
  await expect(page.getByRole("button", { name: "a8" })).toBeVisible();
  await page.getByRole("button", { name: "Чёрные" }).click();
  await expect(page.getByRole("button", { name: "h1" })).toBeVisible();
  await page.goto("/focus");
  await expect(page.getByRole("heading", { name: "Слабые места" })).toBeVisible();
  await page.goto("/puzzles");
  await expect(page.locator("[data-puzzle-id]")).toBeVisible();
  await expect(page.locator(".board-side")).toContainText("Твой ход");
  const id = await page.locator("[data-puzzle-id]").getAttribute("data-puzzle-id");
  const fen = await page.locator("[data-fen]").getAttribute("data-fen");
  const pack = await page.evaluate(async () => fetch("/puzzles.json").then((response) => response.json())) as Record<string, unknown>;
  const rows = Object.values(pack).find((value) => Array.isArray(value) && Array.isArray((value as unknown[])[0])) as unknown[] | undefined;
  const row = (rows ?? []).find((item) => Array.isArray(item) && item[0] === id) as string[] | undefined;
  expect(row, "puzzle row").toBeTruthy();
  const solution = String(row?.[2] ?? "").split(" ")[1] ?? "";
  const chess = new Chess(fen ?? undefined);
  const bad = chess.moves({ verbose: true }).find((move) => `${move.from}${move.to}` !== solution.slice(0, 4));
  expect(bad).toBeTruthy();
  const orientation = (await page.locator(".cg-wrap").getAttribute("class"))?.includes("orientation-black") ? "black" : "white";
  await clickSquare(page, bad!.from, orientation);
  await page.waitForTimeout(40);
  await clickSquare(page, bad!.to, orientation);
  await expect(page.locator("[data-puzzle-id]")).toHaveAttribute("data-puzzle-id", id ?? "");
  await expect(page.locator(".board-side")).toContainText("Неверно");
});
