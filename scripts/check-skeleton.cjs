const fs = require("node:fs");
const assert = require("node:assert/strict");

const requiredPaths = [
  ".mise.toml",
  "README.md",
  "THIRD_PARTY_NOTICES.md",
  "packages/godoc-spec/src/index.mjs",
  "packages/go-doc-extractor/src/index.mjs",
  "packages/go-doc-extractor/tools/hia-godoc-extractor/go.mod",
  "packages/go-doc-extractor/tools/hia-godoc-extractor/main.go",
  "packages/godoc-adapter/src/index.mjs",
  "packages/godoc-runner/src/index.mjs",
  "packages/godoc-runner/src/cli.mjs",
  "packages/godoc-producer/src/index.mjs",
  "fixtures/go/profile/profile.go",
  "examples/standalone/godoc.config.json",
  "dev/roadmap.md",
  "ai/README.md"
];

for (const requiredPath of requiredPaths) {
  assert.ok(fs.existsSync(requiredPath), `Missing required path: ${requiredPath}`);
}

console.log("GoDoc skeleton check passed.");
