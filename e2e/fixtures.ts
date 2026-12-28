import { test as base, devices, expect, type BrowserContext, type Locator, type Page } from "@playwright/test";
import type jsQR from "jsqr";

export { expect };

export type Role = "Mafia" | "Doctor" | "Detective" | "Villager";

export interface Player {
  name: string;
  page: Page;
}

type Fixtures = {
  /** Opens a fresh phone: its own browser context, so its own seat and storage. */
  newPhone: () => Promise<Page>;
};

export const test = base.extend<Fixtures>({
  newPhone: async ({ browser }, provide, testInfo) => {
    const contexts: BrowserContext[] = [];
    await provide(async () => {
      const context = await browser.newContext({
        ...devices["Pixel 7"],
        baseURL: testInfo.project.use.baseURL,
      });
      contexts.push(context);
      return context.newPage();
    });
    await Promise.all(contexts.map((c) => c.close()));
  },
});

const ROOM_URL = /\/room\/([A-Z]{4})$/;

/** Hosts a new room from the home screen and returns its code. */
export async function createRoom(page: Page, name: string): Promise<string> {
  await page.goto("/");
  await page.getByRole("tab", { name: "Host a game" }).click();
  await page.getByLabel("Your nickname").fill(name);
  await page.getByRole("button", { name: "Create a room" }).click();
  await expect(page).toHaveURL(ROOM_URL);
  await expect(page.getByRole("heading", { name: "Lobby" })).toBeVisible();
  return ROOM_URL.exec(page.url())![1];
}

/** Joins a room with its code from the home screen. */
export async function joinRoom(page: Page, code: string, name: string): Promise<void> {
  await page.goto("/");
  await page.getByLabel("Room code").fill(code);
  await page.getByLabel("Your nickname").fill(name);
  await page.getByRole("button", { name: "Take a seat" }).click();
  await expect(page).toHaveURL(`/room/${code}`);
  await expect(page.getByRole("heading", { name: "Lobby" })).toBeVisible();
}

/** Seats a whole table: the first name hosts, the rest join in order. */
export async function seatTable(
  newPhone: () => Promise<Page>,
  names: string[],
): Promise<{ code: string; players: Player[] }> {
  const [hostName, ...guestNames] = names;
  const host = { name: hostName, page: await newPhone() };
  const code = await createRoom(host.page, hostName);
  const guests: Player[] = [];
  for (const name of guestNames) {
    const guest = { name, page: await newPhone() };
    await joinRoom(guest.page, code, name);
    guests.push(guest);
  }
  return { code, players: [host, ...guests] };
}

/** Flips the player's card, reads their role, and taps "I've seen my role". */
export async function revealRole(player: Player): Promise<Role> {
  const { page } = player;
  await page.getByRole("button", { name: "Reveal your role" }).click();
  const card = page.getByRole("button", { name: "Hide your role" });
  const match = /You are(Mafia|Doctor|Detective|Villager)/.exec((await card.textContent()) ?? "");
  if (!match) throw new Error(`${player.name}: couldn't read a role from the card`);
  await page.getByRole("button", { name: "I've seen my role" }).click();
  return match[1] as Role;
}

/**
 * A night target, or a name on the ballot. The name comes first, run together
 * with "you" and any picks (e.g. "Brunoyou"), so no name at the table may
 * start with another.
 */
export function targetButton(page: Page, name: string) {
  return page.getByRole("button", { name: new RegExp(`^${name}`) });
}

/** Taps a night target, a name on the ballot or "Skip", then confirms it: nothing is sent before that. */
export async function pick(page: Page, name: string) {
  const choice = name === "Skip" ? page.getByRole("button", { name: "Skip", exact: true }) : targetButton(page, name);
  await choice.click();
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
}

/**
 * The app's error notice. Next.js's route announcer is also an alert, and
 * holds the page title after a client-side navigation, so it's left out by id.
 */
export function errorNotice(page: Page) {
  return page.getByRole("alert").and(page.locator(":not(#__next-route-announcer__)"));
}

/** Reads a QR code the way a phone camera would: from a picture of it, taken as it looks on screen. */
export async function scanQrCode(code: Locator, scanner: Page): Promise<string | null> {
  const picture = (await code.screenshot()).toString("base64");
  await scanner.addScriptTag({ path: require.resolve("jsqr") });
  return scanner.evaluate(async (base64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const context = new OffscreenCanvas(image.width, image.height).getContext("2d")!;
    context.drawImage(image, 0, 0);
    const { data, width, height } = context.getImageData(0, 0, image.width, image.height);
    const { jsQR: read } = window as unknown as { jsQR: typeof jsQR };
    return read(data, width, height)?.data ?? null;
  }, picture);
}

export function phaseHeading(page: Page, title: string) {
  return page.getByRole("heading", { level: 1, name: title });
}
