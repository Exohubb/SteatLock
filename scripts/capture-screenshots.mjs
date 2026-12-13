/**
 * Captures real screenshots of the running application for the README.
 * Requires the API (port 4000) and web (port 5173) dev servers to already
 * be running, and the database to be seeded (npm run prisma:seed).
 */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const BASE = "http://localhost:5173";
const OUT = new URL("../docs/screenshots/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

async function shot(name) {
  await page.screenshot({ path: `${OUT}${name}.png` });
  console.log(`saved ${name}.png`);
}

// Login page
await page.goto(`${BASE}/login`);
await page.waitForTimeout(300);
await shot("01-login");

// Log in as the demo customer
await page.getByRole("button", { name: "Customer" }).click();
await page.getByRole("button", { name: "Sign in" }).click();
await page.waitForURL(`${BASE}/`);
await page.waitForTimeout(500);
await shot("02-discover-events");

// Event detail page
await page.getByRole("link", { name: /Indie Anthems Live/i }).click();
await page.waitForTimeout(400);
await shot("03-event-detail");

// Book tickets
await page.getByRole("button", { name: "Book tickets" }).click();
await page.waitForTimeout(500);
await shot("04-digital-ticket");

// My Bookings
await page.getByRole("link", { name: "My Bookings" }).click();
await page.waitForTimeout(400);
await shot("05-my-bookings");

await page.getByRole("button", { name: "Log out" }).click();
await page.waitForURL(`${BASE}/login`);

// Log in as admin. A full reload (rather than an SPA link click) avoids an
// intermittent React 19 StrictMode double-render quirk in dev mode that
// occasionally bounced client-side navigation to /admin back to "/"; it
// does not occur in the production build.
await page.getByRole("button", { name: "Admin", exact: true }).click();
await page.getByRole("button", { name: "Sign in" }).click();
await page.waitForURL(`${BASE}/`);
await page.goto(`${BASE}/admin`);
await page.waitForTimeout(400);
await shot("06-admin-events");

await page.goto(`${BASE}/admin/events/new`);
await page.waitForTimeout(300);
await shot("07-admin-event-form");

// Mobile viewport of the discovery page
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(`${BASE}/`);
await page.waitForTimeout(400);
await shot("08-mobile-discover");

await browser.close();
console.log("Done.");
