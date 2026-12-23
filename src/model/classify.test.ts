import { describe, expect, it } from 'vitest'
import { classifyHistory, kindOf, kindsOf, readLine } from './classify.ts'
import type { EventKind } from './types.ts'

// 입력 글은 docs/DATA_MODEL.md 5.3 표의 짧은 변형이다.
const VARIANTS: [EventKind, string[]][] = [
  ['transfer-notice', ['이전고시']],
  ['general-sale', ['일반분양', '입주자모집공고']],
  ['move-in', ['주민 입주', '최초입주']],
  ['pre-completion-use', ['준공인가 전 사용허가']],
  ['demolition-reported', ['해체공사 착공신고']],
  ['partial-completion', ['부분 준공', '단지내 토목 공사완료']],
  ['completion-approved', ['준공인가', '공사완료 고시', '사업 준공']],
  ['quality-check', ['품질점검 1차']],
  ['demolition-completed', ['철거 완료']],
  ['demolition-started', ['철거착수']],
  ['demolition-permitted', ['기존 건축물 해체 허가']],
  ['diagnosis-started', ['안전진단 용역 착수']],
  ['other', ['실시설계 용역 착수', '주민협의체 워크숍 개최']],
  ['construction-started', ['본공사착공', '착공신고 수리']],
  ['relocation-completed', ['주민 이주 완료', '이주완료']],
  ['relocation-started', ['주민이주 개시', '이주개시']],
  ['management-plan-approved', ['관리처분계획 인가', '관리처분계획(변경)인가 고시']],
  ['project-plan-approved', ['사업시행계획인가', '사업시행(변경) 인가', '사업시행계획(경미한 변경)신고']],
  ['contractor-terminated', ['시공사 계약 해지']],
  ['contractor-selected', ['시공자 선정', '시공사 선전']],
  ['promotion-committee-approved', ['조합설립추진위원회 구성 승인', '추진위원회 구성 승인']],
  ['association-established', ['조합설립 인가', '조합 설립']],
  ['residents-council-approved', ['주민대표회의 구성 승인', '주민대표회의 승인']],
  ['developer-agreement', ['공동시행 협약체결', '업무협약']],
  ['developer-designated', ['사업시행자 지정', '사업시행자(LH공사) 지정 고시']],
  ['lead-district-selected', ['선도지구 선정']],
  ['lead-district-designated', ['선도지구 지정 고시', '선도지구 지정']],
  ['area-plan-approved', ['소규모주택정비 관리계획 승인·고시', '관리계획 변경 고시']],
  ['candidate-selected', ['재개발사업 후보지 선정 및 통보(※성남시→입안요청자)', '선도사업 후보지 선정']],
  ['plan-requested', ['정비계획 입안요청', '정비구역지정 입안 신청']],
  ['public-review', ['주민 설명회 및 주민공람', '시의회 의견청취']],
  ['zone-designated', ['정비구역 지정 고시', '특별정비계획 결정 및 특별정비구역 지정', '도심 공공주택 복합지구 지정']],
  ['diagnosis-requested', ['안전진단요청서 제출', '현지조사 의뢰']],
  ['preliminary-survey', ['현지조사(결과: 안전진단 필요)', '현지조사 실시(결과: "안전진단 실시")']],
  ['safety-diagnosis', ['안전진단 (D등급 "조건부 재건축")', '안전진단 용역 준공 (결과: 재건축)']],
  ['committee-review', ['건축심의', '경관 심의']],
  ['rights-base-date', ['권리의 산정 기준일 고시']],
  ['basic-plan', ['도시·주거환경정비기본계획 고시', '정비예정구역 지정', '생활권계획 대상구역 포함']],
]

describe('분류', () => {
  it.each(VARIANTS)('%s', (kind, texts) => {
    for (const text of texts) expect(kindOf(text), text).toBe(kind)
  })

  it('순서가 결과를 바꾼다', () => {
    expect(kindOf('조합설립추진위원회 승인')).toBe('promotion-committee-approved')
    expect(kindOf('안전진단 용역 착수')).not.toBe('construction-started')
    expect(kindOf('부분 준공인가')).toBe('partial-completion')
    expect(kindOf('입주자모집공고')).toBe('general-sale')
  })

  it('두 사건인 줄', () => {
    expect(kindsOf('사업시행인가 및 관리처분인가')).toEqual(['project-plan-approved', 'management-plan-approved'])
    expect(kindsOf('정비계획 변경 및 사업시행 인가 고시')).toEqual(['zone-designated', 'project-plan-approved'])
    expect(kindsOf('공람, 의견청취')).toEqual(['public-review'])
    expect(kindsOf('공람, 위원회 심의')).toEqual(['public-review', 'committee-review'])
  })
})

describe('날짜', () => {
  it.each([
    ['2024. 8. 19.:', '2024-08-19', 'day', undefined],
    ['- 2025. 12. 29 :', '2025-12-29', 'day', undefined],
    ['2012.01. :', '2012-01', 'month', undefined],
    ['2022.08.31. ~ 09.30.:', '2022-08-31', 'day', '2022-09-30'],
    ['2009.07.~10.04. :', '2009-07', 'month', '2009-10-04'],
    ['2014. 03. ~ 12. :', '2014-03', 'month', '2014-12'],
    ['-2014.06.19.~08.14. :', '2014-06-19', 'day', '2014-08-14'],
    ['· 2016. ~ :', '2016', 'year', undefined],
  ])('%s', (head, value, precision, end) => {
    const line = readLine(`${head} 착공`)!
    expect(line.date).toEqual({ value, precision })
    expect(line.endDate?.value).toBe(end)
    expect(line.text).toBe('착공')
  })

  it('끝이 열린 기간, 쌍점 없는 줄, 사건 아닌 줄', () => {
    expect(readLine('2016. ~ : 착공')!.ongoing).toBe(true)
    expect(readLine('2022. 1. 6. 착공')!.date.value).toBe('2022-01-06')
    expect(readLine('[추진경위]')).toBeNull()
    expect(readLine('안전진단 완료')).toBeNull()
  })
})

describe('이력 전체', () => {
  it('겹치는 사건은 하나, 날짜순, 기준일 뒤는 예정', () => {
    const { events, stats } = classifyHistory(['2030.01.01. : 착공', '2020.01.01. : 착공', '2020.01.01. : 착공', '[추진경위]'], '2026-12-23')
    expect(stats).toEqual({ lines: 4, skipped: 1, split: 0, deduped: 1, events: 2 })
    expect(events.map((e) => [e.date!.value, e.planned])).toEqual([['2020-01-01', undefined], ['2030-01-01', true]])
  })

  it('덧붙이는 값', () => {
    const [e] = classifyHistory(['2020.01. : 사업시행계획(경미한 변경)인가'], '2026-12-23').events
    expect(e.change).toBe('minor')
    const [r] = classifyHistory(['2020.01. : 안전진단 (결과: C등급 "유지보수")'], '2026-12-23').events
    expect(r.result).toBe('maintain')
  })
})

describe('해제·취소', () => {
  it.each([
    ['정비구역 해제 고시', 'zone-cancelled'], ['정비구역 지정 해제', 'zone-cancelled'], ['특별정비구역 해제', 'zone-cancelled'],
    ['정비구역 지정 해제 및 지형도면 고시', 'zone-cancelled'], ['도심 공공주택 복합지구 지정 해제(국토교통부)', 'zone-cancelled'],
    ['사업시행자 지정 취소 고시', 'designation-cancelled'], ['시행자 지정 취소', 'designation-cancelled'], ['사업시행자(LH공사) 지정 취소', 'designation-cancelled'],
    ['시공사 계약 해지', 'contractor-terminated'],
  ])('%s', (text, kind) => expect(kindsOf(text)).toEqual([kind]))

  it.each([
    '조합설립인가 취소', '추진위원회 승인 취소', '사업시행계획인가 실효', '정비구역 일부 해제', '정비예정구역 해제', '정비구역 해제 신청 반려',
    '정비구역 해제 요청', '정비구역 해제 주민공람', '정비구역 지정 취소', '시공자 선정 취소', '조합설립 인가 무효 판결', '사업시행인가 신청 반려',
    '정비계획 입안요청 철회', '도시계획위원회 심의 부결', '심의 미통과', '조합설립인가 효력 정지', '관리처분계획인가 보류', '시공사 계약 해지 취소',
  ])('%s 는 모르는 문구', (text) => expect(kindsOf(text)).toEqual(['other']))

  it('「지정지역」의 글자는 정지가 아니다', () => expect(kindOf('택지개발 예정지구 지정')).toBe('other'))
})
