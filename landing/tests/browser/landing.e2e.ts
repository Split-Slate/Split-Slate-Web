import { expect, test } from "@playwright/test";

test("filters all eight captures, wraps navigation, and restores focus and scroll", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".product-preview-section")).toHaveClass(/gallery-enhanced/u);
  const opener = page.locator('[data-gallery-open="group"]');
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  await opener.scrollIntoViewIfNeeded();
  await opener.click();
  const dialog = page.locator("#screenshot-gallery");
  await expect(dialog).toBeVisible();
  const scrollY = await page.evaluate(() => -Number.parseFloat(document.body.style.top));
  const image = dialog.locator("[data-gallery-image]");
  const caption = dialog.locator("[data-gallery-caption]");
  await expect(dialog.locator('[data-gallery-select-device="all"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(dialog.locator("[data-gallery-thumbnails] button:not([hidden])")).toHaveCount(8);
  for (const [device, count] of [
    ["desktop", 3],
    ["mobile", 5],
  ] as const) {
    await dialog.locator(`[data-gallery-select-device="${device}"]`).click();
    await expect(dialog.locator("[data-gallery-thumbnails] button:not([hidden])")).toHaveCount(
      count,
    );
    await expect(caption).toContainText(` / ${count} ·`);
    const first = await image.getAttribute("src");
    for (let index = 0; index < count; index += 1) await page.keyboard.press("ArrowRight");
    await expect(image).toHaveAttribute("src", first!);
    await expect(dialog.locator(`[data-gallery-select-device="${device}"]`)).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  }
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(opener).toBeFocused();
  await expect
    .poll(() => page.evaluate((expected) => Math.abs(window.scrollY - expected), scrollY))
    .toBeLessThan(1);
  await opener.click();
  await expect(dialog.locator("[data-gallery-thumbnails] button:not([hidden])")).toHaveCount(8);
  await dialog.locator("[data-gallery-close]").click();
  await expect(dialog).not.toBeVisible();
});

test("loads quick split on demand and settles a multi-payer split", async ({ page }) => {
  await page.goto("/");
  const calculator = page.locator('script[src*="components/quick-split/index.js"]');
  await expect(page.getByLabel("Who’s splitting?")).toBeEnabled();
  await expect(calculator).toHaveCount(0);

  await page.getByLabel("Who’s splitting?").fill("Maya, Dev, Leo");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await expect(calculator).toHaveCount(1);

  const form = page.locator(".qs-panel form").last();
  await form.getByLabel("What for?").fill("Dinner");
  await form.getByLabel(/^Amount \(/u).fill("100");
  await form.getByLabel("Who paid?").selectOption({ label: "Maya" });
  await form.getByRole("button", { name: "Add expense" }).click();
  // The leftover paisa goes to Maya, so both repayments are exact.
  await expect(page.locator(".qs-transfers li")).toHaveText([
    "Dev pays Maya₹33.33",
    "Leo pays Maya₹33.33",
  ]);

  await form.getByLabel("What for?").fill("Stay");
  await form.getByLabel(/^Amount \(/u).fill("600");
  await form.getByLabel("Who paid?").selectOption("multiple");
  const payers = form.getByRole("group", { name: "Who paid, and how much?" });
  await payers.getByRole("checkbox", { name: "Dev" }).check();
  await payers.getByRole("checkbox", { name: "Leo" }).check();
  await payers.getByLabel("Amount paid for Dev").fill("400");
  await form.getByRole("button", { name: "Add expense" }).click();
  await expect(page.locator(".qs-card-total strong")).toHaveText("₹700");
  await expect(page.locator(".qs-transfers li")).toHaveText([
    "Maya pays Dev₹133.34",
    "Leo pays Dev₹33.33",
  ]);

  await page.reload();
  await page.locator("#quick-split").scrollIntoViewIfNeeded();
  await expect(page.locator(".qs-expenses li")).toHaveCount(2);

  await page.getByRole("button", { name: "Clear everything" }).click();
  await expect(page.locator(".qs-expenses li")).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator(".qs-expenses li")).toHaveCount(2);

  await page.getByRole("button", { name: "View result full screen" }).click();
  await expect(page.locator(".qs-dialog .qs-card")).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.locator(".qs-dialog")).not.toBeVisible();

  await page.getByRole("button", { name: "Clear everything" }).click();
  await expect(page.locator(".qs-notice")).toContainText("Cleared.");
  await expect(page.locator(".qs-notice")).toHaveClass(/is-empty/u, { timeout: 4500 });
  await expect(page.getByRole("button", { name: "Undo" })).toBeHidden();
});

test("calculates every quick split method exactly", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Who’s splitting?").fill("Maya, Dev, Leo");
  await page.getByRole("button", { name: "Try the demo" }).click();
  const form = page.locator(".qs-panel form").last();
  await form.getByLabel(/^Amount \(/u).fill("1,200");
  await form.getByRole("button", { name: "Split differently" }).click();
  for (const [method, values, amounts] of [
    ["Unequal", ["600", "400", ""], ["₹600", "₹400", "₹200"]],
    ["Shares", ["2", "", ""], ["₹600", "₹300", "₹300"]],
    ["Percentage", ["50", "30", ""], ["₹600", "₹360", "₹240"]],
    ["Adjust", ["100", "", "-100"], ["₹500", "₹400", "₹300"]],
  ] as const) {
    await form.getByRole("button", { name: method, exact: true }).click();
    for (const [index, name] of ["Maya", "Dev", "Leo"].entries()) {
      await form.getByLabel(`${method} for ${name}`).fill(values[index]);
    }
    await expect(form.locator(".qs-row-amount")).toHaveText([...amounts]);
  }
  await form.getByRole("button", { name: "Unequal", exact: true }).click();
  for (const name of ["Maya", "Dev", "Leo"]) {
    await form.getByLabel(`Unequal for ${name}`).fill("300");
  }
  await expect(form.locator("#qs-split-hint")).toHaveText("₹300 left to assign.");
});

test("keeps static content and direct screenshot links usable without JavaScript", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto(baseURL!);
    await expect(page.locator("[data-story-fallback]")).toBeVisible();
    await expect(page.locator("#quick-names")).toBeDisabled();
    const opener = page.locator('[data-gallery-open="group"]');
    await opener.scrollIntoViewIfNeeded();
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    const popupPromise = page.waitForEvent("popup");
    await opener.locator("img").click();
    const popup = await popupPromise;
    await expect(popup).toHaveURL(/images\/group-desktop\.png$/u);
    await expect
      .poll(() => popup.locator("img").evaluate((image: HTMLImageElement) => image.naturalWidth))
      .toBeGreaterThan(0);
  } finally {
    await context.close();
  }
});

test("caches the complete landing snapshot and opens every screenshot offline", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  const cacheNames = await page.evaluate(() => caches.keys());
  expect(cacheNames.some((name) => name.startsWith("split-slate-landing:"))).toBe(true);
  await context.setOffline(true);
  await page.goto("/index.html?source=offline#screenshots");
  await expect(page).toHaveURL(/index\.html\?source=offline#screenshots$/u);
  await expect(page.locator(".product-preview-section")).toHaveClass(/gallery-enhanced/u);
  await page.locator('[data-gallery-open="group"]').click();
  const image = page.locator("[data-gallery-image]");
  const sources = new Set<string>();
  for (let index = 0; index < 8; index += 1) {
    await expect
      .poll(() =>
        image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0),
      )
      .toBe(true);
    sources.add((await image.getAttribute("src"))!);
    await page.locator("[data-gallery-next]").click();
  }
  expect(sources.size).toBe(8);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Or fill it in with an example" }).click();
  await expect(page.locator(".qs-expenses li")).toHaveCount(3);
});

test("has no runtime errors or horizontal overflow across representative layouts", async ({
  page,
}) => {
  // Five full-page captures need a larger budget than a single interactive journey.
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  for (const viewport of [
    { width: 280, height: 480 },
    { width: 390, height: 844 },
    { width: 820, height: 900 },
    { width: 1440, height: 900 },
    { width: 1920, height: 1080 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    const layout = await page.evaluate(() => ({
      viewport: window.innerWidth,
      width: document.documentElement.scrollWidth,
      overflowing: [...document.querySelectorAll<HTMLElement>("body *")]
        .filter((element) => element.getBoundingClientRect().right > window.innerWidth + 1)
        .filter((element) => {
          for (
            let parent = element.parentElement;
            parent && parent !== document.body;
            parent = parent.parentElement
          ) {
            if (["hidden", "clip", "auto", "scroll"].includes(getComputedStyle(parent).overflowX))
              return false;
          }
          return true;
        })
        .slice(0, 20)
        .map((element) => ({
          className: element.className,
          width: element.getBoundingClientRect().width,
        })),
    }));
    expect(layout, `Layout at ${viewport.width}px`).toMatchObject({ width: expect.any(Number) });
    expect(layout.width, JSON.stringify(layout)).toBeLessThanOrEqual(layout.viewport + 1);
    await expect(page.locator('[data-gallery-open="group"]')).toBeVisible();
    const screenshot = test.info().outputPath(`landing-${viewport.width}.png`);
    await page.screenshot({ path: screenshot, fullPage: true });
    await test.info().attach(`landing-${viewport.width}`, {
      path: screenshot,
      contentType: "image/png",
    });
  }
  expect(errors).toEqual([]);
});

test("scrolls the illustration forward and backward without losing its exact state", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const story = page.locator("#expense-story");
  await expect(story).toHaveClass(/ss-enhanced/u);
  await page.evaluate(() => document.fonts.ready);
  // Enhancement mounts before its first animation-frame layout measurement.
  await page.waitForFunction(() => {
    const section = document.querySelector<HTMLElement>("#expense-story")!;
    return (
      Number.parseFloat(section.style.getPropertyValue("--ss-story-height")) > window.innerHeight
    );
  });
  await page.evaluate(() => {
    const section = document.querySelector<HTMLElement>("#expense-story")!;
    const height = Number.parseFloat(section.style.getPropertyValue("--ss-story-height"));
    window.scrollTo({ top: section.offsetTop + height - window.innerHeight, behavior: "instant" });
  });
  await expect(story.locator("[data-story-total]").first()).toHaveText("$150.00");
  await expect(story.locator("[data-story-position]")).toHaveText("+$70.00");
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await expect(story.locator("[data-story-total]").first()).toHaveText("$0.00");
  await page.getByRole("button", { name: "Pause animations", exact: true }).click();
  await expect(page.locator("[data-story-fallback]")).toBeVisible();
});
