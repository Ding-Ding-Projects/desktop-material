import ts from 'studio:typescript'
import standardLibraries from 'studio:typescript-libs'

// The compiler sees only named documents and bundled declaration text. No user code executes.
function sourcePath(value) {
  return value.replaceAll('\\', '/').replace(/^\/?(?:\.\/)?/, '')
}

function schemaFor(sources, topLevelName) {
  if (
    !Array.isArray(sources) ||
    sources.length > 32 ||
    sources.reduce((n, s) => n + s.text.length, 0) > 512000
  ) {
    throw new Error(
      'TypeScript input exceeds 32 sources or 512,000 characters.'
    )
  }
  const files = new Map(Object.entries(standardLibraries))
  const names = []
  for (const [i, source] of sources.entries()) {
    const file = sourcePath(source.name || 'input' + i + '.ts')
    if (
      !/^(?:[\w.-]+\/)*[\w.-]+\.tsx?$/.test(file) ||
      file.split('/').includes('..') ||
      files.has(file)
    ) {
      throw new Error('Each input needs a distinct local .ts or .tsx filename.')
    }
    files.set(file, source.text)
    names.push(file)
  }
  const options = {
    target: ts.ScriptTarget.ES2015,
    module: ts.ModuleKind.CommonJS,
    strictNullChecks: true,
    types: [],
    noEmit: true,
    skipLibCheck: true,
  }
  const host = {
    getSourceFile(file, languageVersion) {
      const text = files.get(sourcePath(file))
      return text === undefined
        ? undefined
        : ts.createSourceFile(sourcePath(file), text, languageVersion, true)
    },
    getDefaultLibFileName: () => 'lib.es2015.d.ts',
    getCurrentDirectory: () => '/',
    getDirectories: () => [],
    directoryExists: file =>
      file === '/' ||
      [...files.keys()].some(name => name.startsWith(sourcePath(file) + '/')),
    getCanonicalFileName: sourcePath,
    useCaseSensitiveFileNames: () => true,
    getNewLine: () => '\n',
    fileExists: file => files.has(sourcePath(file)),
    readFile: file => files.get(sourcePath(file)),
    writeFile() {
      throw new Error('Emitting JavaScript is disabled.')
    },
  }
  const program = ts.createProgram(names, options, host)
  const diagnostic = [
    ...program.getSyntacticDiagnostics(),
    ...program.getSemanticDiagnostics(),
  ].find(d => d.category === ts.DiagnosticCategory.Error)
  if (diagnostic)
    throw new Error(
      ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n')
    )
  const checker = program.getTypeChecker()
  const definitions = Object.create(null)
  const refs = new Map()

  let visited = 0
  function convert(type, depth = 0) {
    if (++visited > 10000 || depth > 80)
      throw new Error('Type graph exceeds the processing limit.')
    if (type.flags & ts.TypeFlags.StringLiteral)
      return { const: type.value, type: 'string' }
    if (type.flags & ts.TypeFlags.NumberLiteral)
      return { const: type.value, type: 'number' }
    if (type.flags & ts.TypeFlags.BooleanLiteral)
      return { const: type.intrinsicName === 'true', type: 'boolean' }
    if (type.flags & ts.TypeFlags.String) return { type: 'string' }
    if (type.flags & ts.TypeFlags.Number) return { type: 'number' }
    if (type.flags & ts.TypeFlags.Boolean) return { type: 'boolean' }
    if (type.flags & ts.TypeFlags.Null) return { type: 'null' }
    if (type.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) return {}
    if (type.isUnion()) {
      const members = type.types.filter(
        t => !(t.flags & ts.TypeFlags.Undefined)
      )
      if (!members.length)
        throw new Error('Undefined has no JSON representation.')
      return members.length === 1
        ? convert(members[0], depth + 1)
        : { anyOf: members.map(t => convert(t, depth + 1)) }
    }
    if (!(type.flags & (ts.TypeFlags.Object | ts.TypeFlags.Intersection)))
      throw new Error(
        'Cannot represent ' + checker.typeToString(type) + ' in JSON.'
      )
    const name = type.symbol?.name
    const builtIn = type.symbol?.declarations?.some(d =>
      program.isSourceFileDefaultLibrary(d.getSourceFile())
    )
    if (builtIn && name === 'Date')
      return { type: 'string', format: 'date-time' }
    if (checker.isArrayType(type))
      return {
        type: 'array',
        items: convert(checker.getTypeArguments(type)[0], depth + 1),
      }
    if (checker.isTupleType(type)) {
      const args = checker.getTypeArguments(type)
      const target = type.target
      if (target.hasRestElement)
        throw new Error('Variadic tuples need a JSON Schema input.')
      return {
        type: 'array',
        items: args.map(t => convert(t, depth + 1)),
        minItems: target.minLength,
        maxItems: args.length,
      }
    }
    if (builtIn && name === 'Map') {
      const [key, value] = checker.getTypeArguments(type)
      if (!(key.flags & ts.TypeFlags.String))
        throw new Error('JSON map keys must be strings.')
      return { type: 'object', additionalProperties: convert(value, depth + 1) }
    }
    if (
      builtIn ||
      type.getCallSignatures().length ||
      type.getConstructSignatures().length
    )
      throw new Error(
        'Cannot represent ' + checker.typeToString(type) + ' as a JSON object.'
      )
    if (refs.has(type)) return { $ref: '#/definitions/' + refs.get(type) }
    const base = (type.aliasSymbol?.name || name || 'Object')
      .replace(/[^a-zA-Z0-9_]/g, '_')
      .replace(/^__type$/, 'Object')
    let key = base
    for (let i = 2; Object.hasOwn(definitions, key); i++) key = base + i
    refs.set(type, key)
    const result = {
      type: 'object',
      properties: Object.create(null),
      required: [],
      additionalProperties: false,
    }
    definitions[key] = result
    for (const p of checker.getPropertiesOfType(type)) {
      const location =
        p.valueDeclaration ||
        p.declarations?.[0] ||
        program.getSourceFile(names[0])
      result.properties[p.name] = convert(
        checker.getTypeOfSymbolAtLocation(p, location),
        depth + 1
      )
      if (!(p.flags & ts.SymbolFlags.Optional)) result.required.push(p.name)
    }
    const indexType = checker.getIndexTypeOfType(type, ts.IndexKind.String)
    if (indexType) result.additionalProperties = convert(indexType, depth + 1)
    if (!result.required.length) delete result.required
    return { $ref: '#/definitions/' + key }
  }
  const declarations = names.flatMap(file =>
    program
      .getSourceFile(file)
      .statements.filter(
        s =>
          s.name &&
          (ts.isTypeAliasDeclaration(s) ||
            ts.isInterfaceDeclaration(s) ||
            ts.isEnumDeclaration(s) ||
            ts.isClassDeclaration(s))
      )
  )
  const selection =
    declarations.find(s => s.name.text === topLevelName) ||
    declarations.find(s =>
      s.modifiers?.some(m => m.kind === ts.SyntaxKind.DefaultKeyword)
    ) ||
    declarations[0]
  if (!selection)
    throw new Error(
      'Declare an interface, type, enum or class to generate a model.'
    )
  return { ...convert(checker.getTypeAtLocation(selection.name)), definitions }
}

self.onmessage = ({ data }) => {
  try {
    self.postMessage({ schema: schemaFor(data.sources, data.topLevelName) })
  } catch (error) {
    self.postMessage({ error: String(error.message || error) })
  }
}
