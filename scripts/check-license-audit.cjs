const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");

const packagesDir = path.resolve("packages");
const packageFiles = fs.readdirSync(packagesDir).map((name) => path.join(packagesDir, name, "package.json"));
const denied = ["GPL", "AGPL", "LGPL", "SSPL", "BUSL", "BSL"];

for (const packageFile of packageFiles) {
  const manifest = JSON.parse(fs.readFileSync(packageFile, "utf8"));
  assert.equal(manifest.license, "MIT", `${manifest.name} must remain MIT for P1.`);

  for (const dependencyName of Object.keys(manifest.dependencies ?? {})) {
    assert.ok(
      dependencyName.startsWith("@hia-doc/"),
      `${manifest.name} has unexpected external npm dependency ${dependencyName}`
    );
  }

  for (const deniedToken of denied) {
    assert.ok(!String(manifest.license).includes(deniedToken), `${manifest.name} uses denied license ${deniedToken}`);
  }
}

const goMod = fs.readFileSync(
  path.resolve("packages/go-doc-extractor/tools/hia-godoc-extractor/go.mod"),
  "utf8"
);
assert.match(goMod, /golang\.org\/x\/tools v0\.48\.0/);
assert.match(goMod, /golang\.org\/x\/mod v0\.38\.0/);
assert.match(goMod, /golang\.org\/x\/sync v0\.22\.0/);

const notices = fs.readFileSync(path.resolve("THIRD_PARTY_NOTICES.md"), "utf8");
assert.match(notices, /golang\.org\/x\/tools/);
assert.match(notices, /golang\.org\/x\/mod/);
assert.match(notices, /golang\.org\/x\/sync/);
assert.match(notices, /BSD-3-Clause/);

console.log("GoDoc license audit passed.");
