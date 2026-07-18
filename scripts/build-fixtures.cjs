const { pathToFileURL } = require("node:url");
const path = require("node:path");

async function main() {
  const modulePath = pathToFileURL(path.resolve("packages/godoc-runner/src/index.mjs")).href;
  const { runGoDoc } = await import(modulePath);
  const result = await runGoDoc({
    workspaceRoot: process.cwd(),
    outputDirectory: "fixtures/out",
    inputs: [
      {
        kind: "go-package-root",
        packageDirectory: "fixtures/go",
        patterns: ["./profile"],
        artifactBasePath: "example-docs",
        title: "Example GoDoc API",
        hiaDocumentId: "example-godoc-api"
      }
    ]
  });

  console.log(`Built GoDoc fixture with ${result.produced.length} output entries.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
