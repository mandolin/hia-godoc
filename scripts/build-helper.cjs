const { pathToFileURL } = require("node:url");
const path = require("node:path");

async function main() {
  const modulePath = pathToFileURL(path.resolve("packages/go-doc-extractor/src/index.mjs")).href;
  const { buildGoDocHelper } = await import(modulePath);
  const helper = buildGoDocHelper();
  console.log(`Built GoDoc helper at ${helper.executablePath}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
