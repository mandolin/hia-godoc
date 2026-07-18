/**
 * Contract name for GoDoc extraction artifacts.
 *
 * @lang zh-CN GoDoc 抽取产物的合同名称。
 */
export const GODOC_EXTRACTION_CONTRACT = "godoc-extraction";

/**
 * Draft contract version for GoDoc extraction artifacts.
 *
 * @lang zh-CN GoDoc 抽取产物的草案合同版本。
 */
export const GODOC_EXTRACTION_CONTRACT_VERSION = "0.1.0-draft";

/**
 * GoDoc symbol kinds accepted by the first HIA GoDoc intake layer.
 *
 * @lang zh-CN 第一层 HIA GoDoc intake 接受的 GoDoc 符号类型。
 */
export const GODOC_SYMBOL_KINDS = Object.freeze([
  "go-module",
  "go-package",
  "go-const",
  "go-var",
  "go-type",
  "go-field",
  "go-function",
  "go-method",
  "go-interface-method",
  "go-example"
]);

/**
 * GoDoc helper contract defaults.
 *
 * @lang zh-CN GoDoc helper 的默认合同设置。
 */
export const GODOC_DEFAULTS = Object.freeze({
  commentKind: "go-doc-comment",
  sourcesContentPolicy: "none"
});
