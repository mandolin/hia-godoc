import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { extractGoDoc } from "../packages/go-doc-extractor/src/index.mjs";
import { godocExtractionToHiaDocument } from "../packages/godoc-adapter/src/index.mjs";
import { runGoDoc } from "../packages/godoc-runner/src/index.mjs";
import { godocProducer } from "../packages/godoc-producer/src/index.mjs";

const repoRoot = path.resolve(fileURLToPath(new URL("..", import.meta.url)));

test("extracts Go doc comments through the Go helper", async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), "hia-godoc-test-"));
  try {
    const outputPath = path.join(tempRoot, "example.godoc.json");
    const artifact = extractGoDoc({
      workspaceRoot: repoRoot,
      packageDirectory: "fixtures/go",
      patterns: ["./profile"],
      outputPath
    });

    assert.equal(artifact.contract, "godoc-extraction");
    assert.ok(artifact.symbols.some((symbol) => symbol.kind === "go-function" && symbol.name === "DisplayName"));
    assert.ok(artifact.symbols.some((symbol) => symbol.kind === "go-method" && symbol.name === "Label"));

    const hia = godocExtractionToHiaDocument(artifact, { title: "Fixture GoDoc" });
    assert.equal(hia.profile.id, "godoc");
    assert.ok(Array.isArray(hia.nodes[0].symbolIds));
    assert.ok(!("children" in hia.nodes[0]));
    assert.ok(hia.symbols.every((symbol) => symbol.name));
    assert.ok(hia.symbols.every((symbol) => !("summary" in symbol) || symbol.summary));
    assert.ok(hia.symbols.some((symbol) => symbol.source?.definedIn?.language === "go"));
  } finally {
    await rm(tempRoot, { force: true, recursive: true });
  }
});

test("runs GoDoc producer through the standalone runner", async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), "hia-godoc-runner-"));
  try {
    const result = await runGoDoc({
      workspaceRoot: repoRoot,
      outputDirectory: tempRoot,
      inputs: [
        {
          kind: "go-package-root",
          packageDirectory: "fixtures/go",
          patterns: ["./profile"],
          artifactBasePath: "fixture"
        }
      ]
    });

    assert.equal(result.status, "success");
    assert.ok(result.produced.some((entry) => entry.kind === "hia-document"));
  } finally {
    await rm(tempRoot, { force: true, recursive: true });
  }
});

test("exposes a HIA producer descriptor", () => {
  assert.equal(godocProducer.id, "godoc");
  assert.ok(godocProducer.inputKinds.includes("go-package-root"));
  assert.equal(typeof godocProducer.produce, "function");
});
