// 시청 도시사업 현황·리모델링 표의 HTML 을 읽는다. 네트워크를 쓰지 않는다.
// 결과에는 data/source/seongnam-city-projects/projects.json 과 같은 칸만 담는다.
export const CITY_URL = 'https://www.seongnam.go.kr/ct-pm11030403'
export const REMODEL_URL = 'https://www.seongnam.go.kr/ct-cn050103'

export interface CityRow {
  id: number; name: string; category: string; location: string; area: string
  scale: string[]; period: string; developer: string; history: string[]; attachments: string[]; url: string
}
/** 리모델링 표의 한 열(단지). rows 는 행 이름 → 'YYYY-MM' */
export interface RemodelRow { name: string; rows: Record<string, string> }

const ENTITY: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', middot: '·', bull: '•', hellip: '…', times: '×',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', rarr: '→', larr: '←', sim: '∼', ndash: '–', mdash: '—', sup2: '²',
}
const unescapeHtml = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (all, e: string) =>
  e[0] === '#' ? String.fromCodePoint(Number(e[1].toLowerCase() === 'x' ? `0${e.slice(1)}` : e.slice(1))) : ENTITY[e] ?? all)

const strip = (html: string) => html.replace(/<script.*?<\/script>|<style.*?<\/style>|<!--.*?-->/gs, '')

/** 태그를 지우고 줄로 나눈 글 */
export function textLines(html: string): string[] {
  const text = unescapeHtml(html.replace(/<br\s*\/?>|<\/p>|<\/li>|<\/div>|<\/dd>/g, '\n').replace(/<[^>]+>/g, ''))
  return text.replace(/[\u00a0]/g, ' ').replace(/\uFEFF/g, '').replace(/[ \t\r]+/g, ' ').split('\n').map((l) => l.trim()).filter(Boolean)
}

const PHONE = /(?<![\d.])(?:\(?0\d{1,2}\)?[-.) ]{0,2}\d{3,4}[-. ]\d{4}|01[016789]\d{7,8}|\d{2,4}-\d{3,4}-\d{4}|1[5-9]\d{2}-\d{4}|\d{3}-\d{4})(?!\d)/g
/** 전화번호 모양과 전자우편 주소를 지운다. */
export const scrub = (s: string) => s.replace(PHONE, '').replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '').trim()

export interface ListPage { total: number; pages: number; items: { id: number; name: string; category: string }[] }

export function parseList(html: string): ListPage {
  const total = /총\s*<strong>\s*([\d,]+)/.exec(html)?.[1]
  const pages = /totalPage\s*=\s*(\d+)/.exec(html)?.[1]
  const items = [...strip(html).matchAll(/<span class="receipt[^"]*">([^<]*)<\/span>[\s\S]*?fn_move_form\((\d+)\)[^>]*>([\s\S]*?)<\/a>/g)]
    .map((m) => ({ id: Number(m[2]), category: textLines(m[1]).join(' '), name: scrub(unescapeHtml(m[3].replace(/<[^>]+>/g, '')).replace(/[\t\r\n]+/g, ' ')) }))
  if (!total || !pages || !items.length) throw new Error('목록 쪽의 구조가 다릅니다')
  return { total: Number(total.replace(/,/g, '')), pages: Number(pages), items }
}

const STEP_DATE = /^(\d{4})\s*\.\s*(\d{1,2})(?:\s*\.\s*(\d{1,2}))?\s*\.?$/

/** 「추진단계」 목록. 날짜와 이름의 순서는 쪽마다 다르다. 날짜 없는 항목은 사건이 아니다. */
function stepHistory(list: string): { lines: string[]; broken: boolean } {
  const lines: string[] = []
  let broken = false
  for (const [, item] of list.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)) {
    const parts = textLines(item)
    const at = parts.findIndex((p) => STEP_DATE.test(p))
    if (at < 0) {
      // 날짜처럼 보이는 글이 있는데 읽지 못하면 모양이 바뀐 것이다.
      if (parts.some((p) => /\d{4}\s*[.\-/년]/.test(p))) broken = true
      continue
    }
    const [, y, m, d] = STEP_DATE.exec(parts[at])!
    const name = scrub(parts.filter((_, i) => i !== at).join(' '))
    if (!name) broken = true
    else lines.push(`- ${y}.${m.padStart(2, '0')}.${d ? `${d.padStart(2, '0')}.` : ''} : ${name}`)
  }
  return { lines, broken }
}

const KEYS = ['개요', '위치', '면적', '규모', '사업기간', '시행자', '추진현황', '추가정보', '추진단계', '부가정보']

/** 상세 쪽. 구조가 다르면 problems 에 적고 읽은 만큼 돌려준다. 「추가정보」는 버린다. */
export function parseDetail(html: string, item: { id: number; name: string; category: string }): { row: CityRow; problems: string[] } {
  const problems: string[] = []
  const page = strip(html)
  const start = page.indexOf('class="content-section"')
  const end = page.indexOf('board-view-info', start)
  if (start < 0 || end < 0) problems.push('본문 구역을 찾지 못함')
  let body = start < 0 ? '' : page.slice(page.indexOf('>', start) + 1, end < 0 ? undefined : page.lastIndexOf('<', end))

  const steps: string[] = []
  body = body.replace(/<div class="step-list">\s*<ul[^>]*>([\s\S]*?)<\/ul>/g, (_, list: string) => {
    const found = stepHistory(list)
    steps.push(...found.lines)
    if (found.broken) problems.push('추진단계 목록의 모양이 다름')
    return ''
  })
  if (body.includes('step-list')) problems.push('추진단계 목록의 모양이 다름')

  const sections = new Map<string, string[]>()
  let current = ''
  for (const line of textLines(body)) {
    if (KEYS.includes(line)) {
      current = line
      if (!sections.has(line)) sections.set(line, [])
    } else if (current) sections.get(current)!.push(line)
  }
  const get = (key: string) => (sections.get(key) ?? []).map(scrub).filter(Boolean)
  const joined = (key: string) => get(key).join(' / ')
  if (start >= 0 && !(sections.has('위치') && sections.has('면적'))) problems.push('위치·면적 칸이 없음')

  return {
    row: {
      id: item.id,
      name: item.name,
      category: item.category,
      location: joined('위치'),
      area: joined('면적'),
      scale: get('규모'),
      period: joined('사업기간'),
      developer: joined('시행자').split(' /')[0].trim(),
      history: [...get('추진현황'), ...steps],
      attachments: get('부가정보').filter((l) => /\[\w+, [\d.]+ \wB\]/.test(l)),
      url: `${CITY_URL}/${item.id}`,
    },
    problems,
  }
}

/** 리모델링 지원 표: 첫 줄은 단지, 나머지는 절차 */
export function parseRemodel(html: string): RemodelRow[] {
  const table = [...strip(html).matchAll(/<table[\s\S]*?<\/table>/g)].map((m) => m[0]).find((t) => /조합설립\s*<\/th>/.test(t) && /착공\s*<\/th>/.test(t))
  if (!table) throw new Error('리모델링 표를 찾지 못했습니다')
  const rows = [...table.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => [...m[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => textLines(c[1]).join(' ')))
  const [head, ...rest] = rows
  return head.slice(1).map((name, i) => ({
    name,
    rows: Object.fromEntries(rest.flatMap((row) => {
      if (row.length !== head.length) throw new Error('리모델링 표의 칸 수가 다릅니다')
      const cell = row[i + 1]
      if (!cell) return []
      const found = /^(\d{4})\s*\.\s*(\d{1,2})\s*\./.exec(cell)
      if (!found) throw new Error('리모델링 표의 날짜 모양이 다릅니다')
      return [[row[0].replace(/\s+/g, ''), `${found[1]}-${found[2].padStart(2, '0')}`]]
    })),
  }))
}
