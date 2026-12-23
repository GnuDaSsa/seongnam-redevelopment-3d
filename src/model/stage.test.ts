import { describe, expect, it } from 'vitest'
import { stageOf } from './stage.ts'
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
    const s = stageOf('redevelopment', [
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
    const s = stageOf('redevelopment', [ev('construction-started', '2020-01-01'), ev('partial-completion', '2024-01-01')], AS_OF)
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
