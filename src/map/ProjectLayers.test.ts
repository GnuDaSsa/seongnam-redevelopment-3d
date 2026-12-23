import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { ProjectFile } from '../model/types.ts'
import { buildProjectSources, DIMMED, overlapping, placeBadges } from './ProjectLayers.ts'

const load = (name: string) => JSON.parse(readFileSync(new URL(`../../public/data/${name}`, import.meta.url), 'utf8'))
const file = load('projects.json') as ProjectFile
const shapes = load('project-shapes.geojson')
const dongs = load('dongs.json')
const byId = new Map(file.projects.map((p) => [p.id, p]))
const build = (visible: ReadonlySet<string> | null = null, selected: string | null = null) => buildProjectSources(file, shapes, dongs, visible, selected)
const ids = (features: { properties: unknown }[]) => features.map((f) => (f.properties as { projectId: string }).projectId)

describe('buildProjectSources', () => {
  const all = build()

  it('등급마다 다른 원천으로 간다', () => {
    expect(all.areas.features).toHaveLength(31)
    expect(new Set(ids(all.areas.features)).size).toBe(19)
    expect(ids(all.areas.features).every((id) => byId.get(id)!.location.grade === 'outline')).toBe(true)
    expect(all.points.features).toHaveLength(48)
    expect(all.points.features.filter((f) => f.properties.hollow)).toHaveLength(14)
    expect(ids(all.points.features).every((id) => byId.get(id)!.location.grade === 'point')).toBe(true)
    expect(all.badges.features.map((f) => f.properties.text)).toEqual(['금광동 1곳', '양지동 1곳', '중앙동 1곳'])
  })

  it('동 단위 사업은 면·원·이름표에 없다', () => {
    const drawn = [...ids(all.areas.features), ...ids(all.points.features), ...ids(all.labels.features)]
    expect(drawn.filter((id) => byId.get(id)!.location.grade === 'dong')).toEqual([])
  })

  it('건물 색은 outline 사업의 buildingIds 에만 준다', () => {
    const expected = file.projects.filter((p) => p.location.grade === 'outline').flatMap((p) => p.location.buildingIds ?? [])
    expect([...all.buildings.keys()].sort()).toEqual([...new Set(expected)].sort())
    for (const id of byId.get('c-27001')!.location.buildingIds!) expect(all.buildings.get(id)).toBe('works')
  })

  it('가로주택정비만 남기면 원 13곳과 동 표지 하나가 남는다', () => {
    const street = new Set(file.projects.filter((p) => p.type === 'street-housing').map((p) => p.id))
    const filtered = build(street)
    expect(filtered.areas.features).toHaveLength(0)
    expect(filtered.buildings.size).toBe(0)
    expect(filtered.points.features).toHaveLength(13)
    expect(filtered.badges.features.map((f) => f.properties.text)).toEqual(['양지동 1곳'])
  })

  it('아무것도 남지 않으면 동 표지도 없다', () => {
    expect(build(new Set()).badges.features).toEqual([])
  })

  it('고른 사업만 진하게, 나머지는 55%', () => {
    const picked = build(null, 'c-27001')
    for (const f of picked.points.features) expect(f.properties.alpha).toBe(DIMMED)
    expect(picked.areas.features.filter((f) => f.properties!.alpha === 1).map((f) => f.properties!.projectId)).toEqual(['c-27001'])
    expect([...picked.buildings.values()].some((v) => v.endsWith('-dim'))).toBe(true)
  })

  it('도형이 없는 동 단위 사업을 골라도 다른 도형을 흐리게 하지 않는다', () => {
    expect(build(null, 'c-26018').points.features.every((f) => f.properties.alpha === 1)).toBe(true)
  })
})

describe('placeBadges', () => {
  const badge = { at: [100, 100] as [number, number], width: 70, height: 21 }

  it('걸리는 것이 없으면 제자리', () => {
    expect(placeBadges([badge], { dots: [], rings: [] })).toEqual([[0, 0]])
  })

  it('원과 윤곽을 비켜 옮긴다', () => {
    const [[dx, dy]] = placeBadges([badge], { dots: [[100, 100]], rings: [[[60, 110], [140, 110], [140, 160], [60, 160]]] })
    const outside = Math.hypot(Math.max(Math.abs(dx) - 35, 0), Math.max(Math.abs(dy) - 10.5, 0))
    expect(outside).toBeGreaterThanOrEqual(12)
    expect(100 + dy + 10.5).toBeLessThan(110)
  })
})

describe('overlapping', () => {
  const dot = (id: string, x: number, y: number) => ({ id, x, y })

  it('겹쳐 이어진 점은 가까운 순으로 함께', () => {
    expect(overlapping({ x: 0, y: 0 }, [dot('b', 14, 0), dot('a', 2, 0)], 17)).toEqual(['a', 'b'])
  })

  it('22px 안이어도 서로 떨어져 있으면 가까운 하나', () => {
    expect(overlapping({ x: 0, y: 0 }, [dot('a', -8, 0), dot('b', 18, 0)], 17)).toEqual(['a'])
  })

  it('22px 밖은 고르지 않는다', () => {
    expect(overlapping({ x: 0, y: 0 }, [dot('a', 30, 0)], 17)).toEqual([])
  })
})
