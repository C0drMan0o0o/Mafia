import { expect, phaseHeading, pick, revealRole, seatTable, targetButton, test, type Player, type Role } from "./fixtures";

/**
 * A full four-player game: one each of mafia, doctor, detective and villager
 * (the recommended setup for four). Roles are dealt at random, so the test
 * reads each card and then plays the same script whoever got what:
 * the mafia kill the villager, the detective finds the mafia, and the town
 * votes them out.
 */
test("a full game, from dealing the cards to the village winning", async ({ newPhone }) => {
  const { players } = await seatTable(newPhone, ["Alice", "Bruno", "Cara", "Dev"]);
  const [host] = players;

  await host.page.getByRole("button", { name: "Deal the cards" }).click();
  for (const { page } of players) {
    await expect(phaseHeading(page, "Roles dealt")).toBeVisible();
  }

  // Reveal: everyone reads their card and taps ready, then night falls.
  const byRole = new Map<Role, Player>();
  for (const player of players) {
    byRole.set(await revealRole(player), player);
  }
  expect([...byRole.keys()].sort()).toEqual(["Detective", "Doctor", "Mafia", "Villager"]);
  const mafia = byRole.get("Mafia")!;
  const doctor = byRole.get("Doctor")!;
  const detective = byRole.get("Detective")!;
  const villager = byRole.get("Villager")!;

  for (const { page } of players) {
    await expect(phaseHeading(page, "Night 1")).toBeVisible();
  }
  await expect(villager.page.getByRole("heading", { name: "The town sleeps." })).toBeVisible();

  // Night: the detective's answer comes straight back, only to them.
  await pick(detective.page, mafia.name);
  await expect(detective.page.getByText("Your findings")).toBeVisible();
  await expect(detective.page.getByText("Mafia", { exact: true }).first()).toBeVisible();

  await pick(doctor.page, doctor.name);
  await pick(mafia.page, villager.name);

  // Day: the night ends once everyone has acted, and the villager is dead.
  for (const { page } of players) {
    await expect(phaseHeading(page, "Day 1 · Talk")).toBeVisible();
  }
  await expect(villager.page.getByText("You were killed.")).toBeVisible();
  for (const { page } of [mafia, doctor, detective]) {
    await expect(page.getByText(`${villager.name} was killed.`)).toBeVisible();
  }
  await expect(villager.page.getByText("You are dead: listen, but say nothing.")).toBeVisible();

  for (const { page } of [mafia, doctor, detective]) {
    await page.getByRole("button", { name: "Ready to vote" }).click();
  }

  // Vote: two votes against the mafia beat one skip.
  for (const { page } of players) {
    await expect(phaseHeading(page, "Day 1 · Vote")).toBeVisible();
  }
  await expect(villager.page.getByRole("heading", { name: "The town is voting" })).toBeVisible();

  await pick(doctor.page, mafia.name);
  await pick(detective.page, mafia.name);
  await pick(mafia.page, "Skip");

  for (const { page } of players) {
    await expect(phaseHeading(page, "Game over")).toBeVisible();
    await expect(page.getByText("The Village wins")).toBeVisible();
  }
  await expect(mafia.page.getByRole("heading", { name: "You lost" })).toBeVisible();
  for (const { page } of [doctor, detective, villager]) {
    await expect(page.getByRole("heading", { name: "You won" })).toBeVisible();
  }

  // Play again: the same table, everyone alive, goes back to the lobby.
  await host.page.getByRole("button", { name: "Play again with this table" }).click();
  for (const { page } of players) {
    await expect(phaseHeading(page, "Lobby")).toBeVisible();
    await expect(page.getByRole("region", { name: "Seated at the table" })).toContainText("4 alive");
  }
  await expect(host.page.getByRole("button", { name: "Deal the cards" })).toBeEnabled();
});

test("the host can push the game along without waiting for anyone", async ({ newPhone }) => {
  const { players } = await seatTable(newPhone, ["Alice", "Bruno", "Cara", "Dev"]);
  const [host, guest] = players;

  await host.page.getByRole("button", { name: "Deal the cards" }).click();
  await expect(phaseHeading(host.page, "Roles dealt")).toBeVisible();

  await host.page.getByRole("button", { name: "Start the night now" }).click();
  await expect(phaseHeading(guest.page, "Night 1")).toBeVisible();

  // Nobody has acted, so ending the night kills no one.
  await host.page.getByRole("button", { name: "End the night" }).click();
  await expect(phaseHeading(guest.page, "Day 1 · Talk")).toBeVisible();
  await expect(guest.page.getByRole("region", { name: "The table" })).toContainText("4 alive");

  await host.page.getByRole("button", { name: "End discussion and vote now" }).click();
  await expect(phaseHeading(guest.page, "Day 1 · Vote")).toBeVisible();

  // No votes cast, so closing the vote eliminates nobody and night falls again.
  await host.page.getByRole("button", { name: "Close the vote" }).click();
  await expect(phaseHeading(guest.page, "Night 2")).toBeVisible();

  // Guests never get the host's controls.
  await expect(guest.page.getByRole("button", { name: "End the night" })).toHaveCount(0);
});

test("a vote isn't cast until the player confirms it, and Cancel drops it", async ({ newPhone }) => {
  const { players } = await seatTable(newPhone, ["Alice", "Bruno", "Cara", "Dev"]);
  const [host, guest] = players;
  await host.page.getByRole("button", { name: "Deal the cards" }).click();
  await host.page.getByRole("button", { name: "Start the night now" }).click();
  await host.page.getByRole("button", { name: "End the night" }).click();
  await host.page.getByRole("button", { name: "End discussion and vote now" }).click();
  await expect(phaseHeading(guest.page, "Day 1 · Vote")).toBeVisible();
  const tally = host.page.getByText(/^Vote · \d of 4 cast$/);

  await targetButton(guest.page, "Cara").click();
  await expect(guest.page.getByText("Vote to eliminate Cara?")).toBeVisible();
  await expect(tally).toHaveText("Vote · 0 of 4 cast");

  await guest.page.getByRole("button", { name: "Cancel" }).click();
  await expect(guest.page.getByRole("group", { name: "Confirm your pick" })).toHaveCount(0);
  await expect(targetButton(guest.page, "Cara")).toHaveAttribute("aria-pressed", "false");

  await pick(guest.page, "Cara");
  await expect(tally).toHaveText("Vote · 1 of 4 cast");
  await expect(targetButton(host.page, "Cara")).toContainText("Bruno");
});

test("the host can leave once the game is over, and the rest can still play again", async ({ newPhone }) => {
  const { players } = await seatTable(newPhone, ["Alice", "Bruno", "Cara", "Dev"]);
  const [alice, bruno, cara, dev] = players;
  await alice.page.getByRole("button", { name: "Deal the cards" }).click();
  await expect(phaseHeading(alice.page, "Roles dealt")).toBeVisible();
  await expect(alice.page.getByRole("button", { name: "Leave room" })).toHaveCount(0);

  // Taking two of the four out always ends the game: either the mafia is gone, or it's one against one.
  await alice.page.getByText("Remove a player who has left").click();
  for (const { name } of [cara, dev]) {
    if (await phaseHeading(alice.page, "Game over").isVisible()) break;
    await alice.page.getByRole("button", { name: new RegExp(`^${name}`) }).click();
    await alice.page.getByRole("button", { name: "Remove", exact: true }).click();
    await expect(alice.page.getByText(`${name} is out of the game.`)).toBeVisible();
  }
  await expect(phaseHeading(bruno.page, "Game over")).toBeVisible();

  // Leaving asks first, and Cancel keeps her in the room.
  await alice.page.getByRole("button", { name: "Leave room" }).click();
  await expect(alice.page.getByText("You won't be able to come back to these results.")).toBeVisible();
  await expect(alice.page.getByText("Hosting passes to another player.")).toBeVisible();
  await alice.page.getByRole("button", { name: "Cancel" }).click();
  await expect(phaseHeading(alice.page, "Game over")).toBeVisible();

  await alice.page.getByRole("button", { name: "Leave room" }).click();
  await alice.page.getByRole("button", { name: "Leave", exact: true }).click();
  await expect(alice.page).toHaveURL("/");

  // Bruno still sees Alice in the results, and is the host now.
  await expect(bruno.page.getByRole("listitem").filter({ hasText: "Alice" })).toContainText("left");
  await bruno.page.getByRole("button", { name: "Play again with this table" }).click();
  const table = bruno.page.getByRole("region", { name: "Seated at the table" });
  await expect(table).toContainText("3 alive");
  await expect(table.getByText("Alice", { exact: true })).toHaveCount(0);
});
