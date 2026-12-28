/**
 * 将 src/client 下的模块打包成 DSH 客户端要求的单文件 bundle：lib/client.js。
 *
 * DSH 的 client module loader 只接受一个 `window.__ModuleLoader__.load({ id, factory })`
 * 注册的单文件；factory 内只提供 React 等平台模块的 require，不能 require 本地相对文件。
 * 因此源码保持模块化，发布产物仍是单个 lib/client.js。
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const CLIENT_ROOT = path.resolve(ROOT, 'src/client')
const ENTRY = path.join(CLIENT_ROOT, 'index.js')
const OUT_FILE = path.join(ROOT, 'lib/client.js')
const CHECK = process.argv.includes('--check')

// 源码在 Windows / LF 检出下的换行可能不同；构建前统一为 LF，保证产物逐字节一致。
function normalizeNewlines(text) {
  return text.replace(/\r\n?/g, '\n')
}

const normalizeSources = {
  name: 'normalize-source-newlines',
  setup(build) {
    build.onLoad({ filter: /\.(?:js|css)$/ }, async (args) => {
      if (!args.path.startsWith(CLIENT_ROOT + path.sep)) return null
      const text = normalizeNewlines(await fs.readFile(args.path, 'utf8'))
      return { contents: text, loader: args.path.endsWith('.css') ? 'text' : 'js' }
    })
  },
}

const BANNER = `window.__ModuleLoader__.load({ id: 'dsh-image-workbench', factory: function (require) {
var module = { exports: {} };
var exports = module.exports;
`
const FOOTER = `
return module.exports;
} });
//# sourceMappingURL=/plugins/dsh-image-workbench/client.js.map
`

const options = {
  absWorkingDir: ROOT,
  entryPoints: [ENTRY],
  outfile: OUT_FILE,
  bundle: true,
  write: false,
  format: 'cjs',
  platform: 'browser',
  target: 'es2022',
  minify: true,
  external: ['react'],
  loader: { '.css': 'text' },
  sourcemap: 'external',
  banner: { js: BANNER },
  footer: { js: FOOTER },
  logLevel: 'warning',
  plugins: [normalizeSources],
}

const result = await build(options)
const js = result.outputFiles.find((file) => file.path === OUT_FILE)
const map = result.outputFiles.find((file) => file.path === OUT_FILE + '.map')
if (!js) throw new Error('esbuild did not emit lib/client.js')
const jsText = normalizeNewlines(js.text).replace(/\n+$/, '\n')
const mapText = map ? normalizeNewlines(map.text).replace(/\n+$/, '\n') : ''

function mismatchText(label, oldText, newText) {
  if (oldText === newText) return ''
  if (!oldText) return `${label} 缺失`
  const max = Math.min(oldText.length, newText.length)
  let index = 0
  while (index < max && oldText.charCodeAt(index) === newText.charCodeAt(index)) index++
  if (label.endsWith('.js')) {
    const line = oldText.slice(0, index).split('\n').length
    const column = index - oldText.lastIndexOf('\n', index - 1)
    return `${label} 与构建结果不一致（第 ${line} 行第 ${column} 列附近）`
  }
  return `${label} 与构建结果不一致（偏移 ${index} 字节附近）`
}

if (CHECK) {
  let oldJs = ''
  let oldMap = ''
  try { oldJs = await fs.readFile(OUT_FILE, 'utf8') } catch { /* missing output fails below */ }
  try { oldMap = await fs.readFile(OUT_FILE + '.map', 'utf8') } catch { /* missing output fails below */ }
  const problems = [
    mismatchText('lib/client.js', oldJs, jsText),
    map ? mismatchText('lib/client.js.map', oldMap, mapText) : '',
  ].filter(Boolean)
  if (problems.length) {
    console.error(problems.join('\n') + '\n请先运行 npm run build:client')
    process.exit(1)
  }
  console.log('client bundle check passed')
} else {
  await fs.mkdir(path.dirname(OUT_FILE), { recursive: true })
  await fs.writeFile(OUT_FILE, jsText)
  if (map) await fs.writeFile(OUT_FILE + '.map', mapText)
  console.log(`built lib/client.js (${Buffer.byteLength(jsText)} bytes)` + (map ? ` + map (${Buffer.byteLength(mapText)} bytes)` : ''))
}
