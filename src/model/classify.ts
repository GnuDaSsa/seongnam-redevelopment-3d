// 시청 이력 줄 → 사건. docs/DATA_MODEL.md 5절. 입력 문장은 분류에만 쓰고 결과에 남기지 않는다.
import type { DateValue, DiagnosisResult, EventKind, ProjectEvent } from './types.ts'

export interface LineDate { date: DateValue; endDate?: DateValue; ongoing?: true; text: string }

const pad = (n: string) => n.padStart(2, '0')
const make = (y: string, m?: string, d?: string): DateValue =>
  d && m ? { value: `${y}-${pad(m)}-${pad(d)}`, precision: 'day' }
    : m ? { value: `${y}-${pad(m)}`, precision: 'month' }
      : { value: y, precision: 'year' }

/** 5.1: 줄 머리의 날짜를 읽는다. 연도로 시작하지 않으면 사건이 아니다(null). */
export function readLine(raw: string): LineDate | null {
  let s = raw.replace(/^[-·\s]+/, '')
  const head = /^(\d{4})\s*\.\s*(?:(\d{1,2})\s*\.\s*(?:(\d{1,2})(?:\s*\.|(?=\s*[:~])))?)?/.exec(s)
  if (!head) return null
  const [, y, m, d] = head
  const out: LineDate = { date: make(y, m, d), text: '' }
  s = s.slice(head[0].length).replace(/^\s+/, '')
  if (s.startsWith('~')) {
    s = s.slice(1).replace(/^\s+/, '')
    const [all, endYear, a, b] = /^(?:(\d{4})\s*\.\s*)?(?:(\d{1,2})\s*\.?\s*(?:(\d{1,2})\s*\.?)?)?/.exec(s)!
    if (!endYear && !a) out.ongoing = true
    // 뒤쪽에 없는 연·월은 앞에서 물려받는다.
    else if (b) out.endDate = make(endYear ?? y, a, b)
    else if (a && !endYear && d) out.endDate = make(y, m, a)
    else out.endDate = make(endYear ?? y, a)
    s = s.slice(all.length)
  }
  out.text = s.replace(/^\s*:?\s*/, '').trim()
  return out
}

/** 5.3 의 순서. 위에서부터 처음 맞는 것. 순서가 결과를 바꾼다. [찾는 글, 사건, 띄어쓰기 무시] */
const RULES: readonly (readonly [RegExp, EventKind, boolean?])[] = [
  [/이전고시/, 'transfer-notice'],
  [/일반분양|입주자모집공고/, 'general-sale'],
  [/입주/, 'move-in'],
  [/준공인가\s*전\s*사용허가/, 'pre-completion-use'],
  [/부분\s*준공|부분\s*공사완료|건축\s*공사완료|단지내.*공사완료/, 'partial-completion'],
  [/준공인가|공사완료\s*고시|공사\s*준공|사업\s*준공/, 'completion-approved'],
  [/품질점검/, 'quality-check'],
  [/철거\s*완료/, 'demolition-completed'],
  [/해체공사\s*착공\s*신고/, 'demolition-reported'],
  [/철거\s*착수|해체공사\s*착공/, 'demolition-started'],
  [/해체\s*허가/, 'demolition-permitted'],
  [/안전진단\s*용역\s*착수/, 'diagnosis-started'],
  [/용역\s*착수/, 'other'],
  [/착공/, 'construction-started'],
  [/이주완료/, 'relocation-completed', true],
  [/이주개시/, 'relocation-started', true],
  [/관리처분/, 'management-plan-approved'],
  [/사업\s*시행\s*(계획)?\s*(\([^)]*\))?\s*(인가|신고)/, 'project-plan-approved'],
  [/시공[자사].*계약\s*해지/, 'contractor-terminated'],
  [/시공[자사].*(선정|선전)/, 'contractor-selected'],
  [/추진위원회/, 'promotion-committee-approved', true],
  [/조합설립/, 'association-established', true],
  [/주민대표회의/, 'residents-council-approved'],
  [/협약/, 'developer-agreement'],
  [/사업시행자.*지정/, 'developer-designated'],
  [/선도지구\s*선정/, 'lead-district-selected'],
  [/선도지구\s*지정/, 'lead-district-designated'],
  [/관리계획/, 'area-plan-approved'],
  [/후보지\s*선정/, 'candidate-selected'],
  [/입안요청|입안신청/, 'plan-requested', true],
  [/공람|주민설명회|의견청취/, 'public-review', true],
  [/정비구역|특별정비구역|복합지구\s*지정|정비계획/, 'zone-designated'],
  [/안전진단요청서|현지조사의뢰/, 'diagnosis-requested', true],
  [/현지조사/, 'preliminary-survey'],
  [/안전진단\s*기준」/, 'other'],
  [/안전진단/, 'safety-diagnosis'],
  [/심의/, 'committee-review'],
  [/권리의\s*산정\s*기준일/, 'rights-base-date'],
  [/기본계획|정비예정구역|생활권계획/, 'basic-plan'],
]

/** 지정·인가의 뜻을 뒤집는 말. 「지정지역」「예정지구」의 「정지」는 넣지 않는다. */
const REVERSAL = /해제|취소|실효|철회|반려|무효|부결|해지|폐지|중단|중지|보류|유예|불가|불승인|불인가|미승인|기각|각하|연기|포기|해산|불수용|반송|무산|부동의|미통과|(효력|인가|지정|사업|집행)정지|정지(결정|처분|가처분)/
/** 해제·지정 취소 뒤에 올 수 있는 말. 그 밖의 말(신청, 요청, 공람 …)이 이어지면 결정된 일로 읽지 않는다. */
const DECIDED = '(결정)?(및지형도면)?(고시)?(?=$|[(（※,.:\\]」』)）])'
const ZONE_CANCELLED = new RegExp(`(정비구역|복합지구)(지정)?해제${DECIDED}`)
const DESIGNATION_CANCELLED = new RegExp(`시행자(\\([^)]*\\))?지정(\\([^)]*\\))?취소${DECIDED}`)
/** 해제·취소 줄이라도 결정되지 않았거나 일부인 것 */
const UNDECIDED = /일부|예정|반려|철회|무효|부결|보류|신청|요청/

/** 뒤집는 말이 든 줄. 확실한 두 가지만 읽고 나머지는 모르는 문구(other)로 둔다. 뒤집는 말이 없으면 null. */
function reversalOf(tight: string): EventKind | null {
  if (!REVERSAL.test(tight)) return null
  if (/시공[자사].*계약해지/.test(tight) && !REVERSAL.test(tight.replace('계약해지', ''))) return 'contractor-terminated'
  if (UNDECIDED.test(tight)) return 'other'
  if (ZONE_CANCELLED.test(tight)) return 'zone-cancelled'
  if (DESIGNATION_CANCELLED.test(tight)) return 'designation-cancelled'
  return 'other'
}

export function kindOf(text: string): EventKind {
  const tight = text.replace(/\s+/g, '')
  const reversed = reversalOf(tight)
  if (reversed) return reversed
  return RULES.find(([re, , ignoreSpace]) => re.test(ignoreSpace ? tight : text))?.[1] ?? 'other'
}

/** 5.2: 한 줄에 두 사건이 적힌 모양 */
export function kindsOf(text: string): EventKind[] {
  const tight = text.replace(/\s+/g, '')
  if (reversalOf(tight)) return [kindOf(text)]
  if (/사업시행인가및관리처분인가/.test(tight)) return ['project-plan-approved', 'management-plan-approved']
  if (/정비계획변경및사업시행인가/.test(tight)) return ['zone-designated', 'project-plan-approved']
  if (/(공람|주민설명회|의견청취).*위원회.*심의/.test(tight)) return ['public-review', 'committee-review']
  return [kindOf(text)]
}

const CHANGEABLE: ReadonlySet<EventKind> = new Set<EventKind>([
  'zone-designated', 'project-plan-approved', 'management-plan-approved', 'association-established',
  'area-plan-approved', 'basic-plan', 'plan-requested',
])

function resultOf(kind: EventKind, text: string): DiagnosisResult | 'conditional' | undefined {
  const tight = text.replace(/[\s"“”']+/g, '')
  if (kind === 'preliminary-survey') {
    if (tight.includes('불필요')) return 'survey-not-needed'
    if (/안전진단(실시|필요)/.test(tight)) return 'survey-needed'
  }
  if (kind === 'safety-diagnosis') {
    if (tight.includes('조건부재건축')) return 'conditional-rebuild'
    if (tight.includes('유지보수')) return 'maintain'
    if (/(결과:?|등급)재건축/.test(tight)) return 'rebuild'
  }
  if (kind === 'committee-review' && tight.includes('조건부')) return 'conditional'
  return undefined
}

function planRefOf(text: string): ProjectEvent['planRef'] {
  if (text.includes('도시재개발기본계획')) return 'legacy'
  if (/2035.*노후계획도시/.test(text)) return '2035-old-town'
  if (text.includes('2030')) return '2030'
  if (text.includes('2020')) return '2020'
  return /(19|20)\d\d/.test(text) ? undefined : 'legacy'
}

const PARTY_KINDS: ReadonlySet<EventKind> = new Set<EventKind>(['contractor-selected', 'contractor-terminated', 'developer-designated', 'construction-started'])

/** 괄호 안의 법인 이름만. 방식 글과 「시공사 :」 같은 머리말은 뺀다. */
function partyOf(kind: EventKind, text: string): string | undefined {
  if (!PARTY_KINDS.has(kind)) return undefined
  const inner = /\(((?:\(주\)|[^()])*)\)/.exec(text)?.[1]
  if (!inner) return undefined
  const name = inner.replace(/^\s*시공[자사]\s*[:：]\s*/, '').replace(/\s*[:：,]?\s*순환정비\s*방식.*$/, '').trim()
  return name && /[A-Za-z가-힣]/.test(name) && !/변경|조건부|결과|^\d+차$/.test(name) ? name : undefined
}

/** 한 줄 → 사건(0~2개). asOf 뒤 날짜와 「예정」은 planned. */
export function eventsFromLine(raw: string, asOf: string): ProjectEvent[] {
  const line = readLine(raw)
  if (!line) return []
  const { text, date } = line
  const tight = text.replace(/\s+/g, '')
  return kindsOf(text).map((kind) => {
    const event: ProjectEvent = { kind, date, source: 'C', grade: 'page' }
    if (line.endDate) event.endDate = line.endDate
    if (line.ongoing) event.ongoing = true
    if (CHANGEABLE.has(kind)) {
      if (tight.includes('경미한변경')) event.change = 'minor'
      else if (text.includes('정정')) event.change = 'correction'
      else if (text.includes('변경')) event.change = 'major'
    }
    if (/예정(?!구역)/.test(text) || date.value > asOf.slice(0, date.value.length)) event.planned = true
    const result = resultOf(kind, text)
    if (result) event.result = result
    if (kind === 'basic-plan') {
      const ref = planRefOf(text)
      if (ref) event.planRef = ref
    }
    const party = partyOf(kind, text)
    if (party) event.party = party
    const notice = /제\s*\d{4}\s*-\s*\d+\s*호/.exec(text)?.[0] ?? /\d+\s*차(?![가-힣])/.exec(text)?.[0]
    if (notice) event.noticeNo = notice.replace(/\s+/g, '')
    return event
  })
}

export interface ClassifyStats { lines: number; skipped: number; split: number; deduped: number; events: number }

/** 정렬용 날짜. 날짜를 모르면 알려진 날. */
export const eventDay = (event: ProjectEvent) => event.date?.value ?? event.reportedOn ?? ''

/** 한 사업의 이력 전체: 겹치는 사건을 하나만 남기고 날짜순으로 세운다. */
export function classifyHistory(history: readonly string[], asOf: string): { events: ProjectEvent[]; stats: ClassifyStats } {
  const stats: ClassifyStats = { lines: history.length, skipped: 0, split: 0, deduped: 0, events: 0 }
  const seen = new Set<string>()
  const events: ProjectEvent[] = []
  for (const raw of history) {
    const found = eventsFromLine(raw, asOf)
    if (!found.length) stats.skipped++
    if (found.length > 1) stats.split++
    for (const event of found) {
      const key = `${event.kind}|${event.date?.value}|${event.change ?? ''}`
      if (seen.has(key)) stats.deduped++
      else {
        seen.add(key)
        events.push(event)
      }
    }
  }
  events.sort((a, b) => eventDay(a).localeCompare(eventDay(b)))
  stats.events = events.length
  return { events, stats }
}
