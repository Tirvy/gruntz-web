import { expect, test } from "@playwright/test";

test("setup: grunt cannot deploy off Backline through a Transport", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByTestId("hotseat").click();
  await expect(page.getByText("Setup — Attacker deploys")).toBeVisible();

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

  // Deploy a Transport Truck on P1 backline.
  await page.getByTestId("deploy-truck").click();
  await page.getByRole("button", { name: /Transport/ }).click();
  await clickCell(3, 1);
  await expect(page.getByTestId("event-log")).toContainText("deployed truck");

  // Initial setup is Backline-only, even with a friendly Transport adjacent.
  await page.getByTestId("deploy-grunt").click();
  await clickCell(3, 2);
  await expect(page.getByTestId("error")).toContainText("Backline");
  await expect(page.getByTestId("event-log")).not.toContainText(
    "deployed grunt",
  );
});
