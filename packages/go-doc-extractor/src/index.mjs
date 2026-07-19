import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PACKAGE_ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const HELPER_ROOT = path.join(PACKAGE_ROOT, "tools", "hia-godoc-extractor");
const DEFAULT_GO_VERSION = "1.26.5";
const FALLBACK_GOPROXY = "https://goproxy.cn,direct";

/**
 * Build the Go helper used by the extractor package.
 *
 * @param {object} [options] <lang><en>Build options.</en><zh-CN>构建选项。</zh-CN></lang>
 * @param {string} [options.outputDirectory] <lang><en>Directory that receives the helper executable.</en><zh-CN>接收 helper 可执行文件的目录。</zh-CN></lang>
 * @param {string} [options.goCommand] <lang><en>Go command override.</en><zh-CN>Go 命令覆盖值。</zh-CN></lang>
 * @returns {{executablePath: string}} <lang><en>Built helper executable path.</en><zh-CN>已构建 helper 可执行文件路径。</zh-CN></lang>
 * @throws {Error} <lang><en>Thrown when Go is unavailable or compilation fails.</en><zh-CN>当 Go 不可用或编译失败时抛出。</zh-CN></lang>
 * @lang zh-CN 构建 GoDoc helper，以便后续通过官方 Go AST/doc 工具链抽取注释。
 */
export function buildGoDocHelper(options = {}) {
  const outputDirectory = path.resolve(options.outputDirectory ?? path.join(PACKAGE_ROOT, ".cache", "godoc-helper-bin"));
  mkdirSync(outputDirectory, { recursive: true });

  const executablePath = path.join(outputDirectory, helperExecutableName());
  const result = runGo(["build", "-o", executablePath, "."], {
    cwd: HELPER_ROOT,
    goCommand: options.goCommand
  });

  if (result.status !== 0) {
    throw new Error(formatProcessFailure("go build", result));
  }

  return { executablePath };
}

/**
 * Extract Go doc comments and Go declaration metadata with the Go helper.
 *
 * @param {object} request <lang><en>Extraction request.</en><zh-CN>抽取请求。</zh-CN></lang>
 * @param {string} request.workspaceRoot <lang><en>Project root used for relative source paths.</en><zh-CN>用于生成相对源码路径的项目根目录。</zh-CN></lang>
 * @param {string} request.packageDirectory <lang><en>Directory used by `go/packages` as package loading root.</en><zh-CN>`go/packages` 的 package 加载目录。</zh-CN></lang>
 * @param {string[]} [request.patterns] <lang><en>Go package patterns.</en><zh-CN>Go package pattern 列表。</zh-CN></lang>
 * @param {string} request.outputPath <lang><en>JSON extraction artifact path.</en><zh-CN>JSON 抽取产物路径。</zh-CN></lang>
 * @param {boolean} [request.includeUnexported=false] <lang><en>Whether to include unexported declarations.</en><zh-CN>是否包含未导出声明。</zh-CN></lang>
 * @param {string[]} [request.buildTags] <lang><en>Build tags.</en><zh-CN>构建 tag。</zh-CN></lang>
 * @param {string} [request.goos] <lang><en>GOOS override.</en><zh-CN>GOOS 覆盖值。</zh-CN></lang>
 * @param {string} [request.goarch] <lang><en>GOARCH override.</en><zh-CN>GOARCH 覆盖值。</zh-CN></lang>
 * @returns {object} <lang><en>Parsed GoDoc extraction artifact.</en><zh-CN>解析后的 GoDoc 抽取产物。</zh-CN></lang>
 * @throws {Error} <lang><en>Thrown when helper execution fails.</en><zh-CN>helper 执行失败时抛出。</zh-CN></lang>
 * @lang zh-CN 执行 GoDoc 抽取，并明确禁止在产物中嵌入源码正文。
 */
export function extractGoDoc(request) {
  const normalized = normalizeExtractionRequest(request);
  const helper = buildGoDocHelper({
    outputDirectory: normalized.helperBuildDirectory,
    goCommand: normalized.goCommand
  });

  mkdirSync(path.dirname(normalized.outputPath), { recursive: true });

  const args = [
    "--workspace-root",
    normalized.workspaceRoot,
    "--dir",
    normalized.packageDirectory,
    "--output",
    normalized.outputPath
  ];

  for (const pattern of normalized.patterns) {
    args.push("--pattern", pattern);
  }
  for (const tag of normalized.buildTags) {
    args.push("--tag", tag);
  }
  if (normalized.includeUnexported) {
    args.push("--include-unexported");
  }
  if (normalized.goos) {
    args.push("--goos", normalized.goos);
  }
  if (normalized.goarch) {
    args.push("--goarch", normalized.goarch);
  }

  const result = runGoDocHelper(helper.executablePath, args, {
    cwd: normalized.packageDirectory
  });

  if (result.status !== 0) {
    throw new Error(formatProcessFailure("hia-godoc-extractor", result));
  }

  return JSON.parse(readFileSync(normalized.outputPath, "utf8"));
}

/**
 * Create a temporary helper build directory under the operating-system temp
 * directory.
 *
 * @returns {string} <lang><en>Absolute directory path.</en><zh-CN>绝对目录路径。</zh-CN></lang>
 * @lang zh-CN 为测试或一次性运行创建临时 Go helper 编译目录。
 */
export function createTemporaryHelperDirectory() {
  return mkdtempSync(path.join(os.tmpdir(), "hia-godoc-helper-"));
}

function normalizeExtractionRequest(request) {
  if (!request || typeof request !== "object") {
    throw new TypeError("extractGoDoc requires a request object.");
  }

  const workspaceRoot = path.resolve(requireString(request.workspaceRoot, "workspaceRoot"));
  const packageDirectory = path.resolve(workspaceRoot, requireString(request.packageDirectory, "packageDirectory"));
  const outputPath = path.resolve(requireString(request.outputPath, "outputPath"));

  return {
    workspaceRoot,
    packageDirectory,
    outputPath,
    helperBuildDirectory: request.helperBuildDirectory
      ? path.resolve(request.helperBuildDirectory)
      : undefined,
    goCommand: request.goCommand,
    patterns: normalizeStringList(request.patterns ?? ["."]),
    buildTags: normalizeStringList(request.buildTags ?? []),
    includeUnexported: request.includeUnexported === true,
    goos: request.goos ? String(request.goos) : "",
    goarch: request.goarch ? String(request.goarch) : ""
  };
}

function normalizeStringList(values) {
  if (!Array.isArray(values)) {
    throw new TypeError("String options must be arrays.");
  }

  return values.map((value) => requireString(value, "string option"));
}

function requireString(value, fieldName) {
  if (typeof value !== "string" || value.length === 0) {
    throw new TypeError(`${fieldName} must be a non-empty string.`);
  }

  return value;
}

function runGo(args, options = {}) {
  const goCommand = options.goCommand ?? process.env.HIA_GODOC_GO_COMMAND ?? "go";
  const direct = spawnCommand(goCommand, args, options);
  if (!isMissingCommand(direct) && direct.status === 0) {
    return direct;
  }

  if (isMissingCommand(direct) && goCommand === "go" && commandExists("mise")) {
    const miseResult = spawnCommand("mise", ["x", `go@${DEFAULT_GO_VERSION}`, "--", "go", ...args], options);
    if (miseResult.status === 0) {
      return miseResult;
    }

    if (shouldRetryWithFallbackProxy(miseResult)) {
      return spawnCommand("mise", ["x", `go@${DEFAULT_GO_VERSION}`, "--", "go", ...args], {
        ...options,
        env: {
          ...process.env,
          ...(options.env ?? {}),
          GOPROXY: FALLBACK_GOPROXY
        }
      });
    }

    return miseResult;
  }

  if (shouldRetryWithFallbackProxy(direct)) {
    return spawnCommand(goCommand, args, {
      ...options,
      env: {
        ...process.env,
        ...(options.env ?? {}),
        GOPROXY: FALLBACK_GOPROXY
      }
    });
  }

  return direct;
}

function runGoDocHelper(executablePath, args, options = {}) {
  const direct = spawnCommand(executablePath, args, options);
  if (direct.status === 0) {
    return direct;
  }

  if (needsGoToolchain(direct) && commandExists("mise")) {
    const miseArgs = ["x", `go@${DEFAULT_GO_VERSION}`, "--", executablePath, ...args];
    const miseResult = spawnCommand("mise", miseArgs, options);
    if (miseResult.status === 0) {
      return miseResult;
    }

    if (shouldRetryWithFallbackProxy(miseResult)) {
      return spawnCommand("mise", miseArgs, {
        ...options,
        env: {
          ...process.env,
          ...(options.env ?? {}),
          GOPROXY: FALLBACK_GOPROXY
        }
      });
    }

    return miseResult;
  }

  if (shouldRetryWithFallbackProxy(direct)) {
    return spawnCommand(executablePath, args, {
      ...options,
      env: {
        ...process.env,
        ...(options.env ?? {}),
        GOPROXY: FALLBACK_GOPROXY
      }
    });
  }

  return direct;
}

function spawnCommand(command, args, options = {}) {
  return spawnSync(command, args, {
    cwd: options.cwd,
    env: {
      ...process.env,
      ...(options.env ?? {})
    },
    encoding: "utf8",
    windowsHide: true
  });
}

function commandExists(command) {
  const probe = spawnSync(process.platform === "win32" ? "where.exe" : "command", [command], {
    encoding: "utf8",
    windowsHide: true
  });
  return probe.status === 0;
}

function isMissingCommand(result) {
  return result.error?.code === "ENOENT";
}

function shouldRetryWithFallbackProxy(result) {
  const output = `${result.stderr ?? ""}\n${result.stdout ?? ""}`;
  return output.includes("proxy.golang.org") || output.includes("golang.org/x/tools") || output.includes("golang.org/x/");
}

function needsGoToolchain(result) {
  const output = `${result.error?.message ?? ""}\n${result.stderr ?? ""}\n${result.stdout ?? ""}`;
  return output.includes("go command required")
    || output.includes("executable file not found")
    || output.includes("go: not found");
}

function helperExecutableName() {
  return process.platform === "win32" ? "hia-godoc-extractor.exe" : "hia-godoc-extractor";
}

function formatProcessFailure(command, result) {
  const error = result.error ? `\n${result.error.message}` : "";
  const stderr = result.stderr ? `\n${result.stderr.trim()}` : "";
  const stdout = result.stdout ? `\n${result.stdout.trim()}` : "";
  return `${command} failed with exit code ${result.status ?? "unknown"}.${error}${stderr}${stdout}`;
}
