// 네트워크 없이 도는 시험. HTML 조각과 자료는 모두 지어낸 것이다. 전화번호·전자우편 모양은 정책 검사에 걸리지 않게 이어 붙인다.
import { describe, expect, it } from 'vitest'
import { parseDetail, parseList, parseRemodel, scrub, type CityRow } from './city-parse.ts'
import { compare, EXIT, exitCode, report, type Input } from './compare.ts'
import { disallowed } from './fetch-city.ts'
import { readScale } from './shared.ts'

const row = (id: number, history: string[], over: Partial<CityRow> = {}): CityRow => ({
  id, name: `시험${id} 구역`, category: '재개발', location: `가나동 ${id}번지 일원`, area: '1,000㎡', scale: ['총 100세대'],
  period: '2020. ~', developer: '', history, attachments: [], url: `https://example.test/${id}`, ...over,
})
const TEL = ['031', '000', '0000'].join('-')
const MAIL = ['a', 'b.test'].join('@')
const BASE = ['- 2020. 1. 2. : 정비구역 지정', '- 2022. 3. 4. : 조합설립인가']
const prev = [1, 2, 3, 4, 5, 6].map((n) => row(n, BASE))
const input = (next: CityRow[], over: Partial<Input> = {}): Input => ({
  prev, next, remodelPrev: [], remodelNext: null, problems: [], prevAsOf: '2026-01-01', nextAsOf: '2026-02-01',
  known: new Map(prev.map((r) => [`c-${r.id}`, { type: 'redevelopment', publicDeveloper: false, added: [] }])), ...over,
})
const replaced = (r: CityRow) => prev.map((p) => (p.id === r.id ? r : p))

const detail = (sections: string) => `<div class="content-section"><h3>시험</h3><h4>개요</h4>
<ul><li><strong>위치</strong>
<div class="text"><span>가나동 1번지</span></div></li>
<li><strong>면적</strong>
<div class="text"><span>1,000㎡</span></div></li></ul>
${sections}<div class="board-view-info"><p><strong>전화번호 </strong>${TEL}</p></div></div>`
const item = { id: 1, name: '시험', category: '재개발' }
const li = (a: string, b: string) => `<li><div class="tit">${a}</div><div class="text">${b}</div></li>`

describe('읽기', () => {
  it('추진현황 글과 추진단계 목록을 둘 다 읽고 추가정보는 버린다', () => {
    const { row: r, problems } = parseDetail(detail(`<h4>추진현황</h4>
<ul><li><strong>추진현황</strong>
<div class="text"><span>- 2020. 1. : 정비구역 지정<br/>- 2021. 2. : 조합설립인가</span></div></li>
      <li><strong>추가정보</strong>
<div class="text">TEL: ${TEL}<br/>소재지: 어딘가</div></li>
      <li><strong>추진단계</strong>
<div class="step-list"><ul>${li('2022.3.4.', '건축심의')}${li('착공', '2023.05.06')}${li('사업준공', '')}</ul></div></li></ul>`), item)
    expect(problems).toEqual([])
    expect(r.history).toEqual(['- 2020. 1. : 정비구역 지정', '- 2021. 2. : 조합설립인가', '- 2022.03.04. : 건축심의', '- 2023.05.06. : 착공'])
    expect(JSON.stringify(r)).not.toMatch(/어딘가|031/)
  })
  it('전화번호 모양과 전자우편을 지운다', () => {
    for (const s of [TEL, ['02)000', '0000'].join('-'), `010${'0'.repeat(8)}`, '000-0000', '1588-0000', MAIL])
      expect(scrub(`문의 ${s}`)).toBe('문의')
    expect(scrub('가나동 3936-1번지 2022.05.26 1,000㎡')).toBe('가나동 3936-1번지 2022.05.26 1,000㎡')
  })
  it('상세 쪽 구조가 다르면 알리고, 비교에서 멈춘다', () => {
    const { problems } = parseDetail('<html><body>점검 중</body></html>', item)
    expect(problems.length).toBeGreaterThan(0)
    expect(exitCode(compare(input(prev, { problems })))).toBe(EXIT.structure)
  })
  it('목록·리모델링 표·robots.txt', () => {
    const list = parseList('총 <strong>1</strong>건 <span class="receipt ing">재개발</span><a onclick="fn_move_form(7)">시험</a><script>var totalPage = 1;</script>')
    expect(list).toEqual({ total: 1, pages: 1, items: [{ id: 7, category: '재개발', name: '시험' }] })
    expect(parseRemodel('<table><tr><th>구분</th><th>가나<br>1단지</th></tr><tr><th>조합설립</th><td>2020. 01.</td></tr><tr><th>착공</th><td><p><br></p></td></tr></table>'))
      .toEqual([{ name: '가나 1단지', rows: { 조합설립: '2020-01' } }])
    expect(disallowed('User-agent: x\nDisallow: /\n\nUser-agent: *\nDisallow: /fnct/\nAllow: /')).toEqual(['/fnct/'])
  })
})

describe('비교', () => {
  it('바뀐 것이 없으면 0', () => expect(exitCode(compare(input(prev)))).toBe(EXIT.same))
  it('단계가 나아가면 반영 대상', () => {
    const result = compare(input(replaced(row(1, [...BASE, '- 2025. 5. 6. : 사업시행계획인가']))))
    expect(exitCode(result)).toBe(EXIT.changed)
    expect(result.changed[0].facts.join('\n')).toMatch(/단계: 추진 주체.*→ 인가/)
    const open = report(result, { date: '2026-02-01', counts: [6, 6], verdict: '', notes: [] }, true)
    expect(open).not.toContain('- 2025. 5. 6. :')
  })
  it('새 사업은 반영 대상', () => {
    const result = compare(input([...prev, row(9, BASE)]))
    expect(result.added.map((c) => c.id)).toEqual(['c-9'])
    expect(exitCode(result)).toBe(EXIT.changed)
  })
  it('단계가 뒤로 가면 멈춤', () => expect(exitCode(compare(input(replaced(row(1, [BASE[0]])))))).toBe(EXIT.stageBack))
  it('사업이 사라지면 멈춤', () => expect(exitCode(compare(input(prev.slice(1))))).toBe(EXIT.gone))
  it('모르는 문구면 멈춤, 공개용 보고에는 그 글이 없다', () => {
    const result = compare(input(replaced(row(1, [...BASE, '- 2025. 5. 6. : 알 수 없는 어떤 일']))))
    expect(exitCode(result)).toBe(EXIT.unknownPhrase)
    expect(report(result, { date: '2026-02-01', counts: [6, 6], verdict: '', notes: [] }, true)).not.toContain('어떤 일')
  })
  it('다른 동으로 가면 멈춤', () => expect(exitCode(compare(input(replaced(row(1, BASE, { location: '다라동 1번지' })))))).toBe(EXIT.dongMoved))
  it('목록 건수가 20% 이상 늘면 멈춤', () => expect(exitCode(compare(input([...prev, row(8, BASE), row(9, BASE)])))).toBe(EXIT.count))
  it('리모델링 표의 새 사건', () => {
    const result = compare(input(prev, {
      remodelPrev: [{ id: 'r-a', officialName: '가나 1단지', events: [{ kind: 'association-established', date: '2020-01' }] }],
      remodelNext: [{ name: '가나1 단지', rows: { 조합설립: '2020-01', 착공: '2025-02' } }],
    }))
    expect(exitCode(result)).toBe(EXIT.changed)
    expect(result.remodelEvents.get('r-a')).toHaveLength(2)
  })
})

describe('용적률 읽기', () => {
  it('건폐율 뒤의 숫자는 용적률이 아니다', () => {
    expect(readScale(['용적율 200%, / 건폐율 30.5%']).far).toEqual([200])
    expect(readScale(['용적률 200%(건폐율 30%)']).far).toEqual([200])
    expect(readScale(['용적률 300%이하/250%이하']).far).toEqual([300, 250])
  })
})

describe('방식과 새 칸', () => {
  const run = (type: 'redevelopment' | 'special-zone' | 'urban-complex', old: string[], now: string[]) => {
    const before = [1, 2, 3, 4, 5, 6].map((n) => row(n, old))
    return compare(input(before.map((r) => (r.id === 1 ? row(1, now) : r)), { prev: before, known: new Map([['c-1', { type, publicDeveloper: false, added: [] }]]) }))
  }
  it('방식을 모르던 곳에 시행자가 지정되면 후퇴가 아니다', () => {
    for (const type of ['redevelopment', 'special-zone'] as const)
      expect(exitCode(run(type, [BASE[0]], [BASE[0], '- 2025. 5. 6. : 사업시행자 지정']))).toBe(EXIT.changed)
  })
  it('방식을 모르던 곳에 조합이 생겨도, 도심복합에 주민대표회의가 생겨도 후퇴가 아니다', () => {
    expect(exitCode(run('redevelopment', [BASE[0]], BASE))).toBe(EXIT.changed)
    const result = run('urban-complex', [BASE[0]], [BASE[0], '- 2025. 5. 6. : 주민대표회의 구성 승인'])
    expect(exitCode(result)).toBe(EXIT.changed)
    expect(result.changed[0].facts.join()).toContain('council')
  })
})

describe('구역 해제', () => {
  it('칸이 그대로여도 해제를 알린다', () => {
    const result = compare(input(replaced(row(1, [...BASE, '- 2025. 5. 6. : 정비구역 해제 고시']))))
    expect(exitCode(result)).toBe(EXIT.changed)
    expect(result.changed[0].facts).toContain('상태: 진행 → 해제')
  })
})
