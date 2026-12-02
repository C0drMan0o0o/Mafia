import { errorNotice, expect, joinRoom, seatTable, test } from "./fixtures";

test("everyone at the table sees who has joined", async ({ newPhone }) => {
  const { players } = await seatTable(newPhone, ["Alice", "Bruno", "Cara"]);

  for (const { page } of players) {
    const table = page.getByRole("region", { name: "Seated at the table" });
    for (const { name } of players) {
      await expect(table.getByText(name, { exact: true })).toBeVisible();
    }
    await expect(table).toContainText("3 alive");
  }
});

test("the host can't deal with fewer than four players", async ({ newPhone }) => {
  const { players } = await seatTable(newPhone, ["Alice", "Bruno", "Cara"]);
  const [host, guest] = players;

  await expect(host.page.getByRole("button", { name: "Deal the cards" })).toBeDisabled();
  await expect(host.page.getByText(/Can't start yet:/)).toBeVisible();

  await expect(guest.page.getByRole("button", { name: "Deal the cards" })).toHaveCount(0);
  await expect(guest.page.getByText("Waiting for the host to start…")).toBeVisible();
});

test("the host can deal once a fourth player joins", async ({ newPhone }) => {
  const { code, players } = await seatTable(newPhone, ["Alice", "Bruno", "Cara"]);
  const [host] = players;
  await expect(host.page.getByRole("button", { name: "Deal the cards" })).toBeDisabled();

  await joinRoom(await newPhone(), code, "Dev");

  await expect(host.page.getByRole("button", { name: "Deal the cards" })).toBeEnabled();
});

test("a nickname already at the table is refused", async ({ newPhone }) => {
  const { code } = await seatTable(newPhone, ["Alice"]);
  const page = await newPhone();

  await page.goto("/");
  await page.getByLabel("Room code").fill(code);
  await page.getByLabel("Your nickname").fill("Alice");
  await page.getByRole("button", { name: "Take a seat" }).click();

  await expect(errorNotice(page)).toBeVisible();
  await expect(page).toHaveURL("/");
});

test("a player who leaves drops off everyone's table", async ({ newPhone }) => {
  const { players } = await seatTable(newPhone, ["Alice", "Bruno", "Cara"]);
  const [host, leaver] = players;

  await leaver.page.getByRole("button", { name: "Leave room" }).click();
  await expect(leaver.page).toHaveURL("/");

  const table = host.page.getByRole("region", { name: "Seated at the table" });
  await expect(table.getByText("Bruno", { exact: true })).toBeHidden();
  await expect(table).toContainText("2 alive");
});
