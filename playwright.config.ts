import { defineConfig, devices } from "@playwright/test";

// Its own port, so a `next dev` you already have running on 3000 isn't reused:
// the tests need the in-memory store, not your Upstash database.
const PORT = 3100;
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  // A full game takes several 1.5 s polls per phase, and the first hit on
  // each route waits for `next dev` to compile it.
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  // It's a phone game, so the tests play it on a phone-sized screen.
  projects: [{ name: "mobile-chrome", use: { ...devices["Pixel 7"] } }],
  webServer: {
    command: `npx next dev --port ${PORT}`,
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: { MAFIA_STORAGE: "memory" },
  },
});
