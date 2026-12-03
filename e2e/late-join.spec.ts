import { expect, phaseHeading, seatTable, test } from "./fixtures";

test("a player who joins mid-game waits, then is dealt in at the next game", async ({ newPhone }) => {
  const { code, players } = await seatTable(newPhone, ["Alice", "Bruno", "Cara", "Dev"]);
  const [host] = players;
  await host.page.getByRole("button", { name: "Deal the cards" }).click();
  await expect(phaseHeading(host.page, "Roles dealt")).toBeVisible();

  // Eve joins while the cards are being dealt.
  const eve = await newPhone();
  await eve.goto("/");
  await eve.getByLabel("Room code").fill(code);
  await eve.getByLabel("Your nickname").fill("Eve");
  await eve.getByRole("button", { name: "Take a seat" }).click();
  await expect(eve).toHaveURL(`/room/${code}`);
  await expect(eve.getByRole("heading", { name: "Waiting for the next game" })).toBeVisible();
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
