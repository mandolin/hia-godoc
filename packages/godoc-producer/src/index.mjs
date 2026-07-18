import { GODOC_INPUT_KINDS, GODOC_OUTPUT_KINDS, runGoDoc } from "@hia-doc/godoc-runner";

/**
 * Producer descriptor consumed by HIA-Documentation-Sys.
 *
 * @lang zh-CN 供 HIA-Documentation-Sys 使用的 GoDoc producer 描述对象。
 */
export const godocProducer = Object.freeze({
  id: "godoc",
  packageName: "@hia-doc/godoc-producer",
  version: "0.1.0",
  inputKinds: GODOC_INPUT_KINDS,
  outputKinds: GODOC_OUTPUT_KINDS,
  produce: runGoDoc
});

/**
 * Run GoDoc documentation production through the shared runner.
 *
 * @param {object} config <lang><en>GoDoc runner configuration.</en><zh-CN>GoDoc runner 配置。</zh-CN></lang>
 * @returns {Promise<object>} <lang><en>Producer-result manifest.</en><zh-CN>producer-result 清单。</zh-CN></lang>
 * @lang zh-CN 为主体系或外部集成提供函数式 producer 入口。
 */
export function produceGoDoc(config) {
  return runGoDoc(config);
}
