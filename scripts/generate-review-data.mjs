/**
 * Generates apps/web/public/review-data.json for the Assessment Review
 * Portal (/review) from real sources only:
 *   - docs/requirements.json (the requirement-to-test mapping, hand
 *     written once and reviewed for accuracy, not auto-discovered)
 *   - an actual Vitest run's JSON output (so "verified" means a real
 *     test with this requirement's tag passed on this run, not that a
 *     test merely exists somewhere)
 *   - git log, for the most recent real commit touching each
 *     requirement's files
 *
 * Run with: npm run review:build (from the repo root)
 */
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const apiDir = join(repoRoot, "apps/api");
const testOutputPath = join(repoRoot, ".review-test-output.json");

console.log("Running the API test suite to get real, current results...");
try {
  execSync(`npx vitest run --reporter=json --outputFile=${testOutputPath}`, {
    cwd: apiDir,
    stdio: "inherit",
  });
} catch {
  // Vitest exits non-zero if any test fails - that is itself meaningful
  // data for the portal (a requirement whose test is failing right now),
  // not a reason to abort generation.
  console.warn("Test suite reported failures; continuing to generate the portal with that real result.");
}

const testReport = JSON.parse(readFileSync(testOutputPath, "utf-8"));
const allAssertions = testReport.testResults.flatMap((file) =>
  file.assertionResults.map((assertion) => ({ fullName: assertion.fullName, status: assertion.status })),
);

function gitLogFor(relativePaths) {
  try {
    const output = execSync(
      `git log -1 "--format=%H|%ad|%s" --date=short -- ${relativePaths.map((p) => `"${p}"`).join(" ")}`,
      { cwd: repoRoot, encoding: "utf-8" },
    ).trim();
    if (!output) return null;
    const [sha, date, ...messageParts] = output.split("|");
    return { sha: sha.slice(0, 7), date, message: messageParts.join("|") };
  } catch {
    return null;
  }
}

const requirements = JSON.parse(readFileSync(join(repoRoot, "docs/requirements.json"), "utf-8"));

const enriched = requirements.map((req) => {
  const match = allAssertions.find((a) => a.fullName.includes(req.testTag));
  const commit = gitLogFor([...req.implementation, req.testFile]);
  return {
    ...req,
    status: !match ? "no-matching-test-found" : match.status === "passed" ? "verified" : "test-failing",
  commit,
  };
});

const headSha = execSync("git rev-parse --short HEAD", { cwd: repoRoot, encoding: "utf-8" }).trim();

const output = {
  generatedAt: new Date().toISOString(),
  repositoryHeadCommit: headSha,
  testSummary: {
    numTotalTests: testReport.numTotalTests,
    numPassedTests: testReport.numPassedTests,
    numFailedTests: testReport.numFailedTests,
  },
  requirements: enriched,
};

const outDir = join(repoRoot, "apps/web/public");
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "review-data.json"), JSON.stringify(output, null, 2));

const verifiedCount = enriched.filter((r) => r.status === "verified").length;
console.log(`Wrote review-data.json: ${verifiedCount}/${enriched.length} requirements verified by a passing test.`);
