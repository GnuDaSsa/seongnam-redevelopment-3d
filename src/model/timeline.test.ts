import { describe, expect, it } from 'vitest'
import file from '../../public/data/projects.json'
import { offLine, stepOf } from './stage.ts'
import type { Project, ProjectEvent } from './types.ts'

const projects = file.projects as unknown as Project[]

describe('타임라인에서 빠지는 일이 없다', () => {
  it('일마다 변경 접이, 칸의 날짜, 「그 밖의 일」 가운데 하나에 나온다', () => {
    for (const p of projects) {
      const rest = new Set(offLine(p))
      const onStep = p.events.filter((e) => !rest.has(e))
      const plain = onStep.filter((e) => !e.change)
      // 칸 하나가 이름이나 날짜로 보여 주는 일은 하나뿐이다.
      expect(new Set(plain.map((e) => stepOf(e, p.type))).size, p.id).toBe(plain.length)
      for (const e of plain) {
        const step = p.stage.steps.find((s) => s.id === stepOf(e, p.type))
        expect(step?.state === 'current' || step?.state === 'done', p.id).toBe(true)
      }
    }
  })

  it('선도지구 선정·지정이 「그 밖의 일」에 있다', () => {
    const kinds = (id: string) => offLine(projects.find((p) => p.id === id)!).map((e: ProjectEvent) => e.kind)
    for (const id of ['c-14003', 'c-14002', 'c-14001', 'c-13074']) expect(kinds(id)).toEqual(expect.arrayContaining(['lead-district-selected', 'lead-district-designated']))
  })
})
