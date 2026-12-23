// 커밋한 자료만으로 돈다(시청·경기도 원본 없이).
import { describe, expect, it } from 'vitest'
import { createLocator } from '../../scripts/data/locate.ts'
import { loadOverrides, readJson, type NormalFile } from '../../scripts/data/shared.ts'
import { EXPECTED } from './expected.ts'
import { stageOf } from './stage.ts'
import type { Maybe, PolicyLink, ProjectFile } from './types.ts'

const normal = readJson<NormalFile>('data/normalized/projects.json')
const file = readJson<ProjectFile>('public/data/projects.json')
const byId = new Map(file.projects.map((p) => [p.id, p]))
const known = <T>(m: Maybe<T>) => (m.state === 'known' ? m.value : null)

describe('기준표(DATA_MODEL 8.6)', () => {
  it('70건의 현재 칸·큰 단계·위치 등급·방법', () => {
    const overrides = new Map(loadOverrides().map((o) => [o.id, o]))
    const locate = createLocator()
    const actual = normal.projects.map((p) => {
      const o = overrides.get(p.id)!
      const stage = stageOf(o.type, p.events, file.asOf, p.publicDeveloper)
      const { location } = locate(o, p)
      return [p.id, stage.step ?? 'unknown', stage.phase ?? 'unknown', location.grade, location.method]
    })
    expect(actual).toEqual(EXPECTED)
  })

  it('만든 자료도 같다', () => {
    expect(file.projects.map((p) => [p.id, p.stage.step ?? 'unknown', p.stage.phase ?? 'unknown', p.location.grade, p.location.method])).toEqual(EXPECTED)
  })
})

describe('위치', () => {
  it('등급마다 있는 칸이 다르다', () => {
    for (const { id, location: l } of file.projects) {
      expect(Boolean(l.anchor), id).toBe(l.grade !== 'dong')
      expect(Boolean(l.shapeIds?.length), id).toBe(l.grade === 'outline')
      expect(Boolean(l.buildingIds?.length), id).toBe(l.grade === 'outline')
    }
  })

  it('지번 점 31건, 어림한 점은 오차를 싣는다', () => {
    const of = (m: string) => file.projects.filter((p) => p.location.method === m)
    expect([of('lot').length, of('lot-near').length]).toEqual([17, 14])
    for (const p of file.projects) expect(Boolean(p.location.lotError), p.id).toBe(p.location.method === 'lot-near')
    for (const p of of('lot-near')) expect(p.location.lotError!.p90, p.id).toBeLessThanOrEqual(250)
    expect(file.projects.filter((p) => p.location.note === 'composition-inferred').map((p) => p.id)).toEqual(['n-bd17', 'n-bd22', 'n-bd38'])
    expect(byId.get('c-14003')!.location.note).toBe('split-site')
  })

  it('동 표지 3곳', () => {
    const dongs = readJson<{ dong: string; count: number }[]>('public/data/dongs.json')
    expect(dongs.map((d) => [d.dong, d.count])).toEqual([['금광동', 1], ['양지동', 1], ['중앙동', 1]])
  })
})

describe('값', () => {
  it('세대수 표본(DATA_MODEL 9절)', () => {
    const u = (id: string) => byId.get(id)!.units
    expect([known(u('c-27001').existing), known(u('c-27001').planned)]).toEqual([2111, 3198])
    expect([known(u('c-27003').existing), known(u('c-27003').planned), known(u('c-27003').sale), known(u('c-27003').rental)]).toEqual([6075, 5090, 4470, 620])
    const s = u('c-27033').planned
    expect(s.state === 'known' && [s.value, s.source, s.alternates?.map((a) => a.value)]).toEqual([3754, 'M', [4148]])
    expect(known(u('c-14003').planned)).toBe(6049)
    expect([known(u('c-26018').sale), known(u('c-26018').officetel), known(u('c-26018').existing)]).toEqual([1972, 240, 1345])
    expect(Object.values(u('r-hansol5')).every((m) => m.state === 'missing' && m.reason === 'not-in-source')).toBe(true)
  })

  it('없는 값은 0 이 아니라 missing 이고 합계에 더하지 않는다', () => {
    for (const p of file.projects)
      for (const m of [p.areaM2, p.farLimit, ...Object.values(p.units)]) if (m.state === 'known') expect(m.value, p.id).toBeGreaterThan(0)
    const n2 = file.projects.filter((p) => p.id.startsWith('n-'))
    expect(n2.reduce((sum, p) => sum + (known(p.units.unspecified) ?? 0), 0)).toBe(13429)
    expect(n2.every((p) => p.units.planned.state === 'missing')).toBe(true)
  })

  it('원천끼리 다른 값 6건', () => {
    expect(file.projects.flatMap((p) => p.conflicts.map((c) => `${p.id} ${c.field}`)).sort()).toEqual([
      'c-27002 area', 'c-27003 units.planned', 'c-27006 completion', 'c-27029 location', 'c-27030 location', 'c-27033 units.planned',
    ])
  })

  it('제도 연결 152', () => {
    const { links } = readJson<{ links: PolicyLink[] }>('public/data/policies.json')
    const count = (id: string) => links.filter((l) => l.policyId === id).length
    expect(links.length).toBe(152)
    expect(['law-urban-renewal', 'law-old-town', 'law-small-scale', 'plan-2030', 'plan-2035-old-town', 'program-lead-district', 'program-life-zone', 'program-small-area', 'program-remodeling-support', 'program-urban-complex', 'ordinance-seongnam', 'law-public-housing', 'law-housing'].map(count))
      .toEqual([36, 9, 17, 17, 9, 4, 6, 2, 7, 1, 36, 1, 7])
  })
})

describe('원문 누출', () => {
  // 60자를 넘는 글은 제도 설명과 유형·칸 설명(texts)뿐이다. 주소(url)와 원천 이용 조건(license)은 뺀다.
  const long = (value: unknown, key = ''): string[] => {
    if (typeof value === 'string') return value.length > 60 && !['url', 'license', 'summary'].includes(key) ? [value] : []
    if (Array.isArray(value)) return value.flatMap((v) => long(v, key))
    if (value && typeof value === 'object') return Object.entries(value).flatMap(([k, v]) => (k === 'facts' || k === 'table' ? [] : long(v, k)))
    return []
  }
  it.each(['data/normalized/projects.json', 'public/data/projects.json', 'public/data/project-shapes.geojson', 'public/data/dongs.json', 'public/data/policies.json', 'public/data/sources.json'])('%s', (rel) => {
    expect(long(readJson(rel))).toEqual([])
  })
})
