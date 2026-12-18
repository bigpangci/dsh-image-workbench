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
const ENTRY = path.join(ROOT, 'src/client/index.js')
const OUT_FILE = path.join(ROOT, 'lib/client.js')
const CHECK = process.argv.includes('--check')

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
  external: ['react'],
  loader: { '.css': 'text' },
  sourcemap: 'external',
  banner: { js: BANNER },
  footer: { js: FOOTER },
  logLevel: 'warning',
}

const result = await build(options)
const js = result.outputFiles.find((file) => file.path === OUT_FILE)
const map = result.outputFiles.find((file) => file.path === OUT_FILE + '.map')
if (!js) throw new Error('esbuild did not emit lib/client.js')
const jsText = js.text.replace(/\n+$/, '\n')

if (CHECK) {
  let oldJs = ''
  let oldMap = ''
  try { oldJs = await fs.readFile(OUT_FILE, 'utf8') } catch { /* missing output fails below */ }
  try { oldMap = await fs.readFile(OUT_FILE + '.map', 'utf8') } catch { /* optional */ }
  if (oldJs !== jsText || oldMap !== map.text) {
    console.error('lib/client.js 与 src/client 不一致，请先运行 npm run build:client')
    process.exit(1)
  }
  console.log('client bundle check passed')
} else {
  await fs.mkdir(path.dirname(OUT_FILE), { recursive: true })
  await fs.writeFile(OUT_FILE, jsText)
  if (map) await fs.writeFile(OUT_FILE + '.map', map.text)
  console.log(`built lib/client.js (${Buffer.byteLength(jsText)} bytes)` + (map ? ` + map (${Buffer.byteLength(map.text)} bytes)` : ''))
}
