import type { APIRequestContext } from "@playwright/test";
import { expect, test } from "./fixtures";

/** iMessage and Facebook fetch links under this name; it can't run JavaScript, so the tags must be in the first HTML. */
const CHAT_APP = { "user-agent": "facebookexternalhit/1.1" };

/** The page's preview tags, as a chat app reads them: `og:title`, `robots` and so on. */
async function previewOf(request: APIRequestContext, path: string): Promise<Record<string, string>> {
  const html = await (await request.get(path, { headers: CHAT_APP })).text();
  const head = html.slice(0, html.indexOf("</head>"));
  const tags = head.matchAll(/<meta (?:name|property)="([^"]+)" content="([^"]*)"/g);
  return Object.fromEntries([...tags].map(([, name, content]) => [name, content]));
}

/** Width and height from a PNG's header. */
async function pngSize(request: APIRequestContext, url: string): Promise<string> {
  const response = await request.get(url);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toBe("image/png");
  const png = await response.body();
  return `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`;
}

test("a shared room link previews with its room code and the game's image", async ({ request }) => {
  const preview = await previewOf(request, "/room/abcd");

  expect(preview["og:title"]).toBe("Join room ABCD — Mafia");
  expect(preview["og:description"]).toContain("find the mafia");
  expect(preview["twitter:card"]).toBe("summary_large_image");
  expect(preview["twitter:title"]).toBe("Join room ABCD — Mafia");
  expect(await pngSize(request, preview["og:image"])).toBe("1200x630");
});

test("the home page previews as the game itself", async ({ request }) => {
  const preview = await previewOf(request, "/");

  expect(preview["og:title"]).toContain("a party game for 4–20 players");
  expect(await pngSize(request, preview["og:image"])).toBe("1200x630");
});

test("a link that isn't a room code can't put its own words in the preview", async ({ request }) => {
  const preview = await previewOf(request, "/room/free-prizes");

  expect(preview["og:title"]).toContain("a party game for 4–20 players");
});

test("search engines may read room pages, but not list them", async ({ request }) => {
  expect((await previewOf(request, "/room/ABCD")).robots).toBe("noindex");
  expect((await previewOf(request, "/")).robots).toBeUndefined();

  const robots = await request.get("/robots.txt");
  expect(robots.status()).toBe(200);
  expect(await robots.text()).not.toContain("Disallow");
});

test("the game can be added to a phone's home screen", async ({ page, request }) => {
  await page.goto("/");

  const appleIcon = await page.locator('link[rel="apple-touch-icon"]').getAttribute("href");
  expect(await pngSize(request, appleIcon!)).toBe("180x180");

  const manifestUrl = await page.locator('link[rel="manifest"]').getAttribute("href");
  const manifest = await (await request.get(manifestUrl!)).json();
  expect(manifest).toMatchObject({ name: "Mafia", start_url: "/", display: "standalone" });
  expect(manifest.icons.map((icon: { sizes: string }) => icon.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]));
  for (const icon of manifest.icons) {
    expect(await pngSize(request, icon.src)).toBe(icon.sizes);
  }
});
