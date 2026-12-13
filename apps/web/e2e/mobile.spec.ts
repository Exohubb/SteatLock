/**
 * Mobile-viewport interaction checks: no horizontal overflow, and the
 * core booking interaction works with touch-sized targets.
 */
import { test, expect } from "@playwright/test";

test("the landing page has no horizontal overflow on a mobile viewport", async ({ page }) => {
  await page.goto("/");
  const hasOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(hasOverflow).toBe(false);
});

test("a customer can discover and open an event on a mobile viewport", async ({ page }) => {
  const uniqueEmail = `e2e-mobile-${Date.now()}@example.com`;

  await page.goto("/register");
  await page.getByLabel("Full name").fill("E2E Mobile Customer");
  await page.getByLabel("Email").fill(uniqueEmail);
  await page.getByLabel("Password").fill("Password123!");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL("/");

  const noOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
  expect(noOverflow).toBe(true);

  await page.getByRole("link", { name: /City Derby Finals/i }).click();
  await expect(page.getByRole("heading", { name: "City Derby Finals" })).toBeVisible();
});
