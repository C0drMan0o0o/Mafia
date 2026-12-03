import type { Page } from "@playwright/test";
import { expect, phaseHeading, revealRole, seatTable, test, type Role } from "./fixtures";

const narrateSwitch = (page: Page) => page.getByRole("switch", { name: /Narrate instead of playing/ });

async function narrate(host: Page) {
  await narrateSwitch(host).click();
  await expect(narrateSwitch(host)).toHaveAttribute("aria-checked", "true");
}

test("a narrating host needs five people in the room, themselves included", async ({ newPhone }) => {
  const { players } = await seatTable(newPhone, ["Alice", "Bruno", "Cara", "Dev"]);
  const host = players[0].page;

  await narrate(host);

  await expect(host.getByRole("button", { name: "Deal the cards" })).toBeDisabled();
  await expect(
    host.getByText("Can't start yet: Need at least 5 people, including the narrator (currently 4)."),
  ).toBeVisible();
  await expect(players[1].page.getByText("The host narrates: no card, and sees every role")).toBeVisible();
});

test("a narrating host gets no card, and can see every player's role", async ({ newPhone }) => {
  const { players } = await seatTable(newPhone, ["Alice", "Bruno", "Cara", "Dev", "Eve"]);
  const [host, ...guests] = players;
  await narrate(host.page);

  await host.page.getByRole("button", { name: "Deal the cards" }).click();

  await expect(phaseHeading(host.page, "Roles dealt")).toBeVisible();
  await expect(host.page.getByRole("heading", { name: "Cards are being dealt" })).toBeVisible();
  await expect(host.page.getByRole("button", { name: "Reveal your role" })).toHaveCount(0);
  await expect(guests[0].page.getByText("Narrated by Alice")).toBeVisible();

  const dealt = new Map<string, Role>();
  for (const guest of guests) dealt.set(guest.name, await revealRole(guest));

  // Night falls once the four players with cards have seen them.
  await expect(phaseHeading(host.page, "Night 1")).toBeVisible();
  await expect(host.page.getByRole("heading", { name: "The town sleeps" })).toBeVisible();

  await host.page.getByText("Every player's role").click();
  const sheet = host.page.getByRole("list", { name: "Roles at the table" });
  for (const [name, role] of dealt) {
    await expect(sheet.getByRole("listitem").filter({ hasText: name })).toContainText(role);
  }
});

test("the narrator takes their seat again when the table goes back to the lobby", async ({ newPhone }) => {
  const { players } = await seatTable(newPhone, ["Alice", "Bruno", "Cara", "Dev", "Eve"]);
  const host = players[0].page;
  await narrate(host);
  await host.getByRole("button", { name: "Deal the cards" }).click();
  await expect(phaseHeading(host, "Roles dealt")).toBeVisible();

  await host.getByRole("button", { name: "Restart the game" }).click();
  await host.getByRole("button", { name: "Restart", exact: true }).click();

  await expect(phaseHeading(host, "Lobby")).toBeVisible();
  const table = host.getByRole("region", { name: "Seated at the table" });
  await expect(table).toContainText("5 alive");
  await expect(narrateSwitch(host)).toHaveAttribute("aria-checked", "true");
});
