import { readFile } from "node:fs/promises";
import { test as base, expect } from "@playwright/test";

const test = base.extend({
  page: async ({ page, baseURL }, use) => {
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("response", (response) => {
      if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
    });
    await page.route("**/*", (route) => {
      const url = route.request().url();
      if (url.startsWith(baseURL) || url.startsWith("blob:") || url.startsWith("data:"))
        return route.continue();
      errors.push(`Unexpected request outside the site: ${url}`);
      return route.abort();
    });
    await use(page);
    expect(errors).toEqual([]);
  },
});

async function save(page, name) {
  await page.locator("#file").click();
  const result = page.waitForEvent("download");
  await page.getByRole("button", { name, exact: true }).click();
  return readFile(await (await result).path());
}

test("the live transport advances while a phrase stays in focus", async ({ page }) => {
  await page.goto("./?trace");
  await expect(page.locator("#crumb")).toContainText("Weave 6");
  const position = page.locator("#pos");
  const before = await position.innerText();
  await page.keyboard.press("Space");
  await expect(position).not.toHaveText(before);
  await page.keyboard.press("Space");
  await expect(page.locator("#crumb")).toContainText("Weave 6");
});

test("start with an empty section, write two kicks, reload and exchange the sketch", async ({ page }) => {
  await page.goto("./?blank");
  await expect(page.locator("#hints")).toContainText("Start with a section");
  await page.keyboard.press("q");
  await page.getByRole("button", { name: "Section", exact: true }).click();
  await expect(page.locator("#crumb")).toContainText("Section 1");
  await page.keyboard.press("q");
  await page.getByRole("button", { name: "＋ Part", exact: true }).click();
  await page.getByRole("button", { name: "Kick", exact: true }).click();
  await expect(page.locator("#crumb")).toContainText("Kick 1");
  for (const key of ["a", ".", ".", ".", "a"]) await page.keyboard.press(key);
  const content = await save(page, "Save JSON");
  const sketch = JSON.parse(content);
  expect(Object.keys(sketch.nodes[0].notes)).toEqual(["0", "4"]);
  await page.reload();
  await expect(page.locator("#crumb")).toContainText("Untitled");
  expect(JSON.parse(await save(page, "Save JSON"))).toEqual(sketch);
  await page.goto("./");
  await expect(page.locator("#crumb")).toContainText("Confluence");
  await page.locator("#file").click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Open JSON", exact: true }).click();
  await (await chooser).setFiles({ name: "sketch.json", mimeType: "application/json", buffer: content });
  await expect(page.locator("#crumb")).toContainText("Untitled");
  expect(JSON.parse(await save(page, "Save JSON"))).toEqual(sketch);
});

test("the export worker renders both stereo channels", async ({ page }) => {
  await page.goto("./?crossings");
  await expect(page.locator("#crumb")).toContainText("Crossings");
  const wave = await save(page, "Export WAV");
  expect(wave.toString("ascii", 0, 4)).toBe("RIFF");
  expect(wave.toString("ascii", 8, 12)).toBe("WAVE");
  expect(wave.readUInt16LE(22)).toBe(2);
  expect(wave.readUInt32LE(24)).toBe(48000);
  expect(wave.readUInt32LE(40)).toBe(wave.length - 44);
  for (const channel of [0, 1]) {
    let peak = 0;
    for (let i = 44 + channel * 2; i < wave.length; i += 4)
      peak = Math.max(peak, Math.abs(wave.readInt16LE(i)));
    expect(peak).toBeGreaterThan(0);
  }
});
