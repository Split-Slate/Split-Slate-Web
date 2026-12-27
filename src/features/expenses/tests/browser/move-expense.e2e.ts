import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

import type * as DbModule from "@/shared/configs/db";
import type * as StoreModule from "@/shared/configs/store";

import type { OnboardingSettings } from "@/shared/types/domain.types";

const COUNTDOWN_TIMEOUT = 9_000;

const openMoveFromMenu = async (page: Page) => {
  await page.getByRole("button", { name: "Actions for Dinner", exact: true }).click();
  await page.getByRole("menuitem", { name: "Move to another group", exact: true }).click();
};

test.beforeEach(async ({ page }) => {
  await page.goto("/onboarding");
  await page.waitForFunction(async () => {
    const modulePath = "/src/shared/configs/store/index.ts";
    const { useStore } = (await import(/* @vite-ignore */ modulePath)) as typeof StoreModule;
    return useStore.getState().initialized;
  });
  await page.evaluate(async () => {
    const modulePath = "/src/shared/configs/db.ts";
    const { db } = (await import(/* @vite-ignore */ modulePath)) as typeof DbModule;
    await db.localUser.put({ id: "self", name: "Amy", icon: "🦊" });
    await db.people.bulkPut([
      { id: "self", name: "Amy", icon: "🦊" },
      { id: "friend", name: "Bea", icon: "🐻" },
    ]);
    const group = { icon: "🏕️", frequentPayerIds: [] };
    await db.groups.bulkPut([
      { ...group, id: "trip", name: "Weekend Trip", currency: "INR", createdAt: 1 },
      { ...group, id: "goa", name: "Goa", currency: "INR", createdAt: 2 },
      { ...group, id: "usa", name: "New York", currency: "USD", createdAt: 3 },
    ]);
    await db.members.bulkPut([
      { id: "a", groupId: "trip", personId: "self" },
      { id: "b", groupId: "trip", personId: "friend" },
      { id: "x", groupId: "goa", personId: "self" },
      { id: "u", groupId: "usa", personId: "self" },
    ]);
    await db.categories.put({
      id: "food",
      groupId: "trip",
      name: "Food",
      icon: "🍽️",
      isActive: true,
    });
    await db.tags.put({ id: "fun", groupId: "trip", name: "Fun", color: "#123456" });
    await db.expenses.put({
      expenseId: "dinner",
      groupId: "trip",
      expenseName: "Dinner",
      categoryId: "food",
      createdBy: "a",
      createdAt: 1,
      when: new Date(2026, 8, 20, 12).getTime(),
      splitType: "equal",
      splitMeta: [],
      tagIds: ["fun"],
      attachmentIds: [],
      transactions: {
        paid: [{ memberId: "a", amount: 10000 }],
        owes: [
          { memberId: "a", amount: 5000 },
          { memberId: "b", amount: 5000 },
        ],
      },
    });
    const onboarding: OnboardingSettings = {
      id: "onboarding",
      complete: true,
      lastCompletedStep: "members",
      groupId: "trip",
    };
    await db.settings.put(onboarding);
  });
  await page.goto("/groups/trip/expenses");
});

test("lists what is missing, waits five seconds, then moves from the menu", async ({ page }) => {
  await openMoveFromMenu(page);
  const choose = page.getByRole("dialog", { name: "Move to another group", exact: true });
  await expect(choose.getByRole("radio", { name: /New York/u })).toBeDisabled();
  await expect(choose.getByRole("radio", { name: /Goa/u })).toBeChecked();
  await choose.getByRole("button", { name: "Next", exact: true }).click();

  const confirm = page.getByRole("dialog", { name: "Confirm move", exact: true });
  const added = confirm.getByRole("region", { name: "Added to Goa", exact: true });
  await expect(added).toContainText("Missing in Goa. We’ll add:");
  await expect(added).toContainText("Bea");
  await expect(added).toContainText("Food");
  await expect(added).toContainText("Fun");
  await expect(added).not.toContainText("Amy");
  await expect(confirm.getByRole("button", { name: /^OK/u })).toBeDisabled();
  const ok = confirm.getByRole("button", { name: "OK, move", exact: true });
  await expect(ok).toBeEnabled({ timeout: COUNTDOWN_TIMEOUT });
  await ok.click();

  await expect(confirm).toHaveCount(0);
  await expect(page).toHaveURL(/\/groups\/trip\/expenses$/u);
  await expect(page.locator('[data-expense-id="dinner"]')).toHaveCount(0);
  await page.goto("/groups/goa/expenses");
  await expect(page.locator('[data-expense-id="dinner"]')).toBeVisible();
  await page.goto("/groups/goa/members");
  await expect(page.locator("main")).toContainText("Bea");
});

test("restarts the wait after Back and writes nothing on cancel", async ({ page }) => {
  await openMoveFromMenu(page);
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByRole("button", { name: "OK, move", exact: true })).toBeEnabled({
    timeout: COUNTDOWN_TIMEOUT,
  });
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByRole("button", { name: /^OK \(/u })).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  await expect(page.locator('[data-expense-id="dinner"]')).toBeVisible();
});

test("moves from the expense page and opens the expense in its new group", async ({ page }) => {
  await page.goto("/groups/trip/expenses/dinner");
  await page.getByRole("button", { name: "Move to another group", exact: true }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  const ok = page.getByRole("button", { name: "OK, move", exact: true });
  await expect(ok).toBeEnabled({ timeout: COUNTDOWN_TIMEOUT });
  await ok.click();
  await expect(page).toHaveURL(/\/groups\/goa\/expenses\/dinner$/u);
  await expect(page.getByRole("heading", { name: "Dinner", exact: true })).toBeVisible();
});

test("keeps edit, move, and delete together on one row at every width", async ({ page }) => {
  await page.goto("/groups/trip/expenses/dinner");
  const back = page.getByRole("link", { name: "Back to expenses", exact: true });
  const edit = page.getByRole("link", { name: "Edit expense", exact: true });
  const move = page.getByRole("button", { name: "Move to another group", exact: true });
  const remove = page.getByRole("button", { name: "Delete expense", exact: true });
  for (const width of [320, 360, 390, 640, 768, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(move.getByText("Move to another group")).toBeVisible({ visible: width >= 1280 });
    await expect(async () => {
      const boxes = [];
      for (const action of [back, edit, move, remove]) boxes.push((await action.boundingBox())!);
      for (const [index, box] of boxes.entries()) {
        expect(box.y).toBeCloseTo(boxes[0].y, 0);
        expect(box.height).toBeCloseTo(boxes[0].height, 0);
        expect(box.x + box.width).toBeLessThanOrEqual(boxes[index + 1]?.x ?? width);
      }
    }).toPass({ timeout: 5000 });
    for (const action of [back, edit, move, remove]) {
      expect(
        await action.evaluate((element) => element.scrollWidth - element.clientWidth),
      ).toBeLessThanOrEqual(1);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
  }
});

test("does not offer moving on the edit page", async ({ page }) => {
  await page.goto("/groups/trip/expenses/dinner/edit");
  await expect(page.getByRole("button", { name: "Save changes", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Move to/u })).toHaveCount(0);
});

test("explains when no group with the same currency exists", async ({ page }) => {
  await page.evaluate(async () => {
    const modulePath = "/src/shared/configs/db.ts";
    const { db } = (await import(/* @vite-ignore */ modulePath)) as typeof DbModule;
    await db.groups.update("goa", { currency: "EUR" });
  });
  await page.reload();
  await openMoveFromMenu(page);
  const dialog = page.getByRole("dialog", { name: "Move to another group", exact: true });
  await expect(dialog).toContainText("You need another INR group first.");
  await expect(dialog.getByRole("button", { name: "Next", exact: true })).toHaveCount(0);
  await dialog.getByRole("link", { name: "Create one", exact: true }).click();
  await expect(page).toHaveURL(/\/groups\/new$/u);
});

test("keeps long names inside the confirmation at 320px", async ({ page }) => {
  await page.evaluate(async () => {
    const modulePath = "/src/shared/configs/db.ts";
    const { db } = (await import(/* @vite-ignore */ modulePath)) as typeof DbModule;
    const long = "Extraordinarily".repeat(4);
    await db.groups.update("goa", { name: `${long} group` });
    await db.people.update("friend", { name: `${long} person` });
    await db.categories.update("food", { name: `${long} category` });
    await db.expenses.update("dinner", { expenseName: "Dinner" });
  });
  await page.reload();
  await openMoveFromMenu(page);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.getByRole("button", { name: "Next", exact: true }).click();
  const confirm = page.getByRole("dialog", { name: "Confirm move", exact: true });
  await expect(confirm.getByRole("button", { name: /^OK/u })).toBeInViewport({ ratio: 1 });
  const overflow = await confirm.evaluate((dialog) =>
    [dialog, ...dialog.querySelectorAll(".dialog-body, section, .chip")]
      .filter((element) => element.scrollWidth > element.clientWidth + 1)
      .map((element) => element.className),
  );
  expect(overflow).toEqual([]);
});
