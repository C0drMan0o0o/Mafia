import { createRoom, errorNotice, expect, joinRoom, scanQrCode, seatTable, test } from "./fixtures";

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

test("a host on their own isn't offered anyone to pass hosting to", async ({ newPhone }) => {
  const page = await newPhone();
  const code = await createRoom(page, "Alice");
  await expect(page.getByText("Pass hosting to someone else")).toHaveCount(0);

  await joinRoom(await newPhone(), code, "Bruno");

  await expect(page.getByText("Pass hosting to someone else")).toBeVisible();
});

test("role counts can't be changed again until the last change is saved", async ({ newPhone }) => {
  const { players } = await seatTable(newPhone, ["Alice", "Bruno"]);
  const { page } = players[0];
  let save = () => {};
  const held = new Promise<void>((resolve) => {
    save = resolve;
  });
  await page.route("**/settings", async (route) => {
    await held;
    await route.continue();
  });
  const addMafia = page.getByRole("button", { name: "Increase Mafia" });
  const addDoctor = page.getByRole("button", { name: "Increase Doctor" });

  await addMafia.click();
  await expect(addDoctor).toBeDisabled();
  save();

  await expect(addDoctor).toBeEnabled();
  await addDoctor.click();
  await expect(page.getByRole("group", { name: "Doctor" }).getByRole("status")).toHaveText("1");
  await expect(page.getByRole("group", { name: "Mafia" }).getByRole("status")).toHaveText("2");
});

test("a narrating host isn't counted in the most mafia there can be", async ({ newPhone }) => {
  const { players } = await seatTable(newPhone, ["Alice", "Bruno"]);
  const { page } = players[0];
  const addMafia = page.getByRole("button", { name: "Increase Mafia" });
  await expect(addMafia).toBeEnabled();

  await page.getByRole("switch", { name: /Narrate instead of playing/ }).click();

  await expect(addMafia).toBeDisabled();
});

test("scanning the lobby's QR code opens the room with its code filled in", async ({ newPhone }) => {
  const host = await newPhone();
  const code = await createRoom(host, "Alice");
  const guest = await newPhone();

  const link = await scanQrCode(host.getByRole("img", { name: `QR code to join room ${code}` }), guest);
  expect(link).toBe(new URL(`/room/${code}`, host.url()).href);

  await guest.goto(link!);
  await expect(guest.getByLabel("Room code")).toHaveValue(code);
  await guest.getByLabel("Your nickname").fill("Bruno");
  await guest.getByRole("button", { name: "Take a seat" }).click();

  const table = host.getByRole("region", { name: "Seated at the table" });
  await expect(table.getByText("Bruno", { exact: true })).toBeVisible();
});
