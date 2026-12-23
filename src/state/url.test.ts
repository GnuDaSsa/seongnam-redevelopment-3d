import { describe, expect, it } from 'vitest'
import { NO_FILTERS } from './filters.ts'
import { INITIAL_UI } from './ui.ts'
import { fromHash, level, toHash } from './url.ts'

describe('주소에 싣는 화면', () => {
  it('첫 화면은 # 이 없다', () => expect(toHash(INITIAL_UI)).toBe(''))

  it('적은 대로 다시 읽는다', () => {
    const ui = { ...INITIAL_UI, selectedId: 'c-27003', sort: 'name' as const, filters: { ...NO_FILTERS, types: ['redevelopment' as const], gus: ['중원구' as const], includeCompleted: false, differs: true, lens: { type: 'reconstruction' as const, step: 'relocation' as const } } }
    expect(toHash(fromHash(toHash(ui)))).toBe(toHash(ui))
    expect(fromHash(toHash(ui)).filters).toEqual(ui.filters)
  })

  it('검색어는 주소에 싣지 않는다', () => {
    expect(toHash({ ...INITIAL_UI, filters: { ...NO_FILTERS, query: '상대원' } })).toBe('')
    expect(fromHash('#q=상대원').filters.query).toBe('')
  })

  it('걸러 보기의 시행 방식도 싣고, 방식이 없는 옛 주소도 연다', () => {
    const lens = { type: 'redevelopment' as const, step: 'zone' as const, track: 'public' as const }
    const ui = { ...INITIAL_UI, track: 'public' as const, filters: { ...NO_FILTERS, lens } }
    expect(fromHash(toHash(ui)).filters.lens).toEqual(lens)
    expect(fromHash(toHash(ui)).track).toBe('public')
    expect(fromHash('#lens=redevelopment:zone').filters.lens).toEqual({ type: 'redevelopment', step: 'zone' })
  })

  it('모르는 값은 버린다', () => {
    const read = fromHash('#type=x,reconstruction&phase=zz&gu=서울&lens=aa:bb&proc=constructor&tab=q')
    expect(read.filters).toEqual({ ...NO_FILTERS, types: ['reconstruction'] })
    expect(read.procedure).toBe(INITIAL_UI.procedure)
    expect(read.tab).toBe('projects')
  })

  it('검색어는 뒤로 가기의 걸음이 아니고 사업을 고르면 걸음이다', () => {
    expect(level({ ...INITIAL_UI, filters: { ...NO_FILTERS, query: '가' } })).toBe(level(INITIAL_UI))
    expect(level({ ...INITIAL_UI, selectedId: 'c-27001' })).not.toBe(level(INITIAL_UI))
  })
})
