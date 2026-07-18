package main

import (
	"bytes"
	"encoding/json"
	"flag"
	"fmt"
	"go/ast"
	"go/doc"
	doccomment "go/doc/comment"
	"go/format"
	"go/token"
	"os"
	"path/filepath"
	"strings"
	"time"

	"golang.org/x/tools/go/packages"
)

type stringList []string

func (values *stringList) String() string {
	return strings.Join(*values, ",")
}

func (values *stringList) Set(value string) error {
	*values = append(*values, value)
	return nil
}

type artifact struct {
	Contract             string       `json:"contract"`
	Version              string       `json:"version"`
	Generator            generator    `json:"generator"`
	SourceTool           sourceTool   `json:"sourceTool"`
	GeneratedAt          string       `json:"generatedAt"`
	SourcesContentPolicy string       `json:"sourcesContentPolicy"`
	Inputs               inputSummary `json:"inputs"`
	Symbols              []symbol     `json:"symbols"`
	Diagnostics          []diagnostic `json:"diagnostics"`
}

type generator struct {
	Name    string `json:"name"`
	Version string `json:"version"`
}

type sourceTool struct {
	Name string   `json:"name"`
	APIs []string `json:"apis"`
}

type inputSummary struct {
	WorkspaceRoot     string   `json:"workspaceRoot"`
	PackageDirectory  string   `json:"packageDirectory"`
	Patterns          []string `json:"patterns"`
	BuildTags         []string `json:"buildTags,omitempty"`
	Goos              string   `json:"goos,omitempty"`
	Goarch            string   `json:"goarch,omitempty"`
	IncludeUnexported bool     `json:"includeUnexported"`
}

type symbol struct {
	ID            string            `json:"id"`
	Kind          string            `json:"kind"`
	Name          string            `json:"name"`
	QualifiedName string            `json:"qualifiedName"`
	Signature     string            `json:"signature,omitempty"`
	Visibility    string            `json:"visibility"`
	PackagePath   string            `json:"packagePath"`
	Receiver      string            `json:"receiver,omitempty"`
	Comment       *commentModel     `json:"comment,omitempty"`
	Source        *sourceModel      `json:"source,omitempty"`
	Metadata      map[string]string `json:"metadata,omitempty"`
}

type commentModel struct {
	Kind    string         `json:"kind"`
	Summary string         `json:"summary"`
	Text    string         `json:"text"`
	Blocks  []commentBlock `json:"blocks"`
}

type commentBlock struct {
	Kind string `json:"kind"`
	Text string `json:"text"`
}

type sourceModel struct {
	Path        string      `json:"path"`
	Range       sourceRange `json:"range"`
	RangeSource string      `json:"rangeSource"`
}

type sourceRange struct {
	Start sourcePosition `json:"start"`
	End   sourcePosition `json:"end"`
}

type sourcePosition struct {
	Line   int `json:"line"`
	Column int `json:"column"`
}

type diagnostic struct {
	Level   string `json:"level"`
	Message string `json:"message"`
	Package string `json:"package,omitempty"`
}

type extractor struct {
	fset          *token.FileSet
	workspaceRoot string
	packageDir    string
	includeAll     bool
	seen          map[string]bool
	symbols       []symbol
	diagnostics   []diagnostic
	parser        doccomment.Parser
	printer       doccomment.Printer
}

func main() {
	var patterns stringList
	var buildTags stringList
	workspaceRoot := flag.String("workspace-root", "", "workspace root used for relative source paths")
	packageDir := flag.String("dir", "", "package loading directory")
	outputPath := flag.String("output", "", "JSON output path")
	includeUnexported := flag.Bool("include-unexported", false, "include unexported declarations")
	goos := flag.String("goos", "", "GOOS override")
	goarch := flag.String("goarch", "", "GOARCH override")
	flag.Var(&patterns, "pattern", "package pattern to load")
	flag.Var(&buildTags, "tag", "build tag")
	flag.Parse()

	if *workspaceRoot == "" || *packageDir == "" || *outputPath == "" {
		exitWithError("missing required --workspace-root, --dir, or --output")
	}

	if len(patterns) == 0 {
		patterns = append(patterns, ".")
	}

	absoluteWorkspaceRoot := mustAbs(*workspaceRoot)
	absolutePackageDir := mustAbs(*packageDir)
	fset := token.NewFileSet()
	buildFlags := []string{}
	if len(buildTags) > 0 {
		buildFlags = append(buildFlags, "-tags="+strings.Join(buildTags, ","))
	}

	env := os.Environ()
	if *goos != "" {
		env = append(env, "GOOS="+*goos)
	}
	if *goarch != "" {
		env = append(env, "GOARCH="+*goarch)
	}

	packagesConfig := &packages.Config{
		Mode:       packages.NeedName | packages.NeedFiles | packages.NeedSyntax | packages.NeedTypes | packages.NeedTypesInfo | packages.NeedModule,
		Dir:        absolutePackageDir,
		Fset:       fset,
		BuildFlags: buildFlags,
		Env:        env,
		Tests:      true,
	}

	loadedPackages, err := packages.Load(packagesConfig, patterns...)
	if err != nil {
		exitWithError(err.Error())
	}

	current := &extractor{
		fset:          fset,
		workspaceRoot: absoluteWorkspaceRoot,
		packageDir:    absolutePackageDir,
		includeAll:     *includeUnexported,
		seen:          map[string]bool{},
	}

	for _, loadedPackage := range loadedPackages {
		if strings.HasSuffix(loadedPackage.ID, ".test") {
			continue
		}
		current.collectPackage(loadedPackage)
	}

	result := artifact{
		Contract:             "godoc-extraction",
		Version:              "0.1.0-draft",
		Generator:            generator{Name: "@hia-doc/go-doc-extractor", Version: "0.1.0"},
		SourceTool:           sourceTool{Name: "go", APIs: []string{"golang.org/x/tools/go/packages", "go/doc", "go/doc/comment", "go/ast"}},
		GeneratedAt:          time.Now().UTC().Format(time.RFC3339Nano),
		SourcesContentPolicy: "none",
		Inputs: inputSummary{
			WorkspaceRoot:     slashRel(absoluteWorkspaceRoot, absoluteWorkspaceRoot),
			PackageDirectory:  slashRel(absoluteWorkspaceRoot, absolutePackageDir),
			Patterns:          patterns,
			BuildTags:         buildTags,
			Goos:              *goos,
			Goarch:            *goarch,
			IncludeUnexported: *includeUnexported,
		},
		Symbols:     current.symbols,
		Diagnostics: current.diagnostics,
	}

	if err := writeJSON(*outputPath, result); err != nil {
		exitWithError(err.Error())
	}
}

func (current *extractor) collectPackage(loadedPackage *packages.Package) {
	for _, packageError := range loadedPackage.Errors {
		current.diagnostics = append(current.diagnostics, diagnostic{
			Level:   "warning",
			Message: packageError.Msg,
			Package: loadedPackage.PkgPath,
		})
	}

	mode := doc.PreserveAST
	if current.includeAll {
		mode |= doc.AllDecls
	}

	documentation, err := doc.NewFromFiles(current.fset, loadedPackage.Syntax, loadedPackage.PkgPath, mode)
	if err != nil {
		current.diagnostics = append(current.diagnostics, diagnostic{
			Level:   "error",
			Message: err.Error(),
			Package: loadedPackage.PkgPath,
		})
		return
	}

	current.add(symbol{
		ID:            "go:" + loadedPackage.PkgPath + ":package",
		Kind:          "go-package",
		Name:          documentation.Name,
		QualifiedName: loadedPackage.PkgPath,
		Visibility:    "exported",
		PackagePath:   loadedPackage.PkgPath,
		Comment:       current.parseComment(documentation.Doc),
		Source:        current.packageSource(loadedPackage.Syntax),
		Metadata: map[string]string{
			"module": modulePath(loadedPackage),
		},
	})

	for _, value := range documentation.Consts {
		current.collectValue(loadedPackage.PkgPath, "go-const", "const", value)
	}
	for _, value := range documentation.Vars {
		current.collectValue(loadedPackage.PkgPath, "go-var", "var", value)
	}
	for _, function := range documentation.Funcs {
		current.collectFunc(loadedPackage.PkgPath, "go-function", function)
	}
	for _, typeDoc := range documentation.Types {
		current.collectType(loadedPackage.PkgPath, typeDoc)
	}
	for _, example := range documentation.Examples {
		current.collectExample(loadedPackage.PkgPath, example)
	}
}

func (current *extractor) collectValue(packagePath string, kind string, declarationKind string, value *doc.Value) {
	for _, name := range value.Names {
		if !current.includeAll && !ast.IsExported(name) {
			continue
		}
		current.add(symbol{
			ID:            "go:" + packagePath + ":" + declarationKind + ":" + name,
			Kind:          kind,
			Name:          name,
			QualifiedName: packagePath + "." + name,
			Signature:     declarationKind + " " + name,
			Visibility:    visibility(name),
			PackagePath:   packagePath,
			Comment:       current.parseComment(value.Doc),
			Source:        current.sourceFromNode(value.Decl),
		})
	}
}

func (current *extractor) collectType(packagePath string, typeDoc *doc.Type) {
	if !current.includeAll && !ast.IsExported(typeDoc.Name) {
		return
	}

	current.add(symbol{
		ID:            "go:" + packagePath + ":type:" + typeDoc.Name,
		Kind:          "go-type",
		Name:          typeDoc.Name,
		QualifiedName: packagePath + "." + typeDoc.Name,
		Signature:     "type " + typeDoc.Name,
		Visibility:    visibility(typeDoc.Name),
		PackagePath:   packagePath,
		Comment:       current.parseComment(typeDoc.Doc),
		Source:        current.sourceFromNode(typeDoc.Decl),
	})

	current.collectTypeMembers(packagePath, typeDoc)
	for _, method := range typeDoc.Methods {
		current.collectFunc(packagePath, "go-method", method)
	}
	for _, example := range typeDoc.Examples {
		current.collectExample(packagePath, example)
	}
}

func (current *extractor) collectTypeMembers(packagePath string, typeDoc *doc.Type) {
	for _, spec := range typeDoc.Decl.Specs {
		typeSpec, ok := spec.(*ast.TypeSpec)
		if !ok || typeSpec.Name.Name != typeDoc.Name {
			continue
		}
		switch value := typeSpec.Type.(type) {
		case *ast.StructType:
			for _, field := range value.Fields.List {
				current.collectField(packagePath, typeDoc.Name, field)
			}
		case *ast.InterfaceType:
			for _, field := range value.Methods.List {
				current.collectInterfaceMethod(packagePath, typeDoc.Name, field)
			}
		}
	}
}

func (current *extractor) collectField(packagePath string, typeName string, field *ast.Field) {
	names := field.Names
	if len(names) == 0 {
		name := exprText(current.fset, field.Type)
		current.addField(packagePath, typeName, name, field, "embedded")
		return
	}

	for _, name := range names {
		current.addField(packagePath, typeName, name.Name, field, "named")
	}
}

func (current *extractor) addField(packagePath string, typeName string, name string, field *ast.Field, fieldKind string) {
	if !current.includeAll && !ast.IsExported(name) {
		return
	}

	current.add(symbol{
		ID:            "go:" + packagePath + ":type:" + typeName + ":field:" + name,
		Kind:          "go-field",
		Name:          name,
		QualifiedName: packagePath + "." + typeName + "." + name,
		Signature:     name + " " + exprText(current.fset, field.Type),
		Visibility:    visibility(name),
		PackagePath:   packagePath,
		Comment:       current.parseComment(commentText(field.Doc, field.Comment)),
		Source:        current.sourceFromNode(field),
		Metadata: map[string]string{
			"type":      typeName,
			"fieldKind": fieldKind,
		},
	})
}

func (current *extractor) collectInterfaceMethod(packagePath string, typeName string, field *ast.Field) {
	for _, name := range field.Names {
		if !current.includeAll && !ast.IsExported(name.Name) {
			continue
		}
		current.add(symbol{
			ID:            "go:" + packagePath + ":type:" + typeName + ":interface-method:" + name.Name,
			Kind:          "go-interface-method",
			Name:          name.Name,
			QualifiedName: packagePath + "." + typeName + "." + name.Name,
			Signature:     name.Name + exprText(current.fset, field.Type),
			Visibility:    visibility(name.Name),
			PackagePath:   packagePath,
			Comment:       current.parseComment(commentText(field.Doc, field.Comment)),
			Source:        current.sourceFromNode(field),
			Metadata: map[string]string{
				"type": typeName,
			},
		})
	}
}

func (current *extractor) collectFunc(packagePath string, kind string, function *doc.Func) {
	if !current.includeAll && !ast.IsExported(function.Name) {
		return
	}

	receiver := function.Recv
	idKind := "func"
	if kind == "go-method" {
		idKind = "method"
	}

	current.add(symbol{
		ID:            "go:" + packagePath + ":" + idKind + ":" + receiver + "." + function.Name,
		Kind:          kind,
		Name:          function.Name,
		QualifiedName: functionQualifiedName(packagePath, receiver, function.Name),
		Signature:     exprText(current.fset, function.Decl.Type),
		Visibility:    visibility(function.Name),
		PackagePath:   packagePath,
		Receiver:      receiver,
		Comment:       current.parseComment(function.Doc),
		Source:        current.sourceFromNode(function.Decl),
	})

	for _, example := range function.Examples {
		current.collectExample(packagePath, example)
	}
}

func (current *extractor) collectExample(packagePath string, example *doc.Example) {
	name := example.Name
	if name == "" {
		name = "Example"
	}
	current.add(symbol{
		ID:            "go:" + packagePath + ":example:" + name,
		Kind:          "go-example",
		Name:          name,
		QualifiedName: packagePath + "." + name,
		Visibility:    "exported",
		PackagePath:   packagePath,
		Comment:       current.parseComment(example.Doc),
		Source:        current.sourceFromNode(example.Code),
		Metadata: map[string]string{
			"output": example.Output,
			"suffix": example.Suffix,
		},
	})
}

func (current *extractor) add(next symbol) {
	if current.seen[next.ID] {
		return
	}
	current.seen[next.ID] = true
	current.symbols = append(current.symbols, next)
}

func (current *extractor) parseComment(text string) *commentModel {
	text = strings.TrimSpace(text)
	if text == "" {
		return nil
	}
	parsed := current.parser.Parse(text)
	plain := strings.TrimSpace(string(current.printer.Text(parsed)))
	blocks := make([]commentBlock, 0, len(parsed.Content))
	for _, block := range parsed.Content {
		blocks = append(blocks, commentBlock{
			Kind: blockKind(block),
			Text: strings.TrimSpace(string(current.printer.Text(&doccomment.Doc{Content: []doccomment.Block{block}}))),
		})
	}
	return &commentModel{
		Kind:    "go-doc-comment",
		Summary: firstSentence(plain),
		Text:    plain,
		Blocks:  blocks,
	}
}

func (current *extractor) packageSource(files []*ast.File) *sourceModel {
	for _, file := range files {
		if file.Doc != nil {
			return current.sourceFromNode(file.Doc)
		}
	}
	if len(files) > 0 {
		return current.sourceFromNode(files[0])
	}
	return nil
}

func (current *extractor) sourceFromNode(node ast.Node) *sourceModel {
	if node == nil || node.Pos() == token.NoPos {
		return nil
	}
	start := current.fset.Position(node.Pos())
	end := current.fset.Position(node.End())
	return &sourceModel{
		Path: slashRel(current.workspaceRoot, start.Filename),
		Range: sourceRange{
			Start: sourcePosition{Line: start.Line, Column: start.Column},
			End:   sourcePosition{Line: end.Line, Column: end.Column},
		},
		RangeSource: "go-token-file-set",
	}
}

func blockKind(block doccomment.Block) string {
	switch block.(type) {
	case *doccomment.Paragraph:
		return "paragraph"
	case *doccomment.Heading:
		return "heading"
	case *doccomment.Code:
		return "code"
	case *doccomment.List:
		return "list"
	default:
		return fmt.Sprintf("%T", block)
	}
}

func firstSentence(text string) string {
	text = strings.TrimSpace(text)
	if text == "" {
		return ""
	}
	for index, character := range text {
		if character == '.' || character == '。' || character == '!' || character == '?' {
			return strings.TrimSpace(text[:index+len(string(character))])
		}
	}
	lines := strings.Split(text, "\n")
	return strings.TrimSpace(lines[0])
}

func visibility(name string) string {
	if ast.IsExported(name) {
		return "exported"
	}
	return "unexported"
}

func commentText(groups ...*ast.CommentGroup) string {
	for _, group := range groups {
		if group != nil {
			return group.Text()
		}
	}
	return ""
}

func functionQualifiedName(packagePath string, receiver string, name string) string {
	if receiver == "" {
		return packagePath + "." + name
	}
	return packagePath + "." + receiver + "." + name
}

func modulePath(loadedPackage *packages.Package) string {
	if loadedPackage.Module == nil {
		return ""
	}
	return loadedPackage.Module.Path
}

func exprText(fset *token.FileSet, node ast.Node) string {
	if node == nil {
		return ""
	}
	var buffer bytes.Buffer
	if err := format.Node(&buffer, fset, node); err != nil {
		return ""
	}
	return buffer.String()
}

func slashRel(root string, value string) string {
	if value == "" {
		return ""
	}
	absoluteValue := mustAbs(value)
	relative, err := filepath.Rel(root, absoluteValue)
	if err != nil {
		return filepath.ToSlash(absoluteValue)
	}
	return filepath.ToSlash(relative)
}

func mustAbs(value string) string {
	absolute, err := filepath.Abs(value)
	if err != nil {
		exitWithError(err.Error())
	}
	return filepath.Clean(absolute)
}

func writeJSON(outputPath string, value artifact) error {
	if err := os.MkdirAll(filepath.Dir(outputPath), 0o755); err != nil {
		return err
	}
	content, err := json.MarshalIndent(value, "", "  ")
	if err != nil {
		return err
	}
	content = append(content, '\n')
	return os.WriteFile(outputPath, content, 0o644)
}

func exitWithError(message string) {
	fmt.Fprintln(os.Stderr, message)
	os.Exit(1)
}
