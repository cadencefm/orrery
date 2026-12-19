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
test("pinch follows a pitched dot and twist bends time without moving the phrase", async ({ page }) => {
  const touch = await fingers(page),
    sky = page.locator("#sky"),
    detail = page.locator("#closeup");
  const spread = [
      [84, 351],
      [306, 351],
    ],
    pinch = [
      [139, 351],
      [251, 351],
    ];
  await touch("Start", ...pinch);
  await touch("End");
  await expect(page.locator("#pos")).not.toHaveText("01.1");
  await touch("Start", ...pinch);
  await touch("Move", ...spread);
  await touch("End");
  await expect(sky).toHaveAttribute("data-format", "detail");
  await expect(detail.locator("[data-pitch]")).toHaveText("D4");
  await expect(sky).toHaveAttribute("data-shape", "orbit");
  const across = [
      [95, 490],
      [295, 490],
    ],
    diagonal = [
      [134, 569],
      [256, 411],
    ];
  await touch("Start", ...across);
  await touch("Move", [104, 532], [286, 448]);
  await expect(sky).toHaveAttribute("data-shape", "bending");
  await touch("Move", ...diagonal);
  await touch("End");
  await expect(sky).toHaveAttribute("data-shape", "grid");
  await touch("Start", ...diagonal);
  await touch("Move", ...across);
  await touch("End");
  await expect(sky).toHaveAttribute("data-shape", "orbit");
  await touch("Start", ...across);
  await touch("Move", [145, 490], [245, 490]);
  await touch("End");
  await expect(sky).toHaveAttribute("data-format", "orbit");
  await expect(page.locator("#undo")).toBeDisabled();
  await page.locator("#source-button").tap();
  await expect(page.locator("#phrase")).toHaveValue(
    "seed = [D4 A4 C5 F4 | E5 D5 A4 C5 | G4 E4 F4 A4 | C4 G4 E4 C4]",
  );
});
test("tablet zoom targets the third and cancellation restores each projection", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto("./?voicing");
  const touch = await fingers(page),
    sky = page.locator("#sky"),
    detail = page.locator("#closeup");
  await expect(sky).toHaveAttribute("data-format", "orbit");
  const near = [
      [447, 293],
      [577, 293],
    ],
    far = [
      [380, 293],
      [644, 293],
    ];
  await touch("Start", ...near);
  await touch("Move", ...far);
  await expect(detail.locator("[data-pitch]")).toHaveText("F4");
  await touch("Cancel");
  await expect(detail).toBeHidden();
  await expect(sky).toHaveAttribute("data-format", "orbit");
  await touch("Start", ...near);
  await touch("Move", ...far);
  await touch("End");
  await expect(detail).toBeVisible();
  const b = await detail.locator("[data-pad]").boundingBox(),
    x = b.x + b.width / 2,
    y = b.y + b.height / 2;
  await touch("Start", [x, y], [x + 150, y]);
  await touch("Move", [x + 33, y], [x + 104, y]);
  await touch("Cancel");
  await expect(detail).toBeVisible();
  await expect(detail.locator("[data-pitch]")).toHaveText("F4");
  await touch("Start", ...far);
  await touch("Move", ...near);
  await touch("End");
  await expect(sky).toHaveAttribute("data-format", "orbit");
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
  await touch("Move", [467, 443], [553, 343]);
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

test("a partial twist can reverse or cancel, and a spread on the grid keeps the selected voice", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("./?voicing");
  const sky = page.locator("#sky"),
    detail = page.locator("#closeup"),
    touch = await fingers(page);
  await expect(sky).toHaveAttribute("data-format", "orbit");
  const home = [
      [412, 393],
      [612, 393],
    ],
    partial = [
      [420, 432],
      [604, 354],
    ],
    wide = [
      [452, 473],
      [572, 313],
    ];
  await touch("Start", ...home);
  await touch("Move", ...partial);
  await expect(sky).toHaveAttribute("data-format", "folding");
  await touch("Cancel");
  await expect(sky).toHaveAttribute("data-format", "orbit");
  await touch("Start", ...home);
  await touch("Move", ...wide);
  await touch("Move", ...home);
  await touch("End");
  await expect(sky).toHaveAttribute("data-format", "orbit");
  await touch("Start", ...home);
  await touch("Move", ...wide);
  await touch("End");
  await expect(sky).toHaveAttribute("data-format", "grid");
  await touch("Start", [211, 462], [311, 462]);
  await touch("Move", [162, 462], [360, 462]);
  await touch("End");
  await expect(detail.locator("[data-pitch]")).toHaveText("F4");
  await expect(sky).toHaveAttribute("data-shape", "grid");
  await touch("Start", ...home);
  await touch("Move", [462, 393], [562, 393]);
  await touch("End");
  await expect(sky).toHaveAttribute("data-format", "grid");
  await touch("Start", ...wide);
  await touch("Move", ...home);
  await touch("End");
  await expect(sky).toHaveAttribute("data-format", "orbit");
  await expect(page.locator("#undo")).toBeDisabled();
});

test("a kick zooms from a section into an empty step and twists without shifting the pattern", async ({
  page,
}) => {
  await page.goto("./?blank");
  const touch = await fingers(page);
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.locator("#actions").tap();
  await button("Section").tap();
  const sky = page.locator("#sky");
  await expect(page.locator("#crumb")).toContainText("Section 1");
  await touch("Start", [125, 414], [265, 414]);
  await touch("Move", [152, 469], [238, 359]);
  await touch("End");
  await expect(sky).toHaveAttribute("data-format", "grid");
  await page.locator("#actions").tap();
  await button("＋ Part").tap();
  await button("Kick").tap();
  await expect(page.locator("#crumb")).toContainText("Kick 1");
  await expect(sky).toHaveAttribute("data-format", "orbit");
  const detail = page.locator("#closeup");
  await touch("Start", [136, 295], [254, 295]);
  await touch("Move", [80, 295], [310, 295]);
  await touch("End");
  await expect(detail).toHaveClass(/rest/);
  await expect(detail.locator("[data-pitch]")).toHaveText("Kick");
  await detail.locator("[data-pad]").tap();
  await expect(detail).not.toHaveClass(/rest/);
  await touch("Start", [95, 490], [295, 490]);
  await touch("Move", [134, 569], [256, 411]);
  await touch("End");
  await expect(sky).toHaveAttribute("data-shape", "grid");
  await page.locator("#source-button").tap();
  const phrase = page.locator("#phrase");
  await expect(phrase).toHaveValue(/\[C2/);
  await expect(phrase).not.toHaveValue(/rotate/);
  await page.locator("#undo").tap();
  await expect(phrase).not.toHaveValue(/C2/);
});

test("a pinch follows the score, section, part and a silent step without moving the music", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto("./?voicing");
  const touch = await fingers(page),
    path = page.locator("#crumb"),
    sky = page.locator("#sky");
  await expect(sky).toHaveAttribute("data-format", "orbit");
  const zoom = async (inward, x = 512, y = 393, cancel = false) => {
    const pair = (r) => [
      [x - r, y],
      [x + r, y],
    ];
    await touch("Start", ...pair(inward ? 60 : 120));
    await touch("Move", ...pair(inward ? 120 : 60));
    await touch(cancel ? "Cancel" : "End");
  };
  await page.locator("#play").tap();
  await zoom(false, 512, 393, true);
  await expect(path).toContainText("Voicings");
  await zoom(false);
  await expect(path).toContainText("Turning");
  await expect(path).not.toContainText("Voicings");
  await zoom(false);
  await expect(path).not.toContainText("Turning");
  await expect(path).toContainText("Afterglow");
  await zoom(true);
  await expect(path).toContainText("Turning");
  await zoom(true);
  await expect(path).toContainText("Voicings");
  await zoom(true, 606, 300);
  await expect(page.locator("#closeup")).toHaveClass(/rest/);
  await expect(page.locator("[data-step]")).toHaveText("Step 05");
  await zoom(false);
  await expect(sky).toHaveAttribute("data-format", "orbit");
  await expect(page.locator("#undo")).toBeDisabled();
  await expect(page.locator("#pos")).not.toHaveText("01.1");
});

test("one held pinch crosses every level, retraces the voice and can be cancelled", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("./?voicing");
  const sky = page.locator("#sky"),
    crumb = page.locator("#crumb"),
    detail = page.locator("#closeup");
  await expect(sky).toHaveAttribute("data-format", "orbit");
  await page.locator("#play").tap();
  await page.keyboard.press("v");
  await page.keyboard.press("Tab");
  await expect(detail.locator("[data-field]")).not.toHaveAttribute("inert", "");
  const touch = await fingers(page);
  const pair = (r) => [
    [720 - r, 320],
    [720 + r, 320],
  ];
  const move = (r) => touch("Move", ...pair(r));
  await touch("Start", ...pair(310));
  await move(160);
  await expect(detail).toBeHidden();
  await expect(crumb).toContainText("Voicings");
  await move(95);
  await expect(crumb).not.toContainText("Voicings");
  await expect(crumb).toContainText("Turning");
  await move(51);
  await expect(crumb).not.toContainText("Turning");
  await move(310);
  await expect(detail.locator("[data-pitch]")).toHaveText("F4");
  await expect(detail).toBeVisible();
  await move(51);
  await expect(crumb).not.toContainText("Turning");
  await touch("Cancel");
  await expect(crumb).toContainText("Voicings");
  await expect(detail).toBeVisible();
  await expect(detail.locator("[data-pitch]")).toHaveText("F4");
  await expect(page.locator("#undo")).toBeDisabled();
});

test("a single spread from the score reaches note focus before lift", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("./?voicing");
  const path = page.locator("#crumb");
  await expect(page.locator("#sky")).toHaveAttribute("data-format", "orbit");
  await page.keyboard.press("-");
  await page.keyboard.press("-");
  await expect(path).not.toContainText("Turning");
  const touch = await fingers(page);
  await touch("Start", [670, 320], [770, 320]);
  await touch("Move", [410, 320], [1030, 320]);
  await expect(page.locator("#closeup")).toBeVisible();
  await expect(page.locator("[data-pitch]")).toHaveText("F4");
  await touch("End");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(path).toContainText("Turning");
  await expect(path).not.toContainText("Voicings");
  await expect(page.locator("#undo")).toBeDisabled();
});

test("a velocity sweep is cancellable and commits as one edit during playback", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto("./?rhythm");
  const sky = page.locator("#sky"),
    detail = page.locator("#closeup"),
    v = detail.locator("[data-velocity]");
  await expect(sky).toHaveAttribute("data-format", "orbit");
  await page.locator("#play").tap();
  const touch = await fingers(page);
  await touch("Start", [512, 228]);
  await expect(v).toHaveText("vel 99");
  await touch("End");
  const box = await detail.locator("[data-chart]").boundingBox(),
    x = box.x + box.width / 2,
    y = box.y + box.height / 2,
    r = box.width * 0.35;
  for (const how of ["Cancel", "End"]) {
    await touch("Start", [x - r, y]);
    await touch("Move", [x - r * 0.7, y - r * 0.7]);
    await touch("Move", [x, y - r]);
    await expect(v).toHaveText("vel 64");
    await touch(how);
    if (how === "Cancel") {
      await expect(v).toHaveText("vel 99");
      await expect(page.locator("#undo")).toBeDisabled();
    }
  }
  await expect(page.locator("#undo")).toBeEnabled();
  await page.locator("#undo").tap();
  await expect(page.locator("#undo")).toBeDisabled();
  await page.locator("#source-button").tap();
  await expect(page.locator("#phrase")).toHaveValue(/^hats = \[F#2@0\.78 /);
});
