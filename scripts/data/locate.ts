// 연결표(location-links.json) → 위치. 좌표는 모두 받아 둔 자료에서 읽고 만들지 않는다.
import { areaCheck, decide, EVIDENCE, LOT_NEAR_LIMIT_M, type LocationLink } from '../../src/model/location.ts'
import type { ProjectLocation, SourceId } from '../../src/model/types.ts'
import { areaM2, dist, readGz, type Pt, type Ring } from '../lib/geo.ts'
import { estimateLot } from './lots.ts'
import { parseCsv, readJson, readText, type NormalProject, type Override } from './shared.ts'

interface Way { type: string; id: number; tags?: Record<string, string>; geometry?: { lat: number; lon: number }[] }

export const center = (points: Pt[]): Pt => {
  const xs = points.map((p) => p[0])
  const ys = points.map((p) => p[1])
  return [+((Math.min(...xs) + Math.max(...xs)) / 2).toFixed(6), +((Math.min(...ys) + Math.max(...ys)) / 2).toFixed(6)]
}

export function loadLinks() {
  const file = readJson<{ links: LocationLink[]; conflicts: string[] }>('data/curated/location-links.json')
  return { links: new Map(file.links.map((l) => [l.projectId, l])), conflicts: new Set(file.conflicts) }
}

export interface Shape { id: string; osmName: string; ring: Ring }
export interface Located { location: ProjectLocation; shapes: Shape[] }

export function createLocator() {
  const osm = readJson<{ elements: Way[] }>('data/source/osm/seongnam-residential.json').elements
  const ways = new Map(osm.filter((e) => e.type === 'way').map((e) => [`way/${e.id}`, e]))
  const roads = readGz<{ g: Pt[]; t: { name?: string } }[]>('osm-roads.json.gz')
  const pois = readGz<{ p: Pt; t: { name?: string } }[]>('osm-pois.json.gz')
  const lots = parseCsv(readText('data/source/jibun-location/project-candidates.csv'))
  const { links, conflicts } = loadLinks()
  const tight = (s: string) => s.replace(/\s+/g, '')

  const ringOf = (id: string): Ring => {
    const way = ways.get(id)
    if (!way?.geometry) throw new Error(`OSM 자료에 없습니다: ${id}`)
    return way.geometry.map((g): Pt => [g.lon, g.lat])
  }

  return function locate(o: Override, p: NormalProject): Located {
    const link = links.get(o.id)
    const base = { gu: o.gu, dong: o.dong, ...(o.adminDong ? { adminDong: o.adminDong } : {}) }
    if (!link) {
      const note = conflicts.has(o.id) ? 'source-location-conflict' as const : o.adminDong ? 'admin-dong-only' as const : undefined
      return { shapes: [], location: { grade: 'dong', method: 'dong', ...base, address: p.address, ...(note ? { note } : {}), sources: p.addressSources } }
    }

    let anchor: Pt
    let shapes: Shape[] = []
    let ratio: ProjectLocation['areaCheck']
    let lotError: ProjectLocation['lotError']
    let address = p.address
    const extraSources: SourceId[] = []

    switch (link.method) {
      case 'complex':
      case 'complex-group':
      case 'complex-center':
      case 'building': {
        shapes = link.osm.map((id) => ({ id, osmName: ways.get(id)?.tags?.name ?? '', ring: ringOf(id) }))
        anchor = center(shapes.flatMap((s) => s.ring))
        if (link.method === 'complex' || link.method === 'complex-group') {
          const sourceM2 = p.areaM2.state === 'known' ? p.areaM2.value : null
          ratio = areaCheck(shapes.reduce((sum, s) => sum + areaM2(s.ring), 0), sourceM2) ?? undefined
        }
        break
      }
      case 'buildings': {
        const found = osm.filter((e) => e.tags?.building && e.tags.name?.startsWith(link.namePrefix) && e.geometry)
        if (!found.length) throw new Error(`OSM 건물 이름이 없습니다: ${link.namePrefix}`)
        anchor = center(found.flatMap((e) => e.geometry!.map((g): Pt => [g.lon, g.lat])))
        break
      }
      case 'street': {
        const lines = roads.filter((r) => r.t.name && tight(r.t.name) === tight(link.road)).map((r) => r.g)
        if (!lines.length) throw new Error(`도로 이름이 없습니다: ${link.road}`)
        const all = lines.flat()
        const xs = all.map((q) => q[0])
        const ys = all.map((q) => q[1])
        const diagonal = dist([Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)])
        if (diagonal > 500) throw new Error(`길이 500m 를 넘습니다: ${link.road} ${Math.round(diagonal)}m`)
        const length = (l: Pt[]) => l.slice(1).reduce((sum, q, i) => sum + dist(l[i], q), 0)
        const longest = lines.reduce((a, b) => (length(b) > length(a) ? b : a))
        anchor = longest[Math.floor(longest.length / 2)]
        break
      }
      case 'landmark': {
        const found = pois.filter((q) => q.t.name && tight(q.t.name).replace(/역$/, '') === tight(link.poi).replace(/역$/, ''))
        if (!found.length) throw new Error(`시설 이름이 없습니다: ${link.poi}`)
        anchor = found[0].p
        address = { ...address, landmark: link.poi, direction: link.direction }
        break
      }
      case 'lot':
      case 'lot-near': {
        const lot = `${link.dong} ${link.lot}`
        // 조사표에 없는 지번은 lot-points.csv 에서 같은 방법(location-sources.md 2·3절)으로 구한다.
        const row = lots.find((r) => r.id === o.id && r.dong === link.dong && r.lot === link.lot) ?? estimateLot(link.dong, link.lot)
        if (!row?.lon) throw new Error(`지번 좌표 후보가 없습니다: ${o.id} ${lot}`)
        if ((row.match === '같은 필지') !== (link.method === 'lot')) throw new Error(`지번 일치 종류가 연결표와 다릅니다: ${o.id} ${row.match}`)
        if (link.method === 'lot-near') {
          lotError = { p50: Number(row.err_p50_m), p90: Number(row.err_p90_m), samples: Number(row.err_n) }
          if (!(lotError.p90 <= LOT_NEAR_LIMIT_M)) throw new Error(`어림 오차가 기준을 넘습니다: ${o.id} ${row.err_p90_m}`)
        }
        anchor = [+Number(row.lon).toFixed(6), +Number(row.lat).toFixed(6)]
        if (!address.lot) address = { ...address, lot }
        // 지번을 읽은 원천(C·G·R·A). 「A추정」은 A 에서 고른 추정이다.
        extraSources.push(...((row.lot_from ?? '').match(/[CGRA]/g) as SourceId[] | null ?? []))
        break
      }
    }

    const decision = decide(link.method, ratio?.ratio ?? null)
    const outline = decision.grade === 'outline'
    const note = decision.note ?? link.note
    const sources = [...new Set<SourceId>([...p.addressSources, ...extraSources, ...EVIDENCE[link.evidence]])]
    return {
      shapes: outline ? shapes : [],
      location: {
        grade: decision.grade,
        method: decision.method,
        ...base,
        address,
        anchor,
        ...(outline ? { shapeIds: shapes.map((s) => s.id) } : {}),
        ...(ratio ? { areaCheck: ratio } : {}),
        ...(lotError ? { lotError } : {}),
        ...(note ? { note } : {}),
        sources,
      },
    }
  }
}
