import { expect, test } from "@playwright/test";

test("local vs computer: Attacker setup then computer finishes Defender setup", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByTestId("ai-side").selectOption("P1");
  await page.getByTestId("play-ai").click();
  await expect(page.getByText("Setup — Attacker deploys")).toBeVisible();
  await expect(page.getByText("vs Computer")).toBeVisible();

  const board = page.locator(".board-svg");
  await expect(board).toBeVisible();
  const box = await board.boundingBox();
  expect(box).toBeTruthy();
  if (!box) return;

  const vbW = 24 * 2 + 9 * 56;
  const vbH = 24 * 2 + 7 * 56;

  async function clickCell(x: number, y: number) {
    const cx = 24 + x * 56 + 28;
    const cy = 24 + y * 56 + 28;
    await page.mouse.click(
      box.x + (cx / vbW) * box.width,
      box.y + (cy / vbH) * box.height,
    );
  }

  for (const x of [3, 4, 5]) {
    await page.getByTestId("deploy-grunt").click();
    await clickCell(x, 1);
  }

  await expect(page.getByTestId("ai-thinking")).toBeVisible({
    timeout: 10_000,
  });

  await expect(page.getByText("Choose turn pattern")).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.getByTestId("pattern-1m2d")).toBeVisible();
});
