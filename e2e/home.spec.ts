import { createRoom, errorNotice, expect, test } from "./fixtures";

test("home screen offers joining and hosting", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Mafia" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Join a room" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("button", { name: "Take a seat" })).toBeVisible();

  await page.getByRole("tab", { name: "Host a game" }).click();
  await expect(page.getByLabel("Room code")).toBeHidden();
  await expect(page.getByRole("button", { name: "Create a room" })).toBeVisible();
});

test("the arrow keys switch between joining and hosting", async ({ page }) => {
  await page.goto("/");
  const join = page.getByRole("tab", { name: "Join a room" });
  const host = page.getByRole("tab", { name: "Host a game" });
  await join.click();

  await page.keyboard.press("ArrowRight");
  await expect(host).toBeFocused();
  await expect(host).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("button", { name: "Create a room" })).toBeVisible();

  await page.keyboard.press("ArrowLeft");
  await expect(join).toBeFocused();
  await expect(join).toHaveAttribute("aria-selected", "true");

  // Tab leaves the tab list for the form instead of stopping on the other tab.
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Room code")).toBeFocused();
});

test("joining a room that doesn't exist shows an error and stays home", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Room code").fill("ZZZZ");
  await page.getByLabel("Your nickname").fill("Alice");
  await page.getByRole("button", { name: "Take a seat" }).click();

  await expect(errorNotice(page)).toContainText("Room not found");
  await expect(page).toHaveURL("/");
});

test("the room code field keeps only capital letters", async ({ page }) => {
  await page.goto("/");
  const code = page.getByLabel("Room code");
  await code.fill("a1-b");
  await expect(code).toHaveValue("AB");
  await code.fill("abcd");
  await expect(code).toHaveValue("ABCD");
});

test("a reload puts the player back in their seat", async ({ page }) => {
  const code = await createRoom(page, "Alice");

  await page.reload();

  await expect(page.getByRole("heading", { name: "Lobby" })).toBeVisible();
  const table = page.getByRole("region", { name: "Seated at the table" });
  await expect(table.getByRole("listitem").filter({ hasText: "Alice" })).toContainText("(You)");

  await page.goto("/");
  await expect(page.getByRole("link", { name: new RegExp(`Return to room ${code}`) })).toBeVisible();
});
