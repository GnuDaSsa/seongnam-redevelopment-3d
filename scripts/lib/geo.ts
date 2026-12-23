import { gunzipSync } from 'node:zlib'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export type Pt = [number, number]
export type Ring = Pt[]

export const root = fileURLToPath(new URL('../../', import.meta.url))
export const src = (name: string) => `${root}data/source/basemap/${name}`
export const readGz = <T,>(name: string): T => JSON.parse(gunzipSync(readFileSync(src(name))).toString('utf8')) as T

/** 앱이 다루는 전체 범위 [서, 남, 동, 북] */
export const BOUNDS: [number, number, number, number] = [127.02, 37.33, 127.2, 37.482]

const KX = 111320 * Math.cos((37.4 * Math.PI) / 180)
const KY = 110980
export const toM = (p: Pt): Pt => [(p[0] - 127.127) * KX, (p[1] - 37.42) * KY]
export const dist = (a: Pt, b: Pt) => Math.hypot((a[0] - b[0]) * KX, (a[1] - b[1]) * KY)

/** 끊어진 way 들을 이어 닫힌 고리로 만든다. */
export function joinRings(ways: Ring[]): Ring[] {
  const open = ways.filter((w) => w.length > 1).map((w) => w.slice())
  const rings: Ring[] = []
  const same = (a: Pt, b: Pt) => a[0] === b[0] && a[1] === b[1]
  while (open.length) {
    let cur = open.pop()!
    let grown = true
    while (!same(cur[0], cur[cur.length - 1]) && grown) {
      grown = false
      const end = cur[cur.length - 1]
      for (let i = 0; i < open.length; i++) {
        const w = open[i]
        if (same(w[0], end)) cur = cur.concat(w.slice(1))
        else if (same(w[w.length - 1], end)) cur = cur.concat(w.slice().reverse().slice(1))
        else continue
        open.splice(i, 1)
        grown = true
        break
      }
    }
    if (cur.length > 3 && same(cur[0], cur[cur.length - 1])) rings.push(cur)
  }
  return rings
}

export function inRing(p: Pt, ring: Ring): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

export const areaM2 = (ring: Ring) => {
  let sum = 0
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = toM(ring[j])
    const b = toM(ring[i])
    sum += a[0] * b[1] - b[0] * a[1]
  }
  return Math.abs(sum) / 2
}

interface BoundaryRaw { name: string; m: [string, Ring][] }
export function loadBoundaries() {
  const raw = readGz<BoundaryRaw[]>('osm-boundary.json.gz')
  const out: Record<string, Ring[]> = {}
  for (const b of raw) out[b.name] = joinRings(b.m.filter(([role]) => role !== 'inner').map(([, g]) => g))
  return out
}

/** 시 경계 안이거나 경계에서 margin(m) 이내인지 */
export function nearCity(city: Ring[], margin: number) {
  const cell = 0.005
  const grid = new Map<string, Pt[]>()
  for (const ring of city)
    for (let i = 1; i < ring.length; i++) {
      const n = Math.max(1, Math.ceil(dist(ring[i - 1], ring[i]) / 60))
      for (let k = 0; k < n; k++) {
        const p: Pt = [ring[i - 1][0] + ((ring[i][0] - ring[i - 1][0]) * k) / n, ring[i - 1][1] + ((ring[i][1] - ring[i - 1][1]) * k) / n]
        const key = `${Math.floor(p[0] / cell)},${Math.floor(p[1] / cell)}`
        const list = grid.get(key)
        if (list) list.push(p)
        else grid.set(key, [p])
      }
    }
  const r = Math.ceil(margin / 440)
  return (p: Pt) => {
    if (city.some((ring) => inRing(p, ring))) return true
    const cx = Math.floor(p[0] / cell)
    const cy = Math.floor(p[1] / cell)
    for (let x = cx - r; x <= cx + r; x++)
      for (let y = cy - r; y <= cy + r; y++) if (grid.get(`${x},${y}`)?.some((q) => dist(p, q) < margin)) return true
    return false
  }
}

export interface DriveBuilding { ring: Ring; height: number; kind: number; name: string; source: 'height' | 'levels' | 'model' | 'estimate' | 'infill' }

/** 건물 원천은 저장소에 없을 수 있다(docs/POLICY.md 5절). */
export const hasDriveBuildings = () => ['drive-openmap.bin', 'drive-infill.bin'].every((name) => existsSync(src(name)))

/**
 * owner의 「성남 드라이브」 지도 뼈대에서 건물 윤곽·높이만 꺼낸다.
 * 원본 좌표계: 원점 (37.42N, 127.127E), x = 동쪽(m), z = 남쪽(m). 델타 인코딩(SN-delta-1 / SN-infill-1).
 */
export function loadDriveBuildings(): DriveBuilding[] {
  const lonlat = (x: number, z: number): Pt => [+(127.127 + x / 88500).toFixed(6), +(37.42 - z / 111000).toFixed(6)]
  const map = readGz<{ encoding: string; build: [number[], number, number, string, number][] }>('drive-openmap.bin')
  const infill = readGz<{ format: string; base: number; rings: number[][]; height2: number[] }>('drive-infill.bin')
  if (map.encoding !== 'SN-delta-1' || infill.format !== 'SN-infill-1' || infill.base !== map.build.length) throw new Error('지도 뼈대 판본이 맞지 않습니다.')
  const out: DriveBuilding[] = map.build.map(([d, h, kind, name, src], i) => {
    const scale = d[0]
    let x = 0
    let z = 0
    const ring: Ring = []
    for (let k = 1; k < d.length; k += 2) {
      x += d[k]
      z += d[k + 1]
      ring.push(lonlat(x / scale, z / scale))
    }
    ring.push(ring[0])
    const model = infill.height2[i]
    return { ring, height: model ? model / 2 : h, kind, name, source: src === 1 ? 'height' : src === 2 ? 'levels' : model ? 'model' : 'estimate' }
  })
  infill.rings.forEach((d, i) => {
    let x = 0
    let z = 0
    const ring: Ring = []
    for (let k = 0; k < d.length; k += 2) {
      x += d[k]
      z += d[k + 1]
      ring.push(lonlat(x / 4, z / 4))
    }
    ring.push(ring[0])
    out.push({ ring, height: infill.height2[infill.base + i] / 2, kind: 4, name: '', source: 'infill' })
  })
  return out
}
