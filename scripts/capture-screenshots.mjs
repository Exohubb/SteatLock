/**
 * Captures real screenshots of the running application for the README.
 * Requires the API (port 4000) and web (port 5173) dev servers to already
 * be running, and the database to be freshly seeded (npm run prisma:seed)
 * so the numbers shown (seat counts, booking counts, etc.) are clean.
 *
 * Every shot is a plain viewport capture (not `fullPage`), at one of two
 * fixed sizes - desktop (1440x900) or mobile (390x844) - so every image
 * in the README gallery has a consistent, predictable aspect ratio
 * instead of a mix of normal screenshots and page-length scrolling
 * captures of wildly different heights.
 *
 * After capturing, run `python3 scripts/trim-screenshots.py
 * docs/screenshots/*.png` to crop off any trailing blank page background
 * below a page's actual content (e.g. the admin overview, which is much
 * shorter than a full 900px viewport) without touching the width.
 */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const BASE = "http://localhost:5173";
const OUT = new URL("../docs/screenshots/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ channel: "chrome" });

const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });

async function shot(page, name) {
  await page.screenshot({ path: `${OUT}${name}.png` });
  console.log(`saved ${name}.png`);
}

// --- Logged-out landing page (desktop) ---
await desktop.goto(`${BASE}/`);
await desktop.waitForTimeout(400);
await shot(desktop, "01-landing");

// --- Login page ---
await desktop.goto(`${BASE}/login`);
await desktop.waitForTimeout(300);
await shot(desktop, "02-login");

// --- Log in as the demo customer ---
await desktop.getByRole("button", { name: "Customer" }).click();
await desktop.getByRole("button", { name: "Sign in" }).click();
await desktop.waitForURL(`${BASE}/`);
await desktop.waitForTimeout(500);
await shot(desktop, "03-discover-events");

// --- Event detail page ---
await desktop.getByRole("link", { name: /Indie Anthems Live/i }).click();
await desktop.waitForTimeout(400);
await shot(desktop, "04-event-detail");

// --- Book tickets -> digital ticket ---
await desktop.getByRole("button", { name: "Book tickets" }).click();
await desktop.waitForTimeout(500);
await shot(desktop, "05-digital-ticket");

// --- My Bookings ---
await desktop.getByRole("link", { name: "My Bookings" }).click();
await desktop.waitForTimeout(400);
await shot(desktop, "06-my-bookings");

await desktop.waitForTimeout(300);
await desktop.getByRole("button", { name: "Log out" }).click();
await desktop.waitForURL(`${BASE}/login`, { timeout: 10_000 });
console.log("after logout, url:", desktop.url());

// --- Log in as admin ---
// Logging in intentionally lands back on whatever page triggered the
// redirect to /login in the first place (here, "/bookings", since that's
// where the demo customer was logged out from) - not necessarily "/", so
// this deliberately navigates straight to /admin afterward rather than
// asserting a specific post-login URL.
await desktop.getByRole("button", { name: "Admin", exact: true }).click();
await desktop.getByRole("button", { name: "Sign in" }).click();
await desktop.waitForTimeout(800);
await desktop.goto(`${BASE}/admin`);
await desktop.waitForTimeout(400);
await shot(desktop, "07-admin-overview");

await desktop.goto(`${BASE}/admin/events`);
await desktop.waitForTimeout(400);
await shot(desktop, "08-admin-events");

await desktop.goto(`${BASE}/admin/events/new`);
await desktop.waitForTimeout(300);
await shot(desktop, "09-admin-event-form");

// --- Reliability Lab: run one real scenario so the screenshot shows an
// actual measured result, not an empty form. ---
await desktop.goto(`${BASE}/lab`);
await desktop.waitForTimeout(400);
await desktop.getByRole("button", { name: "Run now" }).click();
await desktop.waitForSelector("text=Requests attempted", { timeout: 15000 });
await desktop.waitForTimeout(300);
await shot(desktop, "10-reliability-lab");

await desktop.waitForTimeout(300);
await desktop.getByRole("button", { name: "Log out" }).click();
await desktop.waitForURL(`${BASE}/login`, { timeout: 10_000 });
console.log("after second logout, url:", desktop.url());

// --- Assessment Review Portal: public, no login needed ---
await desktop.goto(`${BASE}/review`);
await desktop.waitForTimeout(600);
await shot(desktop, "11-review-portal");

// --- Mobile viewport: landing and discovery ---
await mobile.goto(`${BASE}/`);
await mobile.waitForTimeout(400);
await shot(mobile, "12-mobile-landing");

await mobile.goto(`${BASE}/login`);
await mobile.getByRole("button", { name: "Customer" }).click();
await mobile.getByRole("button", { name: "Sign in" }).click();
await mobile.waitForURL(`${BASE}/`);
await mobile.waitForTimeout(400);
await shot(mobile, "13-mobile-discover");

await browser.close();
console.log("Done.");
