const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");

const out = path.resolve("fixtures/out");
const extractionPath = path.join(out, "example-docs.godoc.json");
const hiaPath = path.join(out, "example-docs.hia.json");
const resultPath = path.join(out, "godoc.producer-result.json");

const extraction = readJson(extractionPath);
const hia = readJson(hiaPath);
const result = readJson(resultPath);

assert.equal(extraction.contract, "godoc-extraction");
assert.equal(extraction.version, "0.1.0-draft");
assert.equal(extraction.sourcesContentPolicy, "none");
assert.ok(Array.isArray(extraction.symbols));
assert.ok(extraction.symbols.length >= 7);
assert.ok(extraction.symbols.some((symbol) => symbol.kind === "go-package" && symbol.name === "profile"));
assert.ok(extraction.symbols.some((symbol) => symbol.kind === "go-type" && symbol.name === "Profile"));
assert.ok(extraction.symbols.some((symbol) => symbol.kind === "go-field" && symbol.name === "Name"));
assert.ok(extraction.symbols.some((symbol) => symbol.kind === "go-interface-method" && symbol.name === "Format"));
assert.ok(extraction.symbols.some((symbol) => symbol.kind === "go-function" && symbol.name === "DisplayName"));
assert.ok(extraction.symbols.some((symbol) => symbol.kind === "go-method" && symbol.name === "Label"));
assert.ok(extraction.symbols.some((symbol) => symbol.kind === "go-const" && symbol.name === "DefaultDisplayName"));
assert.ok(extraction.symbols.some((symbol) => symbol.kind === "go-var" && symbol.name === "DefaultProfile"));

for (const symbol of extraction.symbols) {
  assert.ok(!("sourcesContent" in symbol));
  if (symbol.source?.path) {
    assert.equal(path.isAbsolute(symbol.source.path), false);
  }
}

assert.equal(hia.schemaVersion, "0.2.0");
assert.equal(hia.profile.id, "godoc");
assert.ok(hia.symbols.length >= extraction.symbols.length);
assert.ok(Array.isArray(hia.nodes[0].symbolIds), "HIA root node must reference symbols through symbolIds.");
assert.ok(!("children" in hia.nodes[0]), "HIA root node must not use string children.");
for (const symbol of hia.symbols) {
  assert.ok(symbol.name, `HIA symbol must have a non-empty name: ${symbol.id}`);
  assert.ok(!("summary" in symbol) || symbol.summary, `HIA symbol summary must be omitted or non-empty: ${symbol.id}`);
}
assert.equal(result.contract, "documentation-producer-result");
assert.equal(result.status, "success");

console.log("GoDoc fixture check passed.");

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}
