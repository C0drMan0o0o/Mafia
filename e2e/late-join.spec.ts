import type { Page } from "@playwright/test";
import { errorNotice, expect, phaseHeading, seatTable, test } from "./fixtures";

/** A four-player table with the cards just dealt: a game is under way. */
async function gameUnderWay(newPhone: () => Promise<Page>) {
  const { code, players } = await seatTable(newPhone, ["Alice", "Bruno", "Cara", "Dev"]);
  const [host] = players;
  await host.page.getByRole("button", { name: "Deal the cards" }).click();
  await expect(phaseHeading(host.page, "Roles dealt")).toBeVisible();
  return { code, host };
}

/** Fills in the join form; the caller checks what happens next. */
async function submitJoin(page: Page, code: string, name: string) {
  await page.goto("/");
  await page.getByLabel("Room code").fill(code);
  await page.getByLabel("Your nickname").fill(name);
  await page.getByRole("button", { name: "Take a seat" }).click();
}

/** Joins a game in progress and lands on the waiting screen. */
async function joinMidGame(page: Page, code: string, name: string) {
  await submitJoin(page, code, name);
  await expect(page).toHaveURL(`/room/${code}`);
  await expect(waitingHeading(page)).toBeVisible();
}

const waitingHeading = (page: Page) => page.getByRole("heading", { name: "Waiting for the next game" });
const waitingLine = (page: Page) => page.getByText("Joining the next game:");

test("a player who joins mid-game waits, then is dealt in at the next game", async ({ newPhone }) => {
  const { code, host } = await gameUnderWay(newPhone);

  const eve = await newPhone();
  await joinMidGame(eve, code, "Eve");
  await expect(eve.getByRole("button", { name: "Reveal your role" })).toHaveCount(0);
  await expect(host.page.getByText("Joining the next game:")).toContainText("Eve");

  // The host ends this game; Eve takes her seat in the lobby.
  await host.page.getByRole("button", { name: "Restart the game" }).click();
  await host.page.getByRole("button", { name: "Restart", exact: true }).click();

  await expect(phaseHeading(eve, "Lobby")).toBeVisible();
  const table = eve.getByRole("region", { name: "Seated at the table" });
  await expect(table.getByText("Eve", { exact: true })).toBeVisible();
  await expect(table).toContainText("5 alive");
});

test("a waiting player sees who is at the table, including themselves", async ({ newPhone }) => {
  const { code } = await gameUnderWay(newPhone);

  const eve = await newPhone();
  await joinMidGame(eve, code, "Eve");

  const table = eve.getByRole("region", { name: "At the table" });
  for (const name of ["Alice", "Bruno", "Cara", "Dev"]) {
    await expect(table.getByText(name, { exact: true })).toBeVisible();
  }
  await expect(waitingLine(eve)).toContainText("Eve (you)");
});

test("a reload keeps a waiting player in their waiting seat", async ({ newPhone }) => {
  const { code } = await gameUnderWay(newPhone);
  const eve = await newPhone();
  await joinMidGame(eve, code, "Eve");

  await eve.reload();

  await expect(waitingHeading(eve)).toBeVisible();
});

test("a waiting player can leave, and drops off the table's waiting list", async ({ newPhone }) => {
  const { code, host } = await gameUnderWay(newPhone);
  const eve = await newPhone();
  await joinMidGame(eve, code, "Eve");
  await expect(waitingLine(host.page)).toContainText("Eve");

  await eve.getByRole("button", { name: "Leave room" }).click();

  await expect(eve).toHaveURL("/");
  await expect(waitingLine(host.page)).toBeHidden();
});

test("the host can remove a waiting player, whose phone says why", async ({ newPhone }) => {
  const { code, host } = await gameUnderWay(newPhone);
  const eve = await newPhone();
  await joinMidGame(eve, code, "Eve");
  await expect(waitingLine(host.page)).toContainText("Eve");

  await host.page.getByText("Remove a player who has left").click();
  await host.page.getByRole("button", { name: /^Eve/ }).click();
  await expect(host.page.getByText("They can join again with the code.")).toBeVisible();
  await host.page.getByRole("button", { name: "Remove", exact: true }).click();

  await expect(waitingLine(host.page)).toBeHidden();
  await expect(errorNotice(eve)).toContainText("The host removed you from this room.");
});

test("a nickname already at the table is refused mid-game too", async ({ newPhone }) => {
  const { code } = await gameUnderWay(newPhone);
  const page = await newPhone();

  await submitJoin(page, code, "Bruno");

  await expect(errorNotice(page)).toContainText('Someone is already called "Bruno"');
  await expect(page).toHaveURL("/");
});
