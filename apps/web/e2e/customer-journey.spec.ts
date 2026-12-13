/**
 * End-to-end customer journey: register, discover, filter, book, view
 * history, cancel. Runs against the real API and a real browser, not a
 * mocked network layer.
 */
import { test, expect } from "@playwright/test";

test("a new customer can register, filter events, book, and cancel", async ({ page }) => {
  const uniqueEmail = `e2e-customer-${Date.now()}@example.com`;

  // Register.
  await page.goto("/register");
  await page.getByLabel("Full name").fill("E2E Customer");
  await page.getByLabel("Email").fill(uniqueEmail);
  await page.getByLabel("Password").fill("Password123!");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL("/");

  // Filter events by category; the sports event should appear, a concert
  // should not.
  await page.getByRole("combobox", { name: "Category" }).selectOption("SPORTS");
  await expect(page.getByText("City Derby Finals")).toBeVisible();
  await expect(page.getByText("Indie Anthems Live")).not.toBeVisible();

  // Navigate back to an unfiltered view and book the sports event (seeded
  // with 1000 seats, so repeated test runs never exhaust it).
  await page.goto("/");
  await page.getByRole("link", { name: /City Derby Finals/i }).click();
  await expect(page.getByRole("heading", { name: "City Derby Finals" })).toBeVisible();

  await page.getByRole("button", { name: "Book tickets" }).click();
  await expect(page.getByText("Confirmed")).toBeVisible();
  const referenceLocator = page.locator("text=/SL-[A-F0-9]+/");
  await expect(referenceLocator).toBeVisible();
  const reference = await referenceLocator.textContent();

  // The booking appears in My Bookings and can be cancelled.
  await page.getByRole("link", { name: "My Bookings" }).click();
  await expect(page.getByText(reference!.trim())).toBeVisible();

  await page.getByRole("button", { name: "Cancel booking" }).first().click();
  const confirmButton = page.getByRole("button", { name: "Yes, cancel" });
  await expect(confirmButton).toBeVisible();
  await confirmButton.click();
  await expect(page.getByText("Cancelled").first()).toBeVisible();
});
