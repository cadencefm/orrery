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

test("source and orbit share playback, drafts, focused links and undo", async ({ page }) => {
  await page.goto("./?crossings");
  const position = page.locator("#pos"),
    editor = page.getByRole("textbox", { name: "Phrase definition" });
  await page.keyboard.press("Space");
  await page.keyboard.press("Backquote");
  const original = await editor.inputValue();
  expect(original).toContain("glass = [C4");
  const before = await position.innerText();
  await editor.fill("glass = [C");
  await expect(editor).toHaveAttribute("aria-invalid", "true");
  await expect(position).not.toHaveText(before);
  await page.keyboard.press("Escape");
  await expect(editor).toHaveValue(original);
  const edit = original.replace("C5", ".") + " // keep the gap";
  await editor.fill(edit);
  await expect(editor).toHaveValue(edit);
  await page.keyboard.press("Control+z");
  await expect(editor).toHaveValue(original);
  await page.keyboard.press("Control+Shift+z");
  await expect(editor).toHaveValue(edit);
  await page.locator("#source-links").getByText("Reverse 2").click();
  await expect(editor).toHaveValue("mirror = glass | cut 0 8 | reverse");
  await page.keyboard.press("a");
  await expect(editor).toHaveValue(/reverse \| set 0 C4$/);
  await page.keyboard.press("Control+z");
  await expect(editor).toHaveValue("mirror = glass | cut 0 8 | reverse");
  await page.locator("#source-links").getByText("Glass 1").click();
  await expect(editor).toHaveValue(edit);
  const json = await save(page, "Save JSON");
  expect(JSON.parse(json).nodes[0].source).toBe(edit);
  await page.keyboard.press("Backquote");
  await expect(editor).toBeHidden();
});

test("one pitch drag is one source edit in each projection", async ({ page }) => {
  await page.goto("./?crossings");
  await page.keyboard.press("Space");
  await page.keyboard.press("Backquote");
  const editor = page.locator("#phrase");
  const text = await editor.inputValue();
  const { width, height } = await page.locator("#sky").boundingBox();
  const x = width / 2,
    y = height * 0.512,
    r = Math.min((height - 194) * 0.411, width * 0.193, 335);
  const down = async (px, py) => {
    await page.mouse.move(px, py);
    await page.mouse.down();
  };
  await down(x, y - 0.39 * r);
  await page.mouse.move(x, y - 0.53 * r, { steps: 5 });
  await page.mouse.up();
  await expect(editor).toHaveValue(text.replace("C4", "F#4"));
  await page.keyboard.press("Control+z");
  await expect(editor).toHaveValue(text);
  await page.keyboard.press("u");
  await expect(page.locator("#sky")).toHaveAttribute("aria-label", /grid/);
  const left = x - Math.min(width * 0.49, r * 3.24) / 2;
  await down(left + 2, y + r * 0.59);
  await page.mouse.move(left + 2, y + r * 0.3, { steps: 5 });
  await page.mouse.up();
  await expect(editor).toHaveValue(text.replace("C4", "F#4"));
  await page.keyboard.press("Control+z");
  await expect(editor).toHaveValue(text);
});

test("pulling an arc names a child and undo removes the use", async ({ page }) => {
  await page.goto("./?crossings");
  await page.keyboard.press("Space");
  await page.keyboard.press("Backquote");
  const { width, height } = await page.locator("#sky").boundingBox();
  const x = width / 2,
    y = height * 0.512,
    r = Math.min((height - 194) * 0.411, width * 0.193, 335);
  const links = page.locator("#source-links");
  await page.keyboard.down("Shift");
  await page.mouse.move(x - r * 0.71, y);
  await page.mouse.down();
  await page.mouse.move(x - r * 0.5, y - r * 0.5, { steps: 6 });
  await page.mouse.move(x - r * 1.6, y - r * 0.82, { steps: 8 });
  await page.mouse.up();
  await page.keyboard.up("Shift");
  const child = links.getByText("Slice 7");
  await expect(child).toBeVisible();
  await child.click();
  await expect(page.locator("#phrase")).toHaveValue(/ = glass \| cut 12 3/);
  await page.keyboard.press("Control+z");
  await expect(child).toHaveCount(0);
  await expect(page.locator("#source-name")).toHaveText("Glass 1");
});
