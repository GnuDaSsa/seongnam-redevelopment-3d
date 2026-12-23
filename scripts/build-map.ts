/** 지도 뼈대 → 정적 벡터 타일(public/tiles/city) + 저용량 지형 타일(public/tiles/dem) */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import GeoJSONVT from 'geojson-vt'
import vtpbf from 'vt-pbf'
import { PNG } from 'pngjs'
import type { Feature, Geometry } from 'geojson'
import { BOUNDS, areaM2, hasDriveBuildings, inRing, joinRings, loadBoundaries, loadDriveBuildings, nearCity, readGz, root, src, type Pt, type Ring } from './lib/geo.ts'

const MINZOOM = 10
const MAXZOOM = 14
const bounds = loadBoundaries()
const city = bounds['성남시']
const near = nearCity(city, 700)
const inCity = (p: Pt) => city.some((r) => inRing(p, r))
type F = Feature<Geometry, Record<string, string | number>>
const feature = (geometry: Geometry, properties: Record<string, string | number>): F => ({ type: 'Feature', geometry, properties })

// 건물
const drive = hasDriveBuildings() ? loadDriveBuildings() : []
if (!drive.length) console.warn('바탕 건물 원천(data/source/basemap/drive-*.bin)이 없어 건물 없이 타일을 만듭니다.')
// 건물 번호(id = i + 1)와 순서는 자료 변환(계약 03)이 건물을 잇는 열쇠이므로 바꾸지 않는다.
const buildings = drive.map((b, i) => ({ ...feature({ type: 'Polygon', coordinates: [b.ring] }, { h: Math.round(b.height) }), id: i + 1, area: areaM2(b.ring) }))

// 도로·보행로
interface Way { id: number; g: Ring; t: Record<string, string> }
const ROAD: Record<string, number> = { motorway: 0, trunk: 0, primary: 1, secondary: 2, tertiary: 3, residential: 4, unclassified: 4, living_street: 4, pedestrian: 4, road: 4, service: 5, footway: 6, path: 6, cycleway: 6, steps: 7, track: 6 }
const groups = new Map<string, { lines: Ring[]; props: Record<string, string | number> }>()
for (const w of readGz<Way[]>('osm-roads.json.gz')) {
  const cls = ROAD[(w.t.highway ?? '').replace('_link', '')]
  if (cls === undefined || w.t.area === 'yes' || w.t.indoor === 'yes' || !w.g.some(near)) continue
  const link = w.t.highway.endsWith('_link') ? 1 : 0
  const tunnel = w.t.tunnel && w.t.tunnel !== 'no' ? 1 : 0
  const name = cls <= 4 && !link ? (w.t.name ?? '') : ''
  const key = `${cls}|${link}|${tunnel}|${name}`
  const g = groups.get(key) ?? { lines: [], props: { c: cls, ...(link ? { l: 1 } : {}), ...(tunnel ? { t: 1 } : {}), ...(name ? { n: name } : {}) } }
  g.lines.push(w.g)
  groups.set(key, g)
}
const roads = [...groups.values()].map((g) => feature({ type: 'MultiLineString', coordinates: g.lines }, g.props))

// 토지피복·수계·철도
interface Land { id: number; t: Record<string, string>; g?: Ring; m?: [string, Ring][] }
const landcover: F[] = []
const water: F[] = []
const lines: F[] = []
const subway: F[] = []
for (const e of readGz<Land[]>('osm-land.json.gz')) {
  const t = e.t
  const pts = e.g ?? e.m?.flatMap(([, g]) => g) ?? []
  if (!pts.some(near)) continue
  if (t.waterway && e.g) {
    if (!t.tunnel) lines.push(feature({ type: 'LineString', coordinates: e.g }, { k: t.waterway === 'river' ? 'river' : 'stream', ...(t.name ? { n: t.name } : {}) }))
    continue
  }
  if (t.railway && e.g) {
    if (!t.service) subway.push(feature({ type: 'LineString', coordinates: e.g }, { k: 'rail', name: t.name ?? '' }))
    continue
  }
  const outer = e.g ? joinRings([e.g]) : joinRings((e.m ?? []).filter(([r]) => r !== 'inner').map(([, g]) => g))
  const inner = e.m ? joinRings(e.m.filter(([r]) => r === 'inner').map(([, g]) => g)) : []
  const kind = t.natural === 'water' ? 'water' : t.natural === 'wood' || t.landuse === 'forest' || t.natural === 'scrub' ? 'wood' : t.leisure === 'pitch' || t.leisure === 'stadium' ? 'pitch' : t.leisure === 'park' ? 'park' : 'grass'
  for (const ring of outer) {
    const polygon: Geometry = { type: 'Polygon', coordinates: [ring, ...inner.filter((r) => inRing(r[0], ring))] }
    ;(kind === 'water' ? water : landcover).push(feature(polygon, { k: kind }))
  }
}
landcover.sort((a, b) => ['wood', 'grass', 'park', 'pitch'].indexOf(String(a.properties.k)) - ['wood', 'grass', 'park', 'pitch'].indexOf(String(b.properties.k)))

// 이름표
interface Poi { id: string; p: Pt; t: Record<string, string> }
const labels: F[] = []
const seen = new Set<string>()
const label = (p: Pt, n: string, k: string, r: number) => {
  if (!n || seen.has(k + n) || !inCity(p)) return
  seen.add(k + n)
  labels.push(feature({ type: 'Point', coordinates: p }, { n, k, r }))
}
for (const e of readGz<Poi[]>('osm-pois.json.gz')) {
  const n = (e.t.name ?? '').replace(/\s*\(.*\)$/, '')
  if (e.t.railway === 'station') label(e.p, `${n.replace(/역$/, '')}역`, 'station', 1)
  else if (e.t.place === 'quarter' || e.t.place === 'suburb' || e.t.place === 'neighbourhood') label(e.p, n, 'dong', 2)
  else if (e.t.amenity === 'townhall' && /(시청|구청)$/.test(n)) label(e.p, n, 'office', 1)
  else if (e.t.amenity === 'hospital') label(e.p, n, 'hospital', 3)
  else if (e.t.amenity === 'school') label(e.p, n, 'school', 4)
}
label([127.1267, 37.4201], '성남시청', 'office', 0)

const boundary = [
  ...city.map((r) => feature({ type: 'LineString', coordinates: r }, { k: 'city' })),
  ...['수정구', '중원구', '분당구'].flatMap((n) => bounds[n].map((r) => feature({ type: 'LineString', coordinates: r }, { k: 'gu' }))),
]
const veil = [feature({ type: 'Polygon', coordinates: [[[126.7, 37.1], [127.5, 37.1], [127.5, 37.7], [126.7, 37.7], [126.7, 37.1]], ...city] }, {})]

const index = (features: F[], tolerance: number, extra = {}) => new GeoJSONVT({ type: 'FeatureCollection', features }, { maxZoom: MAXZOOM, indexMaxZoom: MAXZOOM, indexMaxPoints: 0, tolerance, extent: 4096, buffer: 64, ...extra })
const strip = (list: typeof buildings) => list.map(({ area: _area, ...f }) => f)
const sources = {
  landcover: { from: 10, idx: index(landcover, 3) },
  water: { from: 10, idx: index(water, 3) },
  waterway: { from: 11, idx: index(lines, 3) },
  road: { from: 10, idx: index(roads, 3) },
  rail: { from: 12, idx: index(subway, 3) },
  building: { from: 14, idx: index(strip(buildings), 1.2, { minZoom: 14 }) },
  // 축소 화면에서는 큰 건물만 싣는다.
  building_mid: { from: 13, to: 13, as: 'building', idx: index(strip(buildings.filter((b) => b.area > 260)), 2) },
  building_far: { from: 12, to: 12, as: 'building', idx: index(strip(buildings.filter((b) => b.area > 700 || (b.properties.h as number) > 45)), 3) },
  boundary: { from: 10, idx: index(boundary, 2) },
  veil: { from: 10, idx: index(veil, 2) },
  label: { from: 10, idx: index(labels, 0) },
} as Record<string, { from: number; to?: number; as?: string; idx: InstanceType<typeof GeoJSONVT> }>
const roadLimit = [9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 1, 2, 3, 5, 9]

const tx = (lon: number, z: number) => Math.floor(((lon + 180) / 360) * 2 ** z)
const ty = (lat: number, z: number) => Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * 2 ** z)
const out = `${root}public/tiles`
rmSync(out, { recursive: true, force: true })
let bytes = 0
let files = 0
const perZoom: Record<number, number> = {}
for (let z = MINZOOM; z <= MAXZOOM; z++)
  for (let x = tx(BOUNDS[0], z); x <= tx(BOUNDS[2], z); x++) {
    mkdirSync(`${out}/city/${z}/${x}`, { recursive: true })
    for (let y = ty(BOUNDS[3], z); y <= ty(BOUNDS[1], z); y++) {
      const layers: Record<string, unknown> = {}
      for (const [name, s] of Object.entries(sources)) {
        if (z < s.from || z > (s.to ?? MAXZOOM)) continue
        const tile = s.idx.getTile(z, x, y)
        if (!tile) continue
        if (name === 'road') tile.features = tile.features.filter((f: { tags?: Record<string, unknown> | null }) => Number(f.tags?.c) <= roadLimit[z])
        if (tile.features.length) layers[s.as ?? name] = tile
      }
      const buf = Buffer.from(vtpbf.fromGeojsonVt(layers, { version: 2 }))
      writeFileSync(`${out}/city/${z}/${x}/${y}.pbf`, buf)
      bytes += buf.length
      files++
      perZoom[z] = (perZoom[z] ?? 0) + buf.length
    }
  }

// ── 지형: 30m급 표고를 평활화하고 0.25m 단위로 양자화해 용량을 줄인다 ─────────────
const X0 = 3493
const Y0 = 1587
const N = 3
const size = 256 * N
const dem = new Float32Array(size * size)
for (let i = 0; i < N; i++)
  for (let j = 0; j < N; j++) {
    const png = PNG.sync.read(readFileSync(src(`dem/12_${X0 + i}_${Y0 + j}.png`)))
    for (let y = 0; y < 256; y++)
      for (let x = 0; x < 256; x++) {
        const o = (y * 256 + x) * 4
        dem[(j * 256 + y) * size + i * 256 + x] = png.data[o] * 256 + png.data[o + 1] + png.data[o + 2] / 256 - 32768
      }
  }
const K = [0.06136, 0.24477, 0.38774, 0.24477, 0.06136]
const blur = (a: Float32Array, dx: number, dy: number) => a.map((_, i) => {
  const x = i % size
  const y = (i / size) | 0
  let s = 0
  for (let k = -2; k <= 2; k++) s += K[k + 2] * a[Math.min(size - 1, Math.max(0, y + k * dy)) * size + Math.min(size - 1, Math.max(0, x + k * dx))]
  return s
})
let smooth = dem
for (let k = 0; k < 2; k++) smooth = blur(blur(smooth, 1, 0), 0, 1)
let demBytes = 0
for (let z = 10; z <= 12; z++) {
  const f = 2 ** (12 - z)
  for (let x = Math.floor(X0 / f); x <= Math.floor((X0 + N - 1) / f); x++)
    for (let y = Math.floor(Y0 / f); y <= Math.floor((Y0 + N - 1) / f); y++) {
      const png = new PNG({ width: 256, height: 256, colorType: 2 })
      for (let py = 0; py < 256; py++)
        for (let px = 0; px < 256; px++) {
          const sx = Math.min(size - 1, Math.max(0, (x * 256 + px) * f + (f >> 1) - X0 * 256))
          const sy = Math.min(size - 1, Math.max(0, (y * 256 + py) * f + (f >> 1) - Y0 * 256))
          const v = Math.round((smooth[sy * size + sx] + 32768) * 4)
          const o = (py * 256 + px) * 4
          png.data[o] = v >> 10
          png.data[o + 1] = (v >> 2) & 255
          png.data[o + 2] = (v & 3) * 64
          png.data[o + 3] = 255
        }
      const dir = `${out}/dem/${z}/${x}`
      mkdirSync(dir, { recursive: true })
      const buf = PNG.sync.write(png, { colorType: 2, deflateLevel: 9, filterType: -1 })
      writeFileSync(`${dir}/${y}.png`, buf)
      demBytes += buf.length
    }
}
const by = (k: string) => drive.filter((b) => b.source === k).length
console.log({ files, cityKB: Math.round(bytes / 1024), perZoomKB: Object.fromEntries(Object.entries(perZoom).map(([k, v]) => [k, Math.round(v / 1024)])), demKB: Math.round(demBytes / 1024), buildings: buildings.length, heightSource: { 기록높이: by('height'), 층수환산: by('levels'), 모델추정: by('model'), 유형추정: by('estimate'), Overture보충: by('infill') }, roads: roads.length, labels: labels.length })
console.log(`건물 ${buildings.length.toLocaleString('ko-KR')}동`)
