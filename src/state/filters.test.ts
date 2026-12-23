import { eventDay } from '../model/classify.ts'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { PolicyLink, ProjectFile } from '../model/types.ts'
import { countText, filterProjects, inDong, NO_FILTERS, sortProjects, staleSince } from './filters.ts'
import { INITIAL_UI, reduce } from './ui.ts'

const read = <T>(name: string) => JSON.parse(readFileSync(new URL(`../../public/data/${name}`, import.meta.url), 'utf8')) as T
const file = read<ProjectFile>('projects.json')
const { links } = read<{ links: PolicyLink[] }>('policies.json')
const all = file.projects
const by = (id: string) => all.find((p) => p.id === id)!
const names = (list: typeof all) => list.map((p) => p.name).sort()

describe('걸러 보기', () => {
  it('재건축 + 이주·공사는 2곳', () => {
    const hit = filterProjects(all, { ...NO_FILTERS, types: ['reconstruction'], phases: ['works'] }, links)
    expect(names(hit)).toEqual(['성지·궁전', '은행주공'])
    expect(countText(hit.length, all.length)).toBe('70곳 가운데 2곳')
    expect(countText(all.length, all.length)).toBe('70곳')
  })

  it('생활권계획 정비사업 관련 사업은 6곳', () => {
    expect(filterProjects(all, { ...NO_FILTERS, lens: { policyId: 'program-life-zone' } }, links)).toHaveLength(6)
  })

  it('유형과 칸으로 거르면 현재 칸이 같은 사업만 남는다', () => {
    const hit = filterProjects(all, { ...NO_FILTERS, lens: { type: 'reconstruction', step: 'relocation' } }, links)
    expect(hit.length).toBeGreaterThan(0)
    expect(hit.every((p) => p.type === 'reconstruction' && p.stage.step === 'relocation')).toBe(true)
  })

  it('검색은 띄어쓰기를 무시하고, 완료 제외와 동 좁히기가 된다', () => {
    expect(names(filterProjects(all, { ...NO_FILTERS, query: '은행 주공' }, links))).toContain('은행주공')
    expect(filterProjects(all, { ...NO_FILTERS, includeCompleted: false }, links)).toHaveLength(all.length - 9)
    expect(inDong(all, '중앙동').map((p) => p.id)).toEqual(['c-26018'])
  })

  it('구 이름과 주소 글로도 찾고, 값이 다른 사업만 거른다', () => {
    const inGu = (gu: string) => all.filter((p) => p.location.gu === gu).length
    expect(filterProjects(all, { ...NO_FILTERS, query: '분당' }, links).length).toBeGreaterThanOrEqual(inGu('분당구'))
    expect(filterProjects(all, { ...NO_FILTERS, query: '중원구' }, links)).toHaveLength(inGu('중원구'))
    expect(filterProjects(all, { ...NO_FILTERS, query: '희망로353번길' }, links).map((p) => p.id)).toContain('c-27003')
    expect(filterProjects(all, { ...NO_FILTERS, differs: true }, links)).toHaveLength(all.filter((p) => p.conflicts.length).length)
  })

  it('시행 방식을 고른 걸러 보기는 그 방식만 센다', () => {
    const zone = (track?: 'association' | 'public') => filterProjects(all, { ...NO_FILTERS, lens: { type: 'redevelopment', step: 'developer', track } }, links)
    expect(zone('association')).toHaveLength(0)
    expect(zone('public')).toHaveLength(zone().length)
  })

  it('최근 일 순은 늦은 날짜가 먼저, 동률은 이름순', () => {
    const sorted = sortProjects(all, 'recent')
    const days = sorted.map((p) => (p.stage.latest ? eventDay(p.stage.latest) : ''))
    expect(days).toEqual([...days].sort().reverse())
    expect(sortProjects(all, 'name')).toHaveLength(all.length)
  })

  it('3년 넘게 기록이 없는 진행 중 사업', () => {
    expect(staleSince(by('c-27003'), file.asOf)).toBe('2022-07-29')
    expect(staleSince(by('c-27001'), file.asOf)).toBeNull()
  })
})

describe('화면 상태', () => {
  it('제도에서 넘어오면 다른 필터를 비우고 사업 탭을 연다', () => {
    const ui = reduce({ ...INITIAL_UI, tab: 'policies', filters: { ...NO_FILTERS, gus: ['분당구'] } }, { do: 'lens', lens: { policyId: 'program-life-zone' } })
    expect(ui.tab).toBe('projects')
    expect(ui.filters.gus).toEqual([])
    expect(ui.filters.lens).toEqual({ policyId: 'program-life-zone' })
  })
})
