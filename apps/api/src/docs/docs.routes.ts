/**
 * Serves the OpenAPI specification as both a raw JSON document and a
 * browsable Swagger UI page. The spec lives in openapi.yaml at the
 * package root, hand-written and kept in sync with the actual routes -
 * this file only loads and serves it.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Router } from "express";
import swaggerUi from "swagger-ui-express";
import YAML from "yaml";

// Resolved relative to the process working directory (apps/api), which is
// true both in dev (tsx, run from apps/api) and in production (node
// dist/src/server.js, also run from apps/api) - unlike a path relative to
// this compiled file's own location, which would differ between the two.
const specPath = resolve(process.cwd(), "openapi.yaml");
const openapiDocument = YAML.parse(readFileSync(specPath, "utf-8"));

export const docsRouter = Router();

docsRouter.get("/openapi.json", (_req, res) => {
  res.json(openapiDocument);
});

docsRouter.use("/docs", swaggerUi.serve, swaggerUi.setup(openapiDocument));
