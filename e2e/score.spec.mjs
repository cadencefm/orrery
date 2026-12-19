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

test("a sustained mouse hold edits the third while time passes, with one undo", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("./?voicing");
  await expect(page.locator("#sky")).toHaveAttribute("data-format", "orbit");
  await page.keyboard.press("Space");
  const pos = page.locator("#pos"),
    before = await pos.innerText();
  const detail = page.locator("#closeup");
  await page.mouse.move(720, 320);
  await page.mouse.down();
  await expect(detail.locator("[data-pitch]")).toHaveText("F4");
  await page.mouse.move(680, 297, { steps: 9 });
  await expect(detail.locator("[data-reading]")).toHaveText("D dominant seventh");
  await page.mouse.up();
  await expect(pos).not.toHaveText(before);
  await page.keyboard.press("Escape");
  await page.locator("#source-button").click();
  const src = page.locator("#phrase");
  await expect(src).toHaveValue(/D4 F#4@0\.6535 A4 C5/);
  await page.locator("#undo").click();
  await expect(src).toHaveValue(/D4 F4 A4 C5/);
  await expect(page.locator("#undo")).toBeDisabled();
  await page.locator("#redo").click();
  await expect(src).toHaveValue(/D4 F#4@0\.6535 A4 C5/);
});
test("keyboard can follow the bass through an inversion without changing other pitches", async ({ page }) => {
  await page.goto("./?voicing");
  await expect(page.locator("#sky")).toHaveAttribute("data-format", "orbit");
  await page.keyboard.press("v");
  await page.keyboard.press("Shift+ArrowUp");
  const detail = page.locator("#closeup");
  await expect(detail.locator("[data-bass]")).toContainText("First inversion · F4");
  await expect(detail.locator("[data-pitch]")).toHaveText("D5");
  await detail.locator("[data-reading]").click();
  await expect(detail.locator("[data-reading]")).toContainText("F major sixth");
  await page.keyboard.press("Tab");
  await expect(detail.locator("[data-pitch]")).toHaveText("F4");
  await page.keyboard.press("Escape");
  await page.locator("#undo").click();
  await expect(page.locator("#undo")).toBeDisabled();
});

test("browsing the score leaves loop and solo attached to their musical owners", async ({ page }) => {
  await openCrossings(page);
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.locator("#play").click();
  await page.locator("#loop").click();
  const label = await page.locator("#loop").getAttribute("title");
  await page.keyboard.press("q");
  await button("Listen…").click();
  await button("Solo").click();
  await page.keyboard.press("q");
  await page.locator("#crumb").getByText("Crossings").click();
  await expect(page.locator("#loop")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#loop")).toHaveAttribute("title", label);
  await expect(page.locator("#solo")).toContainText("Glass 1");
  await page.locator("#solo").click();
  await expect(page.locator("#solo")).toBeHidden();
  await expect(page.locator("#undo")).toBeDisabled();
});

test("new projects own undo and recovery, cancellation keeps the playing edit", async ({ page }) => {
  await page.goto("./?voicing");
  await expect(page.locator("#crumb")).toContainText("Voicings");
  const button = (name) => page.getByRole("button", { name, exact: true });
  const file = async (name) => {
    await page.locator("#file").click();
    await button(name).click();
  };
  await page.keyboard.press("Space");
  await page.keyboard.press("v");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Escape");
  await file("New blank");
  await button("Cancel").click();
  await expect(page.locator("#undo")).toBeEnabled();
  await expect(page.locator("#crumb")).toContainText("Voicings");
  await expect(page.locator("#pos")).not.toHaveText("01.1");
  await file("New blank");
  await button("Open without saving").click();
  await expect(page.locator("#undo")).toBeDisabled();
  await page.keyboard.press("q");
  await button("Section").click();
  const saved = await page.evaluate(() => localStorage.getItem("open-score.orrery.sketch"));
  expect(JSON.parse(saved).sections.length).toBe(1);
  await file("Lumen");
  await button("Open without saving").click();
  await expect(page.locator("#crumb")).toContainText("Seed");
  await expect(page.locator("#undo")).toBeDisabled();
  await page.keyboard.press("a");
  expect(await page.evaluate(() => localStorage.getItem("open-score.orrery.sketch"))).toBe(saved);
  await page.goto("./?blank");
  await expect(page.locator("#crumb")).toContainText("Untitled");
  await file("New blank");
  await button("Cancel").click();
  await expect(page.locator("#crumb")).toContainText("Untitled");
});
test("unavailable browser storage leaves edits playable and downloadable", async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw Error("full");
    };
  });
  await page.goto("./?blank");
  await expect(page.locator("#actions")).toBeVisible();
  await page.keyboard.press("q");
  await page.getByRole("button", { name: "Section", exact: true }).click();
  await expect(page.locator("#hints")).toContainText("Autosave unavailable");
  expect(JSON.parse(await save(page, "Save JSON")).sections).toHaveLength(1);
});

test("the phrase itself opens around a note and carries focus back through either projection", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("./?voicing");
  const sky = page.locator("#sky"),
    detail = page.locator("#closeup"),
    note = detail.locator("[data-pad]");
  await expect(sky).toHaveAttribute("data-format", "orbit");
  await page.keyboard.press("Space");
  await page.keyboard.press("v");
  await expect(sky).toHaveAttribute("data-format", "detail");
  await expect(detail.locator("[data-field]")).not.toHaveAttribute("inert", "");
  await expect.poll(async () => Math.round((await note.boundingBox()).x + 36)).toBe(720);
  await detail.locator("[data-close]").click();
  await expect(sky).toHaveAttribute("data-format", "orbit");
  await expect(page.locator("#undo")).toBeDisabled();
  await page.keyboard.press("u");
  await expect(sky).toHaveAttribute("data-format", "grid");
  await page.mouse.move(852, 406);
  await page.mouse.down();
  await expect(detail.locator("[data-step]")).toHaveText("Step 23");
  await page.mouse.up();
  await expect(detail.locator("[data-pitch]")).toHaveText("E5");
  await expect(detail.locator("[data-field]")).not.toHaveAttribute("inert", "");
  await page.mouse.click(808, 518);
  await expect(detail.locator("[data-step]")).toHaveText("Step 24");
  await expect(detail.locator("[data-pitch]")).toHaveText("D5");
  await page.keyboard.press("[");
  await expect(detail.locator("[data-pitch]")).toHaveText("E5");
  await page.keyboard.press("Escape");
  await expect(sky).toHaveAttribute("data-format", "grid");
  await expect(page.locator("#undo")).toBeDisabled();
});

test("a dim interval becomes a chord voice on the same step", async ({ page }) => {
  await page.goto("./?voicing");
  await expect(page.locator("#sky")).toHaveAttribute("data-format", "orbit");
  await page.keyboard.press("v");
  for (let i = 0; i < 6; i++) await page.keyboard.press("]");
  const detail = page.locator("#closeup");
  await expect(detail.locator("[data-pitch]")).toHaveText("E5");
  const chart = await detail.locator("[data-chart]").boundingBox();
  await page.mouse.click(chart.x + chart.width * 0.865, chart.y + chart.height * 0.5);
  await expect(detail.locator("[data-pitch]")).toHaveText("G5");
  await expect(detail.locator("[data-step]")).toHaveText("Step 07");
  await page.keyboard.press("Escape");
  await page.locator("#source-button").click();
  await expect(page.locator("#phrase")).toHaveValue(/\(E5 G5\)@0\.42/);
  await page.locator("#undo").click();
  await expect(page.locator("#phrase")).toHaveValue(/ E5@0\.42/);
});

test("the held note keeps its step and voice while the surrounding phrase bends", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("./?voicing");
  const sky = page.locator("#sky"),
    detail = page.locator("#closeup");
  const fold = detail.locator("[data-fold]");
  await expect(sky).toHaveAttribute("data-format", "orbit");
  await page.keyboard.press("Space");
  await page.keyboard.press("v");
  await page.keyboard.press("Tab");
  await expect(fold).toHaveAccessibleName("Unroll");
  await expect(sky).toHaveAttribute("data-shape", "orbit");
  await page.keyboard.press("u");
  await expect(fold).toHaveAccessibleName("Curl");
  await expect(sky).toHaveAttribute("data-shape", "grid");
  await expect(detail.locator("[data-pitch]")).toHaveText("F4");
  await fold.click();
  await expect(fold).toHaveAccessibleName("Unroll");
  await expect(sky).toHaveAttribute("data-shape", "orbit");
  // The previous cycle's G4 is two steps to the left on the upper arc.
  await page.mouse.click(532, 436);
  await expect(detail.locator("[data-step]")).toHaveText("Step 31");
  await expect(detail.locator("[data-pitch]")).toHaveText("G4");
  await page.keyboard.press("u");
  await page.keyboard.press("Escape");
  await expect(sky).toHaveAttribute("data-format", "orbit");
  await expect(page.locator("#undo")).toBeDisabled();
  await page.keyboard.press("u");
  await expect(sky).toHaveAttribute("data-format", "grid");
  await page.keyboard.press("v");
  await expect(fold).toHaveAccessibleName("Curl");
  await expect(sky).toHaveAttribute("data-shape", "grid");
  await fold.click();
  await page.keyboard.press("ArrowUp");
  await expect(detail.locator("[data-pitch]")).toHaveText("A♭4");
  await detail.locator("[data-close]").click();
  await expect(sky).toHaveAttribute("data-format", "grid");
  await page.locator("#undo").click();
  await expect(page.locator("#undo")).toBeDisabled();
});

test("trackpad events focus the pointed chord member and change curvature independently", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("./?voicing");
  const sky = page.locator("#sky"),
    detail = page.locator("#closeup");
  await expect(sky).toHaveAttribute("data-format", "orbit");
  const pinch = (surface, deltaY) =>
    surface.dispatchEvent("wheel", { ctrlKey: true, clientX: 720, clientY: 320, deltaY });
  await pinch(sky, -65);
  await expect(detail.locator("[data-pitch]")).toHaveText("F4");
  const turn = async (surface, angle) => {
    await surface.evaluate((el, angle) => {
      for (const type of ["gesturestart", "gesturechange", "gestureend"]) {
        const event = Object.assign(new Event(type, { bubbles: true, cancelable: true }), {
          scale: 1,
          rotation: angle,
          clientX: 720,
          clientY: 320,
        });
        el.dispatchEvent(event);
      }
    }, angle);
  };
  await expect(detail.locator("[data-field]")).not.toHaveAttribute("inert", "");
  // A wheel stream ends after an idle interval.
  await page.waitForTimeout(200);
  await turn(detail, -52);
  await expect(sky).toHaveAttribute("data-shape", "grid");
  await turn(detail, 52);
  await expect(sky).toHaveAttribute("data-shape", "orbit");
  await pinch(detail, 65);
  await expect(detail).toBeHidden();
  await expect(page.locator("#undo")).toBeDisabled();
});

test("scroll distance carries focus through silent steps and across the seam in either shape", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("./?voicing");
  const sky = page.locator("#sky"),
    detail = page.locator("#closeup"),
    step = detail.locator("[data-step]");
  await expect(sky).toHaveAttribute("data-format", "orbit");
  await page.keyboard.press("Space");
  await page.keyboard.press("v");
  await expect(detail.locator("[data-field]")).not.toHaveAttribute("inert", "");
  await page.mouse.move(358, 220);
  await page.mouse.wheel(0, 60);
  await expect(step).toHaveText("Step 02");
  await expect(detail).toHaveClass(/rest/);
  await page.mouse.wheel(0, -54);
  await expect(step).toHaveText("Step 01");
  await page.keyboard.press("u");
  await expect(sky).toHaveAttribute("data-shape", "grid");
  await detail.locator("[data-field]").evaluate((field) => {
    for (const deltaX of [2, 3, 8, 83, 39, 12, 9, 6])
      field.dispatchEvent(
        new WheelEvent("wheel", {
          deltaX,
          deltaY: 1,
          clientX: 358,
          clientY: 220,
          bubbles: true,
          cancelable: true,
        }),
      );
  });
  await expect(step).toHaveText("Step 04");
  await page.mouse.wheel(-162, 0);
  await expect(step).toHaveText("Step 01");
  await detail
    .locator("[data-field]")
    .dispatchEvent("wheel", { deltaMode: 1, deltaY: -1, clientX: 358, clientY: 220 });
  await expect(step).toHaveText("Step 32");
  await page.keyboard.press("]");
  await expect(step).toHaveText("Step 01");
  await page.mouse.move(720, 465);
  await page.mouse.wheel(0, 80);
  await page.mouse.move(1249, 394);
  await page.mouse.wheel(0, 80);
  await page.mouse.move(94, 143);
  await page.mouse.wheel(0, 80);
  await expect(page.locator("#pos")).not.toHaveText("01.1");
  await expect(step).toHaveText("Step 01");
  await expect(sky).toHaveAttribute("data-shape", "grid");
  await expect(page.locator("#undo")).toBeDisabled();
});
test("holding silence in the orbit or grid previews a pitch until a deliberate edit", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("./?voicing");
  const sky = page.locator("#sky"),
    detail = page.locator("#closeup"),
    step = detail.locator("[data-step]");
  await expect(sky).toHaveAttribute("data-format", "orbit");
  await page.keyboard.press("Space");
  for (const [x, y] of [
    [852, 329],
    [455, 461],
  ]) {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await expect(step).toHaveText("Step 05");
    await expect(detail).toBeVisible();
    await page.mouse.up();
    await expect(detail).toHaveClass(/rest/);
    await expect(page.locator("#undo")).toBeDisabled();
    await page.keyboard.press("ArrowUp");
    await expect(page.locator("#undo")).toBeDisabled();
    await detail.locator("[data-pad]").click();
    await expect(detail).not.toHaveClass(/rest/);
    await expect(page.locator("#undo")).toBeEnabled();
    await page.keyboard.press("Control+z");
    await expect(page.locator("#undo")).toBeDisabled();
    await page.keyboard.press("u");
    await expect(sky).toHaveAttribute("data-format", x === 852 ? "grid" : "orbit");
  }
});
test("placing, erasing and replaying a step stays in focus and preserves the adjoining chord", async ({
  page,
}) => {
  await page.goto("./?voicing");
  const detail = page.locator("#closeup");
  await expect(page.locator("#sky")).toHaveAttribute("data-format", "orbit");
  await page.keyboard.press("v");
  await detail.getByRole("button", { name: "Next step" }).click();
  await expect(detail).toHaveClass(/rest/);
  await page.keyboard.press("Enter");
  await detail.getByRole("button", { name: "Erase", exact: true }).click();
  await expect(detail).toHaveClass(/rest/);
  await page.keyboard.press("d");
  await expect(detail.locator("[data-pitch]")).toHaveText("E4");
  await detail.getByRole("button", { name: "Previous step" }).click();
  await expect(detail.locator("[data-reading]")).toContainText("D minor seventh");
  await page.locator("#source-button").click();
  await expect(page.locator("#phrase")).toHaveValue(/\(D4 F4 A4 C5\):6 E4 \. \./);
});
test("zoom from a borrowed part returns to its section, with addressable layers on the way down", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openCrossings(page);
  const bc = page.locator("#crumb");
  await page.keyboard.press("Space");
  await page.keyboard.press("-");
  await expect(bc).toContainText("Section 1");
  await page.keyboard.press("-");
  await expect(bc).not.toContainText("Section 1");
  await page.mouse.move(528, 461);
  await page.keyboard.press("=");
  await expect(bc).toContainText("Section 2");
  await page.mouse.move(581, 461);
  await page.keyboard.press("=");
  await expect(bc).toContainText("Weave 6");
  await page.keyboard.press("-");
  await expect(bc).toContainText("Section 2");
  await expect(bc).not.toContainText("Weave 6");
  await expect(page.locator("#undo")).toBeDisabled();
});

test("a moving D5 cannot steal a scroll begun on empty sky, but a new scroll over D5 stays there", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("./?voicing");
  const sky = page.locator("#sky"),
    detail = page.locator("#closeup"),
    step = detail.locator("[data-step]");
  await expect(sky).toHaveAttribute("data-format", "orbit");
  await page.keyboard.press("u");
  await expect(sky).toHaveAttribute("data-format", "grid");
  await page.keyboard.press("v");
  await expect(detail.locator("[data-field]")).not.toHaveAttribute("inert", "");
  // The first scroll centers E5 and moves the next note, D5, under the pointer.
  const atPointer = async (...values) =>
    page.evaluate(async (values) => {
      const log = [];
      for (const deltaY of values) {
        document.elementFromPoint(808, 518).dispatchEvent(
          new WheelEvent("wheel", {
            clientX: 808,
            clientY: 518,
            deltaY,
            bubbles: true,
            cancelable: true,
          }),
        );
        await new Promise(requestAnimationFrame);
        log.push(document.querySelector("[data-step]").textContent);
      }
      return log;
    }, values);
  expect(await atPointer(324, 54, -54)).toEqual(["Step 07", "Step 08", "Step 07"]);
  await page.waitForTimeout(380);
  expect(await atPointer(54)).toEqual(["Step 07"]);
  await expect(step).toHaveText("Step 07");
  await expect(page.locator("#undo")).toBeDisabled();
});

test("one trackpad pinch spans several boundaries without waiting for an idle timer", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("./?voicing");
  const sky = page.locator("#sky");
  await expect(sky).toHaveAttribute("data-format", "orbit");
  await page.keyboard.press("v");
  await page.keyboard.press("Tab");
  const route = await page.evaluate(() => {
    const log = [];
    for (const deltaY of [68, 56, 56, -180]) {
      document.elementFromPoint(720, 320).dispatchEvent(
        new WheelEvent("wheel", {
          ctrlKey: true,
          clientX: 720,
          clientY: 320,
          deltaY,
          bubbles: true,
          cancelable: true,
        }),
      );
      log.push(
        document.querySelector("#closeup").hidden
          ? document.querySelector("#crumb button:last-child").textContent
          : document.querySelector("[data-pitch]").textContent,
      );
    }
    return log;
  });
  expect(route).toEqual(["Voicings", "Turning", "Afterglow", "F4"]);
  await expect(page.locator("#undo")).toBeDisabled();
});

test("hold, soften and restore the hi-hat, then turn a rest into a hit on the grid", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("./?rhythm");
  const sky = page.locator("#sky"),
    detail = page.locator("#closeup"),
    v = detail.locator("[data-velocity]");
  await expect(sky).toHaveAttribute("data-format", "orbit");
  await page.keyboard.press("Space");
  await page.mouse.move(720, 229);
  await page.mouse.down();
  await expect(detail.locator("[data-pitch]")).toHaveText("Hi-hat");
  await expect(v).toHaveText("vel 99");
  await page.mouse.move(720, 279, { steps: 8 });
  await page.mouse.up();
  await expect(v).not.toHaveText("vel 99");
  await page.keyboard.press("Control+z");
  await expect(page.locator("#undo")).toBeDisabled();
  await page.keyboard.press("u");
  await expect(sky).toHaveAttribute("data-format", "grid");
  await page.mouse.move(367, 365);
  await page.mouse.down();
  await expect(detail).toBeVisible();
  await page.mouse.up();
  await expect(v).toHaveText("vel 99");
  await page.mouse.move(300, 220);
  await page.mouse.wheel(0, 54);
  await expect(detail).toHaveClass(/rest/);
  await expect(page.locator("#undo")).toBeDisabled();
  await expect(detail.locator("[data-step]")).toHaveText("Step 02");
  const box = await detail.locator("[data-chart]").boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.15);
  await expect(v).toHaveText("vel 64");
  await page.keyboard.press("ArrowUp");
  await expect(v).toHaveText("vel 65");
  await page.keyboard.press("Escape");
  await expect(sky).toHaveAttribute("data-format", "grid");
  const file = JSON.parse(await save(page, "Save JSON"));
  expect(file.nodes[0].source).toContain("[F#2@0.78 F#2@0.5118:1 F#2@0.92");
  await expect(page.locator("#pos")).not.toHaveText("01.1");
});
test("Pocket's layers open the velocity dial on kick, clap, hi-hat and tuned woodblock", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("./?rhythm");
  const sky = page.locator("#sky"),
    detail = page.locator("#closeup");
  await expect(sky).toHaveAttribute("data-format", "orbit");
  await page.keyboard.press("Space");
  for (const [i, name] of ["Kick", "Clap", "Hi-hat", "Woodblock"].entries()) {
    await page.keyboard.press("-");
    await expect(page.locator("#crumb button").last()).toHaveText("Skip");
    await page.mouse.move(720 + (0.671 + 0.329 * (1 - (i + 0.5) / 2)) * 277.92, 461);
    await page.keyboard.press("=");
    await page.keyboard.press("v");
    await expect(detail.locator("[data-pitch]")).toHaveText(name);
    await expect(detail.locator("[data-reading]")).toHaveText("Velocity");
    await expect(detail.locator("[data-tones] button")).toHaveCount(0);
    if (i === 1 || i === 3) {
      await expect(detail).toHaveClass(/rest/);
      await page.keyboard.press("k");
    }
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Escape");
  }
  const file = JSON.parse(await save(page, "Save JSON"));
  for (const [index, pitch] of ["F#2", "C2", "D3", "F3"].entries())
    expect(file.nodes[index].source).toContain("[" + pitch + "@");
});
