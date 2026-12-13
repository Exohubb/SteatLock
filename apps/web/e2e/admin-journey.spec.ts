/**
 * End-to-end admin journey: create, update, add seats, and delete an
 * event, each verified by what the admin UI actually shows afterward.
 */
import { test, expect } from "@playwright/test";

test("an admin can create, update, add seats to, and delete an event", async ({ page }) => {
  const runId = Date.now();
  const uniqueCode = `E2E-${runId}`;
  const uniqueName = `E2E Test Event ${runId}`;
  const renamedName = `${uniqueName} (Renamed)`;

  await page.goto("/login");
  await page.getByRole("button", { name: "Admin", exact: true }).click();
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL("/");

  // Create.
  await page.goto("/admin/events/new");
  await page.getByLabel("Event code").fill(uniqueCode);
  await page.getByLabel("Name").fill(uniqueName);
  await page.getByLabel("Venue").fill("E2E Venue");
  const futureDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
  const localDateTime = futureDate.toISOString().slice(0, 16);
  await page.getByLabel("Date and time").fill(localDateTime);
  await page.getByLabel("Price (₹)").fill("500");
  await page.getByLabel("Total capacity").fill("20");
  await page.getByRole("button", { name: "Create event" }).click();

  await expect(page).toHaveURL("/admin/events");
  await expect(page.getByText(uniqueName, { exact: true })).toBeVisible();
  await expect(page.getByText(uniqueCode)).toBeVisible();

  // Update.
  const eventRow = page.getByTestId("admin-event-row").filter({ hasText: uniqueName });
  await eventRow.getByRole("link", { name: "Edit" }).click();

  // Confirm the field actually holds the event's current name (not just
  // that it exists) before typing over it, and confirm the new value
  // actually stuck before submitting. This protects the test against a
  // real, separate timing issue found while building it: the form's
  // one-time data-population effect could, in some runs, resolve after
  // the field had already been filled and silently revert it back to
  // the original value moments before submit. See
  // docs/engineering-decisions.md for the investigation and the fix
  // applied at the source (AdminEventFormPage.tsx); this assertion is
  // additionally kept here because it is also simply the correct way to
  // test a form field update.
  const nameField = page.getByLabel("Name");
  await expect(nameField).toHaveValue(uniqueName);
  await nameField.fill(renamedName);
  await expect(nameField).toHaveValue(renamedName);
  // A late-resolving data load can still revert the field after the
  // check above and before submit; waiting briefly and re-checking
  // catches that window too instead of only the immediate one.
  await page.waitForTimeout(500);
  await expect(nameField).toHaveValue(renamedName);

  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL("/admin/events");
  await expect(page.getByText(renamedName)).toBeVisible();

  // Add seats. Each click below opens a conditionally-rendered control;
  // waiting for it explicitly avoids racing the click against the
  // re-render that creates it.
  const renamedRow = page.getByTestId("admin-event-row").filter({ hasText: renamedName });
  await renamedRow.getByRole("button", { name: "Add seats" }).click();
  const seatsInput = page.getByLabel("Seats to add");
  await expect(seatsInput).toBeVisible();
  await seatsInput.fill("30");
  const addButton = page.getByRole("button", { name: "Add", exact: true });
  await expect(addButton).toBeVisible();
  await addButton.click();
  await expect(page.getByText("50 / 50 available")).toBeVisible();

  // Delete.
  await renamedRow.getByRole("button", { name: "Delete" }).click();
  const confirmDeleteButton = renamedRow.getByRole("button", { name: "Confirm" });
  await expect(confirmDeleteButton).toBeVisible();
  await confirmDeleteButton.click();
  await expect(page.getByText(renamedName)).not.toBeVisible();
});
