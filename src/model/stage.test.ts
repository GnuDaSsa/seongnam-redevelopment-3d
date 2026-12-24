import { describe, expect, it } from 'vitest'
import { assertTrackKnown, stageConflict, stageOf } from './stage.ts'
import type { EventKind, ProjectEvent } from './types.ts'

const ev = (kind: EventKind, value: string, more: Partial<ProjectEvent> = {}): ProjectEvent => ({ kind, date: { value, precision: 'day' }, source: 'C', grade: 'page', ...more })
const AS_OF = '2026-12-23'
const state = (s: ReturnType<typeof stageOf>, id: string) => s.steps.find((x) => x.id === id)?.state

describe('현재 단계', () => {
  it('날짜가 늦은 일이 아니라 가장 멀리 간 칸', () => {
    const s = stageOf('redevelopment', [ev('promotion-committee-approved', '2025-01-01'), ev('zone-designated', '2026-08-31')], AS_OF)
    expect(s.step).toBe('committee')
    expect(s.latest?.kind).toBe('zone-designated')
    expect(state(s, 'plan')).toBe('no-record')
    expect(state(s, 'zone')).toBe('done')
    expect(state(s, 'association')).toBe('next')
  })

  it('변경 고시와 예정일은 단계를 올리지 않는다', () => {
    const s = stageOf('reconstruction', [
      ev('zone-designated', '2020-01-01'),
      ev('project-plan-approved', '2021-01-01', { change: 'major' }),
      ev('construction-started', '2027-01-01'),
      ev('completion-approved', '2025-01-01', { planned: true }),
    ], AS_OF)
    expect(s.step).toBe('zone')
    expect(s.steps.find((x) => x.id === 'project-plan')?.changes).toBe(1)
  })

  it('유지보수 결과는 진단 칸에 닿지 않는다', () => {
    const s = stageOf('reconstruction', [ev('safety-diagnosis', '2022-01-01', { result: 'maintain' })], AS_OF)
    expect(s.step).toBeNull()
    expect(s.diagnosis).toBe('maintain')
  })

  it('사건이 없으면 단계 자료 없음', () => {
    const s = stageOf('street-housing', [], AS_OF)
    expect([s.step, s.phase, s.status]).toEqual([null, null, 'unknown'])
    expect(s.steps.every((x) => x.state === 'no-record')).toBe(true)
  })

  it('부분 준공은 착공에 머문다', () => {
    const s = stageOf('reconstruction', [ev('construction-started', '2020-01-01'), ev('partial-completion', '2024-01-01')], AS_OF)
    expect(s.step).toBe('construction')
    expect(s.status).toBe('active')
  })

  it('방식에 없는 칸의 사건은 무시한다', () => {
    const s = stageOf('redevelopment', [ev('developer-designated', '2020-01-01'), ev('association-established', '2021-01-01')], AS_OF)
    expect(s.track).toBe('public')
    expect(s.step).toBe('developer')
  })

  it('기본계획 칸의 날짜는 변경 고시라도 기본계획 사건, 입안 요청은 칸 밖', () => {
    const s = stageOf('redevelopment', [ev('basic-plan', '2024-08-19', { change: 'major' }), ev('plan-requested', '2024-12-02'), ev('promotion-committee-approved', '2025-01-01')], AS_OF)
    expect(s.steps.find((x) => x.id === 'plan')).toMatchObject({ state: 'done', date: { value: '2024-08-19' }, changes: 1 })
    expect(stageOf('redevelopment', [ev('plan-requested', '2024-12-02')], AS_OF).step).toBeNull()
  })

  it('가로주택의 관리처분은 사업시행 칸', () => {
    expect(stageOf('street-housing', [ev('management-plan-approved', '2020-01-01')], AS_OF).step).toBe('project-plan')
  })
})

describe('주민대표회의와 시행 방식', () => {
  it('공공 재개발의 시행자 칸 날짜는 지정일', () => {
    const s = stageOf('redevelopment', [ev('zone-designated', '2020-01-01'), ev('residents-council-approved', '2021-01-01'), ev('developer-designated', '2024-04-29')], AS_OF)
    expect(s.steps.find((x) => x.id === 'developer')?.date?.value).toBe('2024-04-29')
    expect(s.steps.some((x) => x.id === 'council')).toBe(false)
  })

  it('재개발에 주민대표회의만 있으면 구역 지정에 머물고 방식을 모른다', () => {
    const s = stageOf('redevelopment', [ev('zone-designated', '2020-01-01'), ev('residents-council-approved', '2021-01-01')], AS_OF)
    expect([s.step, s.track]).toEqual(['zone', 'undecided'])
  })

  it('도심복합은 주민대표회의 칸', () => {
    const s = stageOf('urban-complex', [ev('zone-designated', '2024-01-01'), ev('residents-council-approved', '2026-01-01')], AS_OF)
    expect([s.step, s.phase]).toEqual(['council', 'body'])
  })

  it('특별정비에 심의만 있으면 방식을 모르고 칸은 둘', () => {
    const s = stageOf('special-zone', [ev('committee-review', '2026-01-01')], AS_OF)
    expect(s.track).toBe('undecided')
    expect(s.steps.map((x) => x.id)).toEqual(['plan', 'zone'])
  })

  it('특별정비의 조합 방식에는 시행자 칸이 없다', () => {
    const s = stageOf('special-zone', [ev('association-established', '2026-01-01')], AS_OF)
    expect(s.track).toBe('association')
    expect(s.steps.map((x) => x.id)).toContain('association')
    expect(s.steps.map((x) => x.id)).not.toContain('developer')
  })

  it('방식을 모르는데 인가 뒤 사건이 있으면 멈춘다', () => {
    const events = [ev('project-plan-approved', '2026-01-01')]
    expect(() => assertTrackKnown('x', 'special-zone', stageOf('special-zone', events, AS_OF).track, events)).toThrow('방식을 모르는데')
    expect(() => assertTrackKnown('x', 'special-zone', 'undecided', [ev('zone-designated', '2026-01-01')])).not.toThrow()
  })
})

describe('해제·취소 뒤의 단계', () => {
  const base = [ev('zone-designated', '2020-01-01'), ev('developer-designated', '2021-01-01')]
  it('시행자 지정 취소: 앞의 지정은 근거가 아니고 멈춤도 아니다', () => {
    const s = stageOf('redevelopment', [...base, ev('designation-cancelled', '2022-01-01')], AS_OF)
    expect([s.step, s.track, s.status]).toEqual(['zone', 'undecided', 'active'])
  })
  it('취소 뒤 재지정', () => {
    const s = stageOf('redevelopment', [...base, ev('designation-cancelled', '2022-01-01'), ev('developer-designated', '2023-01-01')], AS_OF)
    expect(s.step).toBe('developer')
    expect(s.steps.find((x) => x.id === 'developer')?.date?.value).toBe('2023-01-01')
  })
  it('구역 해제는 멈춤, 재지정하면 다시 진행', () => {
    const cancelled = [ev('zone-designated', '2020-01-01'), ev('zone-cancelled', '2022-01-01')]
    expect(stageOf('redevelopment', cancelled, AS_OF).status).toBe('halted')
    expect(stageOf('redevelopment', [...cancelled, ev('zone-designated', '2023-01-01')], AS_OF).status).toBe('active')
  })
  it('공공·신탁 방식 재건축에는 시행자 칸이 있다', () => {
    const s = stageOf('reconstruction', [ev('zone-designated', '2020-01-01'), ev('developer-designated', '2021-01-01')], AS_OF)
    expect([s.track, s.step]).toEqual(['public', 'developer'])
    expect(s.steps.map((x) => x.id)).toEqual(['plan', 'diagnosis', 'zone', 'developer', 'project-plan', 'management-plan', 'relocation', 'construction', 'completion', 'transfer'])
  })
})

describe('예정 사건, 해제 뒤, 충돌의 글', () => {
  it('예정이거나 기준일 뒤의 사건은 방식을 정하지 않는다', () => {
    for (const more of [ev('developer-designated', '2026-01-01', { planned: true }), ev('developer-designated', '2027-01-01'), ev('association-established', '2027-01-01')]) {
      const s = stageOf('special-zone', [more], AS_OF)
      expect([s.track, s.step]).toEqual(['undecided', null])
    }
  })
  it('해제는 변경 고시나 시행자 지정으로 풀리지 않는다', () => {
    const cancelled = [ev('zone-designated', '2020-01-01'), ev('zone-cancelled', '2022-01-01')]
    for (const more of [ev('zone-designated', '2023-01-01', { change: 'major' }), ev('zone-designated', '2023-01-01', { change: 'correction' }), ev('developer-designated', '2023-01-01'), ev('zone-designated', '2023-01-01', { planned: true })])
      expect(stageOf('redevelopment', [...cancelled, more], AS_OF).status).toBe('halted')
    expect(stageOf('management-area', [ev('area-plan-approved', '2020-01-01'), ev('zone-cancelled', '2021-01-01'), ev('area-plan-approved', '2022-01-01')], AS_OF).status).toBe('active')
  })
  it('가로주택·소규모의 지정 시행에는 시행자 칸', () => {
    for (const type of ['street-housing', 'small-scale'] as const) {
      const s = stageOf(type, [ev('developer-designated', '2020-01-01')], AS_OF)
      expect([s.track, s.step]).toEqual(['public', 'developer'])
      expect(s.steps.map((x) => x.id)).not.toContain('association')
    }
  })
  it('단계 충돌에는 우리말 단계 이름을 적는다', () => {
    const c = stageConflict('body', '2026-01-01', [{ source: 'M', asOf: '2026-05-18', text: '사업시행인가' }])
    expect(c.values[0].text).toBe('추진 주체 구성')
    expect(c.values.map((v) => v.text).join()).not.toMatch(/[a-z]/)
  })
})
