/** Pretendard 가변 글꼴에서 화면·자료에 실제로 쓰는 글자만 남긴다. 새 글자는 시스템 글꼴로 자연스럽게 대체된다. */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import subsetFont from 'subset-font'
import { root } from './lib/geo.ts'

const walk = (dir: string): string[] => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)]))
const texts = [`${root}index.html`, ...walk(`${root}src`), ...(existsSync(`${root}public/data`) ? walk(`${root}public/data`) : [])].filter((f) => /\.(html|tsx?|css|json|geojson)$/.test(f)).map((f) => readFileSync(f, 'utf8'))
const names = JSON.stringify((await import('./lib/geo.ts')).readGz('osm-roads.json.gz')).match(/"name":"[^"]*"/g) ?? []
const ascii = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('')
const text = [...new Set([ascii, '·–−×㎡°', ...texts, ...names].join(''))].join('')
const font = readFileSync(`${root}node_modules/pretendard/dist/web/variable/woff2/PretendardVariable.woff2`)
const out = await subsetFont(font, text, { targetFormat: 'woff2', variationAxes: { wght: { min: 400, max: 800, default: 400 } } })
mkdirSync(`${root}src/assets`, { recursive: true })
writeFileSync(`${root}src/assets/pretendard-subset.woff2`, out)
console.log({ glyphs: text.length, KB: Math.round(out.length / 1024) })
