/**
 * Overture Maps 건물(GeoJSON 줄 파일) → data/source/basemap/overture-buildings.json.gz
 *   npx tsx scripts/build-basemap-buildings.ts <buildings.geojsonl>
 *
 * 성남시 경계 안(바깥 고리 꼭짓점 평균 위치 기준)의 지상 건물만 남기고 Overture id 순으로 정렬한다.
 * 타일의 건물 번호가 이 순서(i + 1)이므로 정렬 방식을 바꾸지 않는다.
 *
 * 높이: ① height → ② num_floors × 3m → ③ 추정(estimate)
 *   ③-1 이름 있는 OSM 주거단지 안(바닥 150㎡ 이상, 종류가 없거나 주거)이면 그 단지에서 높이를 아는 건물의 중앙값(3동 이상일 때)
 *   ③-2 아니면 아래 estimate() 의 종류·바닥면적 표
 */
import { createReadStream, readFileSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { gzipSync } from 'node:zlib'
import { areaM2, inRing, loadBoundaries, root, src, type Pt, type Ring } from './lib/geo.ts'

const FLOOR = 3
const input = process.argv[2]
if (!input) {
  console.error('사용법: tsx scripts/build-basemap-buildings.ts <buildings.geojsonl>')
  process.exit(1)
}

interface Raw {
  geometry: { type: string; coordinates: unknown }
  properties: {
    id: string
    sources?: { property: string; dataset: string }[]
    is_underground?: boolean
    height?: number
    num_floors?: number
    class?: string
    subtype?: string
    names?: { primary?: string }
  }
}
interface Out { id: string; ring: Ring; height: number; heightSource: 'height' | 'levels' | 'estimate'; source: 'osm' | 'eab'; name?: string; class?: string; subtype?: string }

const city = loadBoundaries()['성남시']
const middle = (ring: Ring): Pt => {
  const open = ring.slice(0, -1)
  return [open.reduce((s, p) => s + p[0], 0) / open.length, open.reduce((s, p) => s + p[1], 0) / open.length]
}
const round = (ring: Ring) =>
  ring.map(([x, y]): Pt => [+x.toFixed(6), +y.toFixed(6)]).filter((p, i, a) => i === 0 || p[0] !== a[i - 1][0] || p[1] !== a[i - 1][1])

const list: { out: Out; area: number; at: Pt }[] = []
const skipped = { outside: 0, underground: 0, broken: 0, multi: 0 }
let read = 0
for await (const line of createInterface({ input: createReadStream(input), crlfDelay: Infinity })) {
  if (!line.trim()) continue
  read++
  const { geometry, properties: p } = JSON.parse(line) as Raw
  if (p.is_underground) { skipped.underground++; continue }
  let outers: Ring[] = []
  if (geometry.type === 'Polygon') outers = [(geometry.coordinates as Ring[])[0]]
  else if (geometry.type === 'MultiPolygon') outers = (geometry.coordinates as Ring[][]).map((c) => c[0])
  // 여러 조각이면 가장 넓은 바깥 고리 하나만 쓴다.
  const rings = outers.map(round).filter((r) => r.length >= 4 && r.every((q) => Number.isFinite(q[0]) && Number.isFinite(q[1])))
  if (!rings.length) { skipped.broken++; continue }
  const ring = rings.reduce((a, b) => (areaM2(b) > areaM2(a) ? b : a))
  const at = middle(ring)
  if (!city.some((r) => inRing(at, r))) { skipped.outside++; continue }
  if (geometry.type === 'MultiPolygon') skipped.multi++

  const positive = (v: unknown): v is number => typeof v === 'number' && v > 0 && v < 1000
  const [height, heightSource] = positive(p.height) ? [p.height, 'height' as const] : positive(p.num_floors) ? [p.num_floors * FLOOR, 'levels' as const] : [0, 'estimate' as const]
  const dataset = (p.sources?.find((s) => s.property === '') ?? p.sources?.[0])?.dataset
  if (dataset !== 'OpenStreetMap' && dataset !== 'doi:10.5281/zenodo.8174931') throw new Error(`모르는 원천: ${dataset} (${p.id}). 이용 조건을 확인하고 표시를 더한 뒤 넣는다.`)
  const name = p.names?.primary
  list.push({
    out: { id: p.id, ring, height: +height.toFixed(1), heightSource, source: dataset === 'OpenStreetMap' ? 'osm' : 'eab', ...(name ? { name } : {}), ...(p.class ? { class: p.class } : {}), ...(p.subtype ? { subtype: p.subtype } : {}) },
    area: areaM2(ring),
    at,
  })
}

// ③-1 주거단지 중앙값
interface Way { type: string; geometry?: { lat: number; lon: number }[]; tags?: Record<string, string> }
const residential = (JSON.parse(readFileSync(`${root}data/source/osm/seongnam-residential.json`, 'utf8')) as { elements: Way[] }).elements
  .filter((e) => e.type === 'way' && e.tags?.name && e.geometry && e.geometry.length >= 4)
  .map((e) => e.geometry!.map((g): Pt => [g.lon, g.lat]))
  .filter((ring) => areaM2(ring) < 300_000)
  .sort((a, b) => areaM2(a) - areaM2(b))
const HOME = new Set(['apartments', 'residential'])
const likeHome = (o: Out) => (o.class ? HOME.has(o.class) : !o.subtype || o.subtype === 'residential')
const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b)
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2
}
const complexOf = (at: Pt) => residential.findIndex((ring) => inRing(at, ring))
const known = new Map<number, number[]>()
for (const b of list) {
  if (b.out.heightSource === 'estimate' || b.area < 150 || !likeHome(b.out)) continue
  const c = complexOf(b.at)
  if (c >= 0) known.set(c, [...(known.get(c) ?? []), b.out.height])
}

/** ③-2 종류와 바닥면적(㎡)으로 정한 층수 × 3m */
function estimate(o: Out, area: number): number {
  const kind = o.class ?? o.subtype ?? ''
  const floors =
    area < 20 || /^(greenhouse|roof|shed|kiosk|garage|garages|carport|terrace|outbuilding|toilets)$/.test(kind) ? 1
    : /^(industrial|warehouse|agricultural|shelter|parking)$/.test(kind) ? 2
    : kind === 'house' || kind === 'detached' ? (area < 60 ? 2 : 3)
    : kind === 'apartments' ? (area < 150 ? 4 : 15)
    : /^(school|education|university|kindergarten)$/.test(kind) ? 4
    : /^(commercial|office|retail)$/.test(kind) ? (area < 400 ? 4 : 5)
    // 종류를 모르거나 그 밖: 작으면 2층, 보통 주택 크기면 3층, 크면 4층
    : area < 60 ? 2 : area < 400 ? 3 : 4
  return floors * FLOOR
}

let fromComplex = 0
for (const b of list) {
  if (b.out.heightSource !== 'estimate') continue
  const values = b.area >= 150 && likeHome(b.out) ? known.get(complexOf(b.at)) : undefined
  if (values && values.length >= 3) {
    b.out.height = +median(values).toFixed(1)
    fromComplex++
  } else b.out.height = estimate(b.out, b.area)
}

const buildings = list.map((b) => b.out).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
if (new Set(buildings.map((b) => b.id)).size !== buildings.length) throw new Error('Overture id 가 겹칩니다.')
const gz = gzipSync(JSON.stringify({ format: 'overture-buildings-1', buildings }), { level: 9 })
writeFileSync(src('overture-buildings.json.gz'), gz)
const count = (key: 'heightSource' | 'source') => buildings.reduce<Record<string, number>>((m, b) => ({ ...m, [b[key]]: (m[b[key]] ?? 0) + 1 }), {})
console.log({ read, kept: buildings.length, skipped, heightSource: count('heightSource'), estimateFromComplex: fromComplex, source: count('source'), maxHeight: buildings.reduce((m, b) => Math.max(m, b.height), 0), KB: Math.round(gz.length / 1024) })
