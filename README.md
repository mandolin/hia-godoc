# hia-godoc

GoDoc documentation packages for HIA. This repository provides a Go helper,
Node runner, HIA adapter, and producer descriptor for extracting Go doc comments
from source code.

中文：`hia-godoc` 是 HIA 的 Go 文档注释专项卫星项目，目标是同时支持独立
运行和接入 HIA-Documentation-Sys 主体系。

## Packages

- `@hia-doc/godoc-spec`
- `@hia-doc/go-doc-extractor`
- `@hia-doc/godoc-adapter`
- `@hia-doc/godoc-runner`
- `@hia-doc/godoc-producer`

## Quick Start

```powershell
npm install
npm run release:gate
```

The first baseline requires a local Go toolchain. This repository pins
`go@1.26.5` through mise for local repeatability.

## License

MIT.
