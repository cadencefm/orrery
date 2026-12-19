import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
test.beforeEach(async ({ page }) => {
  await page.goto("./?lumen");
  await expect(page.locator("#sky")).toHaveAttribute("data-format", "orbit");
});

// Chromium's input protocol drives simultaneous contacts and real pointer capture.
async function fingers(page) {
  const session = await page.context().newCDPSession(page);
  return (type, ...points) =>
    session.send("Input.dispatchTouchEvent", {
      type: "touch" + type,
      touchPoints: points.map(([x, y], i) => ({ id: i + 1, x, y })),
    });
}
test("a held center offers moons and a held note offers velocity and erase actions", async ({ page }) => {
  const touch = await fingers(page),
    button = (name) => page.getByRole("button", { name, exact: true });
  await page.touchscreen.tap(195, 414);
  await expect(page.locator("#orbit-menu")).toBeHidden();
  await touch("Start", [195, 414]);
  await expect(button("Unroll")).toBeVisible();
  await touch("End");
  await expect(button("Unroll")).toBeVisible();
  await button("Next page").tap();
  await expect(button("Slice")).toBeVisible();
  await button("Close").tap();
  await touch("Start", [195, 351]);
  await expect(page.locator("#closeup [data-pitch]")).toHaveText("D4");
  await touch("End");
  await button("Softer").tap();
  await button("Erase").tap();
  await page.locator("#source-button").tap();
  await expect(page.locator("#phrase")).toHaveValue(/^seed = \[\. A4/);
  await button("Undo").tap();
  await expect(page.locator("#phrase")).toHaveValue(/^seed = \[D4@0.7559 A4/);
  await button("Undo").tap();
  await expect(page.locator("#phrase")).toHaveValue(/^seed = \[D4 A4/);
});
test("two fingers control playback, projection and phase without leaving stray notes", async ({ page }) => {
  const touch = await fingers(page);
  const left = [125, 414],
    right = [265, 414],
    a = [80, 414],
    b = [310, 414];
  await touch("Start", left, right);
  await touch("End");
  await expect(page.locator("#pos")).not.toHaveText("01.1");
  await touch("Start", left, right);
  await touch("Move", a, b);
  await touch("End");
  await expect(page.locator("#sky")).toHaveAttribute("data-format", "grid");
  await touch("Start", a, b);
  await touch("Move", left, right);
  await touch("End");
  await expect(page.locator("#sky")).toHaveAttribute("data-format", "orbit");
  await touch("Start", [90, 414], [300, 414]);
  await touch("Move", [98, 374], [292, 454]);
  await touch("End");
  await page.locator("#source-button").tap();
  const score = page.locator("#phrase");
  await expect(score).toHaveValue(/rotate 1$/);
  await page.locator("#undo").tap();
  await expect(score).toHaveValue("seed = [D4 A4 C5 F4 | E5 D5 A4 C5 | G4 E4 F4 A4 | C4 G4 E4 C4]");
  await expect(page.locator("#undo")).toBeDisabled();
});
test("a cancelled pitch drag is silent in history and a held sweep creates a linked slice", async ({
  page,
}) => {
  const touch = await fingers(page);
  await touch("Start", [195, 351]);
  await touch("Move", [195, 300]);
  await touch("Cancel");
  await expect(page.locator("#undo")).toBeDisabled();
  await touch("Start", [105, 414]);
  await expect(page.locator("#hints")).toContainText("Lift for note");
  await touch("Move", [120, 340]);
  await touch("End");
  await expect(page.locator("#hints")).toContainText("3 steps");
  await page.locator("#actions").tap();
  await page.getByRole("button", { name: "Pull out", exact: true }).tap();
  await page.locator("#source-button").tap();
  await page.locator("#source-links").getByText("Slice 2").tap();
  await expect(page.locator("#phrase")).toHaveValue(/seed \| cut 12 3/);
});
test("the gold signal remains playable in portrait", async ({ page }) => {
  const touch = await fingers(page);
  await page.locator("#play").tap();
  await touch("Start", [129, 147]);
  await touch("Move", [157, 175]);
  await touch("End");
  await page.touchscreen.tap(129, 175);
  await expect(page.getByRole("textbox", { name: "Instrument definition" })).toHaveValue(/rotate 4/);
  await expect(page.locator("#pos")).not.toHaveText("01.1");
});

test("steering grows a moon and releasing before the rim invokes it during playback", async ({ page }) => {
  const touch = await fingers(page);
  await page.locator("#play").tap();
  const start = await page.locator("#pos").innerText();
  await touch("Start", [195, 414]);
  await touch("Move", [196, 412]);
  const moon = page.getByRole("button", { name: "Unroll", exact: true });
  await expect(moon).toBeVisible();
  const disc = moon.locator(".disc");
  const small = await disc.boundingBox();
  await touch("Move", [125, 487]);
  await expect(page.locator(".readout")).toHaveText("Unroll");
  await expect.poll(async () => (await disc.boundingBox()).width).toBeGreaterThan(small.width + 6);
  await expect(page.locator("#pos")).not.toHaveText(start);
  await touch("End");
  await expect(page.locator("#orbit-menu")).toBeHidden();
  await expect(page.locator("#sky")).toHaveAttribute("data-format", "grid");
  await expect(page.locator("#undo")).toBeDisabled();
});
test("returning, cancelling and a second contact all dismiss the gesture without a choice", async ({
  page,
}) => {
  const touch = await fingers(page);
  const menu = page.locator("#orbit-menu");
  for (const how of ["return", "cancel", "pair"]) {
    await touch("Start", [195, 414]);
    await expect(menu).toBeVisible();
    await touch("Move", [310, 414]);
    await expect(page.locator(".readout")).toHaveText("Step +");
    if (how === "return") await touch("Move", [195, 414]);
    if (how === "pair") await touch("Start", [310, 414], [85, 414]);
    await touch(how === "cancel" ? "Cancel" : "End");
    await expect(menu).toBeHidden();
    await expect(page.locator("#undo")).toBeDisabled();
  }
});
test("an open wheel leaves the next pitch drag available to the same finger", async ({ page }) => {
  const touch = await fingers(page);
  await page.locator("#actions").tap();
  await expect(page.locator("#orbit-menu")).toBeVisible();
  await touch("Start", [195, 351]);
  await touch("Move", [195, 330]);
  await touch("End");
  await expect(page.locator("#orbit-menu")).toBeHidden();
  await expect(page.locator("#undo")).toBeEnabled();
  await page.locator("#source-button").tap();
  await expect(page.locator("#phrase")).not.toHaveValue(/^seed = \[D4 /);
});

test("tablet can cancel an orbit hold and tune a grid voice from the centered note while playing", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto("./?voicing");
  const sky = page.locator("#sky"),
    detail = page.locator("#closeup");
  await expect(sky).toHaveAttribute("data-format", "orbit");
  await page.locator("#play").tap();
  const touch = await fingers(page);
  await touch("Start", [512, 293]);
  await expect(detail.locator("[data-pitch]")).toHaveText("F4");
  await touch("Move", [512, 270]);
  await expect(detail.locator("[data-pitch]")).toHaveText("F♯4");
  await touch("Cancel");
  await expect(detail).toBeHidden();
  await expect(page.locator("#undo")).toBeDisabled();
  await touch("Start", [445, 393], [575, 393]);
  await touch("Move", [345, 393], [675, 393]);
  await touch("End");
  await expect(sky).toHaveAttribute("data-format", "grid");
  await touch("Start", [261, 462]);
  await expect(detail).toBeVisible();
  await expect(detail.locator("[data-pitch]")).toHaveText("F4");
  await touch("End");
  await expect(page.locator("#undo")).toBeDisabled();
  await detail.getByRole("button", { name: "Curl", exact: true }).tap();
  await expect(sky).toHaveAttribute("data-shape", "orbit");
  await expect(detail.locator("[data-pitch]")).toHaveText("F4");
  await expect(page.locator("#undo")).toBeDisabled();
  const b = await detail.locator("[data-pad]").boundingBox(),
    x = b.x + b.width / 2,
    y = b.y + b.height / 2;
  await touch("Start", [x, y]);
  await touch("Move", [x, y - 23]);
  await touch("End");
  await expect(detail.locator("[data-reading]")).toContainText("dominant seventh");
  await page.locator("#source-button").tap();
  await expect(page.locator("#phrase")).toHaveValue(/D4 F#4 A4 C5/);
  await expect(page.locator("#pos")).not.toHaveText("01.1");
});
