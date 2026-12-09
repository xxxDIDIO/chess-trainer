import { chromium } from "playwright-core";

const base = process.env.APP_URL || "http://127.0.0.1:5173";
const browser = await chromium.launch({
  executablePath: "/usr/local/bin/google-chrome",
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const failures = [];

function check(name, ok, detail = "") {
  if (ok) console.log("ok", name);
  else {
    failures.push(name);
    console.error("FAIL", name, detail);
  }
}

await page.goto(`${base}/openings`, { waitUntil: "networkidle" });
await page.locator("cg-board").waitFor({ timeout: 15000 });
await page.waitForTimeout(400);
const knight = await (async () => {
  const box = await page.locator("cg-board").boundingBox();
  return { x: box.x + (2.5 / 8) * box.width, y: box.y + ((8 - 6 + 0.5) / 8) * box.height };
})();
await page.mouse.click(knight.x, knight.y);
await page.waitForTimeout(200);
const dests = await page.locator("cg-board square.move-dest, cg-board square.oc.move-dest").count();
check("legal-move-dots", dests > 0, String(dests));

async function squarePoint(square) {
  const box = await page.locator("cg-board").boundingBox();
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]);
  return {
    x: box.x + ((file + 0.5) / 8) * box.width,
    y: box.y + ((8 - rank + 0.5) / 8) * box.height,
  };
}

async function rightClick(square, mods = {}) {
  const point = await squarePoint(square);
  await page.mouse.move(point.x, point.y);
  await page.mouse.click(point.x, point.y, { button: "right", modifiers: mods.modifiers });
}

await rightClick("d4");
await page.waitForTimeout(100);
check("highlight", (await page.locator(".draw-layer rect").count()) === 1);
await rightClick("d4");
await page.waitForTimeout(100);
check("highlight-toggle", (await page.locator(".draw-layer rect").count()) === 0);

const e2 = await squarePoint("e2");
const e4 = await squarePoint("e4");
await page.mouse.move(e2.x, e2.y);
await page.mouse.down({ button: "right" });
await page.mouse.move(e4.x, e4.y, { steps: 8 });
await page.mouse.up({ button: "right" });
const straight = await page.locator(".draw-layer path").getAttribute("d");
check("straight-arrow", straight && straight.includes("L") && !straight.includes("Q"), straight || "");

const g1 = await squarePoint("g1");
const f3 = await squarePoint("f3");
await page.mouse.move(g1.x, g1.y);
await page.mouse.down({ button: "right" });
await page.mouse.move(f3.x, f3.y, { steps: 8 });
await page.mouse.up({ button: "right" });
const knightPath = await page.locator(".draw-layer path").nth(1).getAttribute("d");
check("knight-L", Boolean(knightPath && knightPath.includes("Q")), knightPath || "");

const c1 = await squarePoint("a1");
const c2 = await squarePoint("a3");
await page.keyboard.down("Shift");
await page.mouse.move(c1.x, c1.y);
await page.mouse.down({ button: "right" });
await page.mouse.move(c2.x, c2.y, { steps: 6 });
await page.mouse.up({ button: "right" });
await page.keyboard.up("Shift");
const strokes = await page.locator(".draw-layer path").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("stroke")));
check("shift-red", strokes.some((color) => color.includes("232, 58, 48")), strokes.join(" | "));
check("default-yellow", strokes.some((color) => color.includes("255, 172, 28")), strokes.join(" | "));

await page.mouse.click(e2.x, e2.y, { button: "left" });
await page.waitForTimeout(50);
check("left-click-clears", (await page.locator(".draw-layer path, .draw-layer rect").count()) === 0);

const menu = await page.evaluate(() => {
  const board = document.querySelector("cg-board");
  const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2 });
  board.dispatchEvent(event);
  return event.defaultPrevented;
});
check("no-context-menu", menu);

const sizes = [
  [1024, 550],
  [1366, 768],
  [1920, 1080],
  [390, 844],
];
for (const [width, height] of sizes) {
  await page.setViewportSize({ width, height });
  await page.waitForTimeout(150);
  const box = await page.locator(".cg-frame").boundingBox();
  const limit = Math.min(width, height);
  const mobile = width < 500;
  const okSize = mobile
    ? box.width > width * 0.92 && Math.abs(box.width - box.height) < 8
    : box.height > height * 0.7 && Math.abs(box.width - box.height) < 8;
  check(`size-${width}x${height}`, Boolean(box && okSize), JSON.stringify({ ...box, limit }));
  await page.screenshot({ path: `/opt/cursor/artifacts/board_${width}x${height}.png` });
}

await page.setViewportSize({ width: 1366, height: 768 });
await rightClick("c5");
await page.screenshot({ path: "/opt/cursor/artifacts/board_draw_hints.png" });

await browser.close();
if (failures.length) {
  console.error("failed", failures.join(", "));
  process.exit(1);
}
console.log("board checks passed");
