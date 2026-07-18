const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");

const resultPath = path.resolve("dist/standalone/godoc.producer-result.json");
const extractionPath = path.resolve("dist/standalone/standalone-example.godoc.json");
const hiaPath = path.resolve("dist/standalone/standalone-example.hia.json");

assert.ok(fs.existsSync(resultPath), "Standalone producer result is missing. Run npm run smoke:standalone first.");
assert.ok(fs.existsSync(extractionPath), "Standalone GoDoc extraction is missing.");
assert.ok(fs.existsSync(hiaPath), "Standalone HIA document is missing.");

const result = JSON.parse(fs.readFileSync(resultPath, "utf8"));
assert.equal(result.status, "success");
assert.ok(result.produced.some((entry) => entry.kind === "godoc-extraction"));
assert.ok(result.produced.some((entry) => entry.kind === "hia-document"));

console.log("Standalone GoDoc smoke check passed.");
