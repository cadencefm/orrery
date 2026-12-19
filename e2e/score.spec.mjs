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

async function openCrossings(page) {
  await page.goto("./?crossings");
  await expect(page.locator("#crumb")).toContainText("Glass 1");
}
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
  await openCrossings(page);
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
  await openCrossings(page);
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
  await openCrossings(page);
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
  await openCrossings(page);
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

test("Lumen changes the instrument while the worklet runs and restores the edited sound", async ({
  page,
}) => {
  await page.goto("./?lumen");
  await expect(page.locator("#crumb")).toContainText("Seed");
  await page.locator("#play").click();
  await expect(page.locator("#pos")).not.toHaveText("01.1");
  const drag = async (x, y, dx, dy) => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 4 });
    await page.mouse.up();
  };
  const controls = async () => {
    const { width: w, height: h } = await page.locator("#sky").boundingBox();
    const r = Math.min(w * 0.07, h * 0.092, 85);
    return { left: w * 0.169, right: w * 0.831, top: h * 0.49 - r - 32, bottom: h * 0.49 + r + 32, r };
  };
  const { left, top, r } = await controls();
  await drag(left, top - r * 0.8, r * 0.8, r * 0.8);
  await page.mouse.click(left, top);
  const code = page.getByRole("textbox", { name: "Instrument definition" });
  await expect(code).toHaveValue(/rotate 4/);
  const turned = await code.inputValue();
  await page.keyboard.press("Control+z");
  await expect(code).toHaveValue(/rotate 0/);
  await page.keyboard.press("Control+Shift+z");
  await expect(code).toHaveValue(turned);
  const nodes = await controls();
  await page.mouse.move(nodes.right, nodes.top);
  await page.mouse.down();
  await page.mouse.move(nodes.right + 24, nodes.top - 15);
  await expect(code).not.toHaveValue(turned);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(code).toHaveValue(turned);
  await drag(nodes.right, nodes.top, 30, -22);
  await expect(code).toHaveValue(/envelope 14ms 1343ms/);
  await drag(nodes.left, nodes.bottom, 0, -24);
  await drag(nodes.right, nodes.bottom, 0, 12);
  const edit = await code.inputValue();
  expect(edit).toContain("delay 0.52 | reverb 0.08");
  const before = await page.locator("#pos").innerText();
  await code.fill(edit.replace("wave shape", "wave beat"));
  await expect(code).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#pos")).not.toHaveText(before);
  await page.keyboard.press("Escape");
  await expect(code).toHaveValue(edit);
  await code.fill(edit.replace("[x .]", "[. x]"));
  await expect(code).not.toHaveAttribute("aria-invalid", "true");
  await page.locator("#source-phrase").click();
  await expect(page.locator("#phrase")).toHaveValue(/^seed = \[D4 A4/);
  const json = await save(page, "Save JSON");
  expect(JSON.parse(json).nodes[0].instrument).toContain("beat = [. x]");
  const rendered = await save(page, "Export WAV");
  await page.locator("#file").click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Open JSON", exact: true }).click();
  await (await chooser).setFiles({ name: "Lumen.json", mimeType: "application/json", buffer: json });
  await expect(page.locator("#crumb")).not.toContainText("Seed");
  const reopened = await save(page, "Export WAV");
  expect(rendered.equals(reopened)).toBeTruthy();
});

test("a blank sketch can author an instrument and keep it through reload", async ({ page }) => {
  await page.goto("./?blank");
  await expect(page.locator("#hints")).toContainText("Start with a section");
  await page.keyboard.press("q");
  await page.getByRole("button", { name: "Section", exact: true }).click();
  await page.keyboard.press("q");
  await page.getByRole("button", { name: "＋ Part", exact: true }).click();
  await page.getByRole("button", { name: "Glass", exact: true }).click();
  await page.keyboard.press("a");
  await page.keyboard.press("Space");
  await page.keyboard.press("q");
  await page.getByRole("button", { name: "Listen…", exact: true }).click();
  await page.getByRole("button", { name: "Define sound", exact: true }).click();
  const editor = page.getByRole("textbox", { name: "Instrument definition" });
  const text = (await editor.inputValue()).replace("sine", "triangle");
  await editor.fill(text);
  await expect(editor).toHaveValue(text);
  await page.reload();
  await expect(page.locator("#crumb")).toContainText("Untitled");
  await page.keyboard.press("Backquote");
  await page.locator("#source-links").getByText("Glass 1").click();
  await page.locator("#source-instrument").click();
  await expect(editor).toHaveValue(text);
});

test("center hold works with a mouse, Escape cancels, and Q keeps its keys", async ({ page }) => {
  await openCrossings(page);
  const { width, height } = await page.locator("#sky").boundingBox();
  await page.mouse.move(width / 2, height * 0.512);
  await page.mouse.down();
  await expect(page.locator("#orbit-menu")).toBeVisible();
  await page.mouse.move(width / 2, height * 0.512 + 130);
  await expect(page.locator(".readout")).toHaveText("Unroll");
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(page.locator("#orbit-menu")).toBeHidden();
  await expect(page.locator("#sky")).toHaveAttribute("data-format", "orbit");
  await page.keyboard.press("q");
  await page.keyboard.press("u");
  await expect(page.locator("#sky")).toHaveAttribute("data-format", "grid");
});
