# Third-Party Notices

## Go standard library

The Go helper uses the Go standard library packages `go/ast`, `go/doc`,
`go/doc/comment`, `go/parser`, and `go/token`.

## golang.org/x/tools

- Package: `golang.org/x/tools/go/packages`
- License: BSD-3-Clause
- Purpose: load Go packages with module/build context for structured GoDoc
  extraction.

## golang.org/x/mod

- Package: `golang.org/x/mod`
- License: BSD-3-Clause
- Purpose: indirect module dependency required by `golang.org/x/tools`.

## golang.org/x/sync

- Package: `golang.org/x/sync`
- License: BSD-3-Clause
- Purpose: indirect module dependency required by `golang.org/x/tools`.

No generated documentation artifact embeds source file contents by default.
