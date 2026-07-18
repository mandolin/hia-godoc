import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { extractGoDoc } from "@hia-doc/go-doc-extractor";
import { godocExtractionToHiaDocument } from "@hia-doc/godoc-adapter";
import {
  GODOC_INPUT_KINDS,
  GODOC_OUTPUT_KINDS,
  GODOC_PRODUCER_RESULT_CONTRACT,
  GODOC_PRODUCER_RESULT_VERSION,
  validateGoDocRunnerConfig
} from "./schema.mjs";

export { GODOC_INPUT_KINDS, GODOC_OUTPUT_KINDS } from "./schema.mjs";

/**
 * Run GoDoc extraction for one or more Go package-root inputs.
 *
 * @param {object} config <lang><en>Runner configuration.</en><zh-CN>Runner 配置。</zh-CN></lang>
 * @param {string} config.workspaceRoot <lang><en>Workspace root used for relative paths.</en><zh-CN>用于相对路径计算的工作区根目录。</zh-CN></lang>
 * @param {string} [config.outputDirectory="dist/hia-godoc"] <lang><en>Output directory.</en><zh-CN>输出目录。</zh-CN></lang>
 * @param {Array<object>} config.inputs <lang><en>GoDoc inputs.</en><zh-CN>GoDoc 输入列表。</zh-CN></lang>
 * @returns {Promise<object>} <lang><en>Producer-result manifest.</en><zh-CN>producer-result 清单。</zh-CN></lang>
 * @throws {Error} <lang><en>Thrown when extraction or artifact writing fails.</en><zh-CN>抽取或产物写入失败时抛出。</zh-CN></lang>
 * @lang zh-CN 执行 GoDoc 文档化流水线，生成 extraction、HIA document 与结果清单。
 */
export async function runGoDoc(config) {
  const normalized = normalizeRunConfig(validateGoDocRunnerConfig(config));
  if (normalized.clean) {
    await rm(normalized.outputDirectory, { force: true, recursive: true });
  }
  await mkdir(normalized.outputDirectory, { recursive: true });

  const produced = [];
  const diagnostics = [];

  for (const input of normalized.inputs) {
    const baseName = input.artifactBasePath ?? input.name ?? "godoc";
    const extractionPath = path.join(normalized.outputDirectory, `${baseName}.godoc.json`);
    const hiaPath = path.join(normalized.outputDirectory, `${baseName}.hia.json`);

    const extraction = extractGoDoc({
      workspaceRoot: normalized.workspaceRoot,
      packageDirectory: input.packageDirectory,
      patterns: input.patterns ?? ["."],
      outputPath: extractionPath,
      includeUnexported: input.includeUnexported === true,
      buildTags: input.buildTags ?? [],
      goos: input.goos ?? "",
      goarch: input.goarch ?? ""
    });

    const hiaDocument = godocExtractionToHiaDocument(extraction, {
      documentId: input.hiaDocumentId ?? `${baseName}-hia-document`,
      title: input.title ?? baseName,
      defaultLocale: input.defaultLocale ?? normalized.defaultLocale
    });

    await writeJson(hiaPath, hiaDocument);

    produced.push({
      kind: "godoc-extraction",
      path: normalizeSlashes(path.relative(normalized.outputDirectory, extractionPath)),
      symbols: extraction.symbols.length
    });
    produced.push({
      kind: "hia-document",
      path: normalizeSlashes(path.relative(normalized.outputDirectory, hiaPath)),
      symbols: hiaDocument.symbols.length
    });
    diagnostics.push(...(extraction.diagnostics ?? []));
  }

  const result = {
    contract: GODOC_PRODUCER_RESULT_CONTRACT,
    version: GODOC_PRODUCER_RESULT_VERSION,
    producer: {
      id: "godoc",
      packageName: "@hia-doc/godoc-runner",
      version: "0.1.0"
    },
    status: "success",
    workspaceRoot: normalized.workspaceRoot,
    outputs: GODOC_OUTPUT_KINDS,
    produced,
    diagnostics
  };

  const resultPath = path.join(normalized.outputDirectory, "godoc.producer-result.json");
  await writeJson(resultPath, result);
  return result;
}

function normalizeRunConfig(config) {
  const workspaceRoot = path.resolve(config.workspaceRoot);
  return {
    workspaceRoot,
    outputDirectory: path.resolve(workspaceRoot, config.outputDirectory ?? "dist/hia-godoc"),
    defaultLocale: config.defaultLocale ?? "en",
    clean: config.clean !== false,
    inputs: config.inputs.map((input) => ({
      ...input,
      packageDirectory: path.resolve(workspaceRoot, input.packageDirectory)
    }))
  };
}

async function writeJson(filePath, value) {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function normalizeSlashes(value) {
  return value.replaceAll("\\", "/");
}
