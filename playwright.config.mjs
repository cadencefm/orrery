import { defineConfig } from "@playwright/test";

// An isolated origin keeps tests independent of the editor and its browser storage.
const port = 4173;
const base = "/orrery/";
const baseURL = `http://127.0.0.1:${port}${base}`;
export default defineConfig({
  testDir: "./e2e",
  forbidOnly: !!process.env.CI,
  use: {
    baseURL,
    browserName: "chromium",
    launchOptions: { args: ["--mute-audio"] },
    reducedMotion: "reduce",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: `node tools/serve.mjs --port ${port} --base ${base}`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 15000,
  },
});
