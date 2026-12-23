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

export interface BaseBuilding { ring: Ring; height: number; heightSource: 'height'|'levels'|'estimate'; kind: string; name: string; source: 'osm'|'eab'; overtureId: string }

const BUILDINGS = 'overture-buildings.json.gz'
export const hasBaseBuildings = (): boolean => existsSync(src(BUILDINGS))

/**
 * scripts/build-basemap-buildings.ts 가 만든 바탕 건물. Overture id 순이며, 타일의 건물 번호는 이 배열의 i + 1 이다.
 * 원천: OpenStreetMap(ODbL), East Asian Buildings(CC BY 4.0) — Overture Maps 로 받음.
 */
export function loadBaseBuildings(): BaseBuilding[] {
  const file = readGz<{ format: string; buildings: (Omit<BaseBuilding, 'kind' | 'name' | 'overtureId'> & { id: string; name?: string; class?: string; subtype?: string })[] }>(BUILDINGS)
  if (file.format !== 'overture-buildings-1') throw new Error('바탕 건물 판본이 맞지 않습니다.')
  return file.buildings.map((b) => ({ ring: b.ring, height: b.height, heightSource: b.heightSource, kind: b.class ?? b.subtype ?? '', name: b.name ?? '', source: b.source, overtureId: b.id }))
}
