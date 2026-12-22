import { readdirSync, readFileSync } from 'node:fs'
import { isBuiltin } from 'node:module'
import { join, posix } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const codeExtensions = ['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs']
const aliases = new Map([['@core/', 'src/core/'], ['@renderer/', 'src/renderer/src/']])

function sourceFiles(dir) {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const path = posix.join(dir, entry.name)
    if (entry.isDirectory()) return sourceFiles(path)
    return entry.isFile() && codeExtensions.includes(posix.extname(path)) ? [path] : []
  })
}

// Keep comments and quoted text separate from code. Inside a template
// literal, only interpolations contain code.
function scan(source) {
  const tokens = []
  const comments = []
  const lexeme = /\s+|\/\/[^\r\n]*|\/\*[\s\S]*?\*\/|'(?:\\[\s\S]|[^'\\\r\n])*'|"(?:\\[\s\S]|[^"\\\r\n])*"|[\w$]+|\?\.|=>|&&|\|\||\?\?|[^\s]/gy
  const regexLiteral = /\/(?:\\.|\[(?:\\.|[^\]\\\r\n])*\]|[^/\\[\r\n])+\/[a-z]*/iy
  const regexPrefix = new Set(['=', '(', '[', '{', 'return', ',', '=>', '!', '?', ':', '&&', '||', '??'])
  const templatePart = /(?:\\[\s\S]|(?!\$\{)[^\x60\\])*(\$\{|\x60)/gy
  const frames = []
  let index = 0
  let template = false

  while (index < source.length) {
    if (template) {
      templatePart.lastIndex = index
      const match = templatePart.exec(source)
      if (!match) break
      const frame = frames.at(-1)
      if (match[1].length === 2) {
        frame.braces = 1
        tokens.push({ value: '{', index: templatePart.lastIndex - 1 })
      } else {
        frames.pop()
        const quoted = frame.braces === null
        tokens.push({
          value: quoted ? source.slice(frame.start, templatePart.lastIndex) : '\x60',
          index: quoted ? frame.start : templatePart.lastIndex - 1,
          quoted
        })
      }
      index = templatePart.lastIndex
      template = false
      continue
    }

    lexeme.lastIndex = index
    const [value] = lexeme.exec(source)
    const token = { value, index }
    index = lexeme.lastIndex
    if (!value.trim()) continue
    if (value.startsWith('//') || value.startsWith('/*')) {
      comments.push(token)
      continue
    }
    if (value === '/' && (!tokens.length || regexPrefix.has(tokens.at(-1).value))) {
      regexLiteral.lastIndex = token.index
      const match = regexLiteral.exec(source)
      if (match) {
        tokens.push({ value: match[0], index: token.index })
        index = regexLiteral.lastIndex
        continue
      }
    }
    if (value === '\x60') {
      frames.push({ start: token.index, braces: null })
      template = true
      continue
    }
    const frame = frames.at(-1)
    if (frame && value === '{') frame.braces++
    if (frame && value === '}' && --frame.braces === 0) template = true
    if (value.length > 1 && (value.startsWith("'") || value.startsWith('"'))) token.quoted = true
    tokens.push(token)
  }

  return { tokens, comments }
}

function moduleSpecifier(tokens, i) {
  const token = tokens[i].value
  if (token === 'new' && tokens[i + 1]?.value === 'URL' && tokens[i + 2]?.value === '(' && tokens[i + 3]?.quoted &&
      tokens.slice(i + 4, i + 10).map((t) => t.value).join('') === ',import.meta.url') return tokens[i + 3]
  if (!['import', 'export', 'require'].includes(token)) return
  if (['.', '?.'].includes(tokens[i - 1]?.value)) return
  const arg = tokens[i + 1]
  if (token !== 'export' && arg?.value === '(' && tokens[i + 2]?.quoted) return tokens[i + 2]
  if (token === 'import' && arg?.quoted) return arg
  if (token === 'require') return

  let j = i + 1
  if (tokens[j]?.value === 'type') j++
  if (token === 'import' && /^[\w$]+$/.test(tokens[j]?.value ?? '')) {
    j++
    if (tokens[j]?.value === ',') j++
  }
  if (tokens[j]?.value === '{') {
    while (tokens[j] && tokens[j].value !== '}') j++
    j++
  } else if (tokens[j]?.value === '*') {
    j++
    if (tokens[j]?.value === 'as') j += 2
  } else if (token === 'export') return
  if (tokens[j]?.value === 'from' && tokens[j + 1]?.quoted) return tokens[j + 1]
}

function decodeSpecifier(value) {
  return value.slice(1, -1).replace(/\\(?:u\{([\da-f]+)\}|u([\da-f]{4})|x([\da-f]{2})|(\r?\n)|(.))/gi,
    (_, codePoint, unicode, hex, newline, simple) =>
      newline ? '' : simple ?? String.fromCodePoint(parseInt(codePoint ?? unicode ?? hex, 16)))
}

function localPath(file, specifier) {
  if (specifier.startsWith('.')) return posix.join(posix.dirname(file), specifier)
  if (specifier.startsWith('/src/')) return posix.normalize(specifier.slice(1))
  for (const [alias, target] of aliases) {
    if (specifier.startsWith(alias)) return posix.join(target, specifier.slice(alias.length))
  }
}

function resolveLocal(base, files) {
  if (!base) return
  const stem = base.replace(/\.[cm]?jsx?$/, '')
  return [base, ...codeExtensions.map((ext) => stem + ext),
    ...codeExtensions.map((ext) => posix.join(base, 'index' + ext))].find((path) => files.has(path))
}

function checkSource(file, source, { tokens, comments }, files, report) {
  const dependencies = new Set()
  const at = (index, message) => report(file, source.slice(0, index).split('\n').length, message)

  for (const { value, index } of comments) {
    if (/@ts-(?:ignore|nocheck)\b/.test(value)) at(index, 'TypeScript suppression directive')
  }

  for (const [i, { value, index, quoted }] of tokens.entries()) {
    if (quoted) continue
    const imported = moduleSpecifier(tokens, i)
    if (imported) {
      const specifier = decodeSpecifier(imported.value).split('?')[0]
      const base = localPath(file, specifier)
      const local = resolveLocal(base, files)
      if (local) dependencies.add(local)

      const desktop = specifier.startsWith('node:') || isBuiltin(specifier) || /^(?:electron|better-sqlite3)(?:\/|$)/.test(specifier)
      const renderer = file.startsWith('src/renderer/')
      const core = file.startsWith('src/core/')
      const mainImport = base?.startsWith('src/main/')
      const uiImport = base?.startsWith('src/renderer/') || /^(?:react|react-dom)(?:\/|$)/.test(specifier)
      if ((renderer && (desktop || mainImport)) || (core && (desktop || mainImport || uiImport))) {
        at(index, 'Disallowed import ' + specifier)
      }
    }

    if (value === 'any' && !['.', '?.'].includes(tokens[i - 1]?.value)) {
      at(index, 'Explicit any type')
    }
    if (value === 'catch') {
      let body = i + 1
      if (tokens[body]?.value === '(') {
        let depth = 1
        while (depth && ++body < tokens.length) {
          if (tokens[body].value === '(') depth++
          if (tokens[body].value === ')') depth--
        }
        body++
      }
      const open = tokens[body]
      const close = tokens[body + 1]
      if (open?.value === '{' && close?.value === '}' &&
          !comments.some((c) => c.index > open.index && c.index < close.index && /[a-z]{3,}/i.test(c.value))) {
        at(index, 'Empty catch requires a comment explaining the fallback')
      }
    }
  }

  return dependencies
}

function checkCycles(graph, report) {
  const done = new Set()
  const active = new Set()

  function visit(file) {
    if (active.has(file)) {
      const path = [...active]
      report(file, 1, 'Circular import ' + [...path.slice(path.indexOf(file)), file].join(' -> '))
      return
    }
    if (done.has(file)) return
    active.add(file)
    for (const dependency of graph.get(file)) visit(dependency)
    active.delete(file)
    done.add(file)
  }

  for (const file of graph.keys()) visit(file)
}

function checkUnusedCode(graph, scanned, report) {
  const declarations = []
  const mentions = new Map()
  const declarationKinds = new Set(['const', 'let', 'var', 'function', 'class', 'enum'])
  const firstFile = (name, file) => {
    if (!mentions.has(name)) mentions.set(name, file)
    else if (mentions.get(name) !== file) mentions.set(name, null)
  }
  for (const [file, { tokens }] of scanned) {
    for (const [i, token] of tokens.entries()) {
      if (token.quoted || !/^[a-z_$][\w$]*$/i.test(token.value)) continue
      firstFile(token.value, file)
      if (token.value !== 'export' || !file.startsWith('src/')) continue
      const kind = i + (tokens[i + 1]?.value === 'async' ? 2 : 1)
      const name = tokens[kind + 1]?.value
      if (declarationKinds.has(tokens[kind]?.value) && /^[a-z_$][\w$]*$/i.test(name ?? '')) {
        declarations.push({ file, name })
      }
    }
  }
  // Exported types may describe public IPC and repository contracts.
  for (const { file, name } of declarations) {
    if (mentions.get(name) === file) report(file, 1, 'Unreferenced runtime export ' + name)
  }

  const entries = new Set(['src/main/index.ts', 'src/preload/index.ts', 'src/renderer/src/main.tsx', 'src/renderer/src/camera/main.ts', 'src/renderer/src/lock/main.ts'])
  const visited = new Set()
  function visit(file) {
    if (visited.has(file)) return
    visited.add(file)
    for (const dependency of graph.get(file) ?? []) visit(dependency)
  }
  for (const file of scanned.keys()) {
    if (file.startsWith('scripts/') || entries.has(file) || /\.(?:d|test)\.[cm]?tsx?$/.test(file)) visit(file)
  }
  for (const file of graph.keys()) {
    if (!visited.has(file)) report(file, 1, 'Unreferenced source module')
  }
}

const files = new Set(sourceFiles('src').sort())
let failures = 0
const report = (file, line, message) => {
  console.error(file + ':' + line + ' ' + message)
  failures++
}
const graph = new Map()
const scanned = new Map()
for (const file of [...files, ...sourceFiles('scripts').sort()]) {
  const source = readFileSync(join(root, file), 'utf8')
  const tokens = scan(source)
  scanned.set(file, tokens)
  const dependencies = checkSource(file, source, tokens, files, files.has(file) ? report : () => {})
  if (files.has(file)) graph.set(file, dependencies)
  else if (dependencies.size) graph.set(file, dependencies)
}
checkCycles(graph, report)
checkUnusedCode(graph, scanned, report)
process.exitCode = failures ? 1 : 0
if (!failures) console.log('Architecture check passed for ' + files.size + ' source and test files.')
