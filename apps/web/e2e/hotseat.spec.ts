import { expect, test } from "@playwright/test";

test("hotseat setup deploy and pattern choice", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("hotseat").click();
  await expect(page.getByText("Setup — Attacker deploys")).toBeVisible();

  await page.getByTestId("deploy-grunt").click();
  // Click P1 HQ cell — tile code "h" at (4,1). Use SVG click via text nearby.
  const board = page.locator(".board-svg");
  await expect(board).toBeVisible();

  // Click approximate center of HQ cell (4,1): PAD=24, CELL=56 → x=24+4*56+28, y=24+1*56+28
  const box = await board.boundingBox();
  expect(box).toBeTruthy();
  if (!box) return;

  // viewBox is 0..552 x 0..440; map click into element coords
  const vbW = 24 * 2 + 9 * 56;
  const vbH = 24 * 2 + 7 * 56;
  const hx = 24 + 4 * 56 + 28;
  const hy = 24 + 1 * 56 + 28;
  await page.mouse.click(
    box.x + (hx / vbW) * box.width,
    box.y + (hy / vbH) * box.height,
  );

  await expect(page.getByTestId("event-log")).toContainText("deployed grunt");

  // Deploy two more grunts on backline
  for (const [x] of [
    [3, 1],
    [5, 1],
  ] as const) {
    await page.getByTestId("deploy-grunt").click();
    const cx = 24 + x * 56 + 28;
    const cy = 24 + 1 * 56 + 28;
    await page.mouse.click(
      box.x + (cx / vbW) * box.width,
      box.y + (cy / vbH) * box.height,
    );
  }

  await expect(page.getByText("Setup — Defender deploys")).toBeVisible();

  for (const x of [3, 4, 5]) {
    await page.getByTestId("deploy-grunt").click();
    const cx = 24 + x * 56 + 28;
    const cy = 24 + 5 * 56 + 28;
    await page.mouse.click(
      box.x + (cx / vbW) * box.width,
      box.y + (cy / vbH) * box.height,
    );
  }

  await expect(page.getByText("Choose turn pattern")).toBeVisible();
  await page.getByTestId("pattern-1m2d").click();
  await expect(page.getByText("Action 1/3 — move")).toBeVisible();

  // Select a P1 grunt and move it one step south
  // Grunt at (3,5) is P2; P1 grunts at 3,1 and 5,1 — click (3,1)
  const ux = 24 + 3 * 56 + 28;
  const uy = 24 + 1 * 56 + 28;
  await page.mouse.click(
    box.x + (ux / vbW) * box.width,
    box.y + (uy / vbH) * box.height,
  );
  const dx = 24 + 3 * 56 + 28;
  const dy = 24 + 2 * 56 + 28;
  await page.mouse.click(
    box.x + (dx / vbW) * box.width,
    box.y + (dy / vbH) * box.height,
  );

  await expect(page.getByTestId("event-log")).toContainText("moved to 3,2");
});
