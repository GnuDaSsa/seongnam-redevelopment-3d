// 이전 보관본과 새로 받은 것을 견준다. 파일·네트워크를 쓰지 않는다.
import { classifyHistory, eventsFromLine } from '../../src/model/classify.ts'
import { PHASES, stageOf, stepsFor } from '../../src/model/stage.ts'
import type { EventKind, ProjectEvent, ProjectType, StageState } from '../../src/model/types.ts'
import { eventName } from '../../src/format.ts'
import type { CityRow, RemodelRow } from './city-parse.ts'
import { developerOf, num, readAddress, readScale } from './shared.ts'

/** 종료 코드. 멈춤이 여럿이면 가장 작은 번호를 쓴다. */
export const EXIT = {
  same: 0, error: 1, changed: 10, baseline: 11,
  unknownPhrase: 21, stageBack: 22, gone: 23, dongMoved: 24, count: 25, structure: 26, failed: 30,
} as const

export interface RemodelProject { id: string; officialName: string; events: { kind: EventKind; date: string | null }[] }
export interface Known { type: ProjectType; publicDeveloper: boolean; added: ProjectEvent[] }

export interface Input {
  prev: CityRow[]
  next: CityRow[]
  /** 지금 extra-projects.json 의 리모델링 사업 */
  remodelPrev: RemodelProject[]
  /** 받지 못했으면 null */
  remodelNext: RemodelRow[] | null
  problems: string[]
  /** 지도에 올라 있는 시청 사업 (키 c-<번호>) */
  known: Map<string, Known>
  prevAsOf: string
  nextAsOf: string
}

export interface Change {
  id: string
  name: string
  /** 사실값만. 공개할 수 있다. */
  facts: string[]
  /** 원천 글. 로컬 보고에만 쓴다. */
  raw: string[]
  url?: string
}
export interface Stop { code: number; text: string }
export interface Result {
  stops: Stop[]
  added: Change[]
  gone: Change[]
  changed: Change[]
  /** 리모델링 사업 id → 새 사건 */
  remodelEvents: Map<string, RemodelProject['events']>
}

const tight = (s: string) => s.replace(/\s+/g, '')
const REMODEL_KINDS: [string, EventKind][] = [['조합설립', 'association-established'], ['사업계획승인', 'project-plan-approved'], ['착공', 'construction-started']]
const STAGE_NAME: Record<string, string> = { plan: '계획', zone: '구역 지정', body: '추진 주체', approval: '인가', works: '이주·공사', done: '준공' }
const stageText = (s: StageState) => (s.phase ? `${STAGE_NAME[s.phase]}(${s.step})` : '기록 없음')

const eventKey = (e: ProjectEvent) => `${e.date?.value}|${e.kind}|${e.change ?? ''}|${e.result ?? ''}|${e.party ?? ''}|${e.planned ?? ''}`
const eventText = (e: ProjectEvent) => `${e.date?.value ?? '날짜 없음'} ${eventName(e)}`

const dongsOf = (s: string) => [...new Set([...s.matchAll(/(?<![가-힣])([가-힣]{1,4}동)(?![가-힣])/g)].map((m) => m[1]))].sort().join(',')

function facts(row: CityRow) {
  const scale = readScale(row.scale)
  const address = readAddress(row.location)
  const developer = developerOf(row.developer)
  return new Map<string, string>([
    ['위치(지번·도로명)', [address.lot, address.road].filter(Boolean).join(' · ')],
    ['면적(㎡)', String(num(row.area.replace(/\(.*$/, '')) ?? '')],
    ['계획 세대', String(scale.planned ?? '')],
    ['분양 세대', String(scale.sale ?? '')],
    ['임대 세대', String(scale.rental ?? '')],
    ['오피스텔(실)', String(scale.officetel ?? '')],
    ['용적률(%)', scale.far.join(' / ')],
    ['사업기간(숫자)', (row.period.match(/\d+/g) ?? []).join('.')],
    ['시행자 구분', developer ?? ''],
  ])
}

const TEXT_FIELDS = [['name', '사업명'], ['category', '분류'], ['location', '위치'], ['area', '면적'], ['scale', '규모'], ['period', '사업기간'], ['developer', '시행자']] as const
const textOf = (row: CityRow, key: (typeof TEXT_FIELDS)[number][0]) => [row[key]].flat().join(' / ')

export function compare(input: Input): Result {
  const { prev, next, known, prevAsOf, nextAsOf } = input
  const stops: Stop[] = []
  const stop = (code: number, text: string) => stops.push({ code, text })
  for (const p of input.problems) stop(EXIT.structure, p)

  const before = new Map(prev.map((r) => [r.id, r]))
  const after = new Map(next.map((r) => [r.id, r]))
  if (Math.abs(next.length - prev.length) >= prev.length * 0.2) stop(EXIT.count, `목록 건수 ${prev.length} → ${next.length} (20% 이상 차이)`)
  const gone: Change[] = prev.filter((r) => !after.has(r.id)).map((r) => ({ id: `c-${r.id}`, name: r.name, facts: [], raw: [], url: r.url }))
  for (const g of gone) stop(EXIT.gone, `${g.id} ${g.name}: 목록에서 사라짐`)

  // 이전 보관본 어디에도 없던 줄만 「처음 보는 문구」다.
  const seen = new Set(prev.flatMap((r) => r.history.map(tight)))
  const added: Change[] = []
  const changed: Change[] = []

  for (const row of next) {
    const id = `c-${row.id}`
    const old = before.get(row.id)
    const change: Change = { id, name: row.name, facts: [], raw: [], url: row.url }

    for (const line of row.history.filter((l) => !seen.has(tight(l)))) {
      const events = eventsFromLine(line, nextAsOf)
      if (!events.length || events.some((e) => e.kind === 'other')) stop(EXIT.unknownPhrase, `${id} ${row.name}: 분류하지 못한 새 이력 줄${events[0]?.date ? ` (${events[0].date.value})` : ''}`)
    }

    if (!old) {
      if (!row.name || !row.location) stop(EXIT.structure, `${id}: 새 사업의 이름·위치가 비었음`)
      change.facts = [...[...facts(row)].filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`), ...classifyHistory(row.history, nextAsOf).events.map((e) => `사건: ${eventText(e)}`)]
      change.raw = [`위치: ${row.location}`, ...row.history]
      added.push(change)
      continue
    }

    for (const [key, label] of TEXT_FIELDS) {
      const [a, b] = [textOf(old, key), textOf(row, key)]
      if (tight(a) === tight(b)) continue
      if (a && !b) stop(EXIT.structure, `${id} ${row.name}: ${label} 칸이 비었음`)
      change.raw.push(`${label}: ${a || '(없음)'} → ${b || '(없음)'}`)
    }
    if (old.history.length && !row.history.length) stop(EXIT.structure, `${id} ${row.name}: 이력이 비었음`)
    const lines = (from: CityRow, other: CityRow) => from.history.filter((l) => !other.history.some((x) => tight(x) === tight(l)))
    change.raw.push(...lines(old, row).map((l) => `이력에서 빠짐: ${l}`), ...lines(row, old).map((l) => `이력에 더해짐: ${l}`))
    if (!change.raw.length) continue

    const [a, b] = [dongsOf(old.location), dongsOf(row.location)]
    if (a && a !== b) stop(EXIT.dongMoved, `${id} ${row.name}: 위치의 동 ${a} → ${b || '없음'}`)

    const was = facts(old)
    for (const [k, v] of facts(row)) if (was.get(k) !== v) change.facts.push(`${k}: ${was.get(k) || '없음'} → ${v || '없음'}`)
    if (tight(old.name) !== tight(row.name)) change.facts.push(`사업명: ${old.name} → ${row.name}`)

    const oldEvents = classifyHistory(old.history, prevAsOf).events
    const newEvents = classifyHistory(row.history, nextAsOf).events
    const had = new Set(oldEvents.map(eventKey))
    const has = new Set(newEvents.map(eventKey))
    change.facts.push(...newEvents.filter((e) => !had.has(eventKey(e))).map((e) => `새 사건: ${eventText(e)}`))
    change.facts.push(...oldEvents.filter((e) => !has.has(eventKey(e))).map((e) => `사라진 사건: ${eventText(e)}`))

    const info = known.get(id)
    if (info) {
      const s0 = stageOf(info.type, [...oldEvents, ...info.added], prevAsOf, info.publicDeveloper)
      const s1 = stageOf(info.type, [...newEvents, ...info.added], nextAsOf, info.publicDeveloper)
      // 해제는 칸이 그대로여도 알린다.
      if ((s0.status === 'halted') !== (s1.status === 'halted')) change.facts.push(s1.status === 'halted' ? '상태: 진행 → 해제' : '상태: 해제 → 다시 지정')
      if (s0.step !== s1.step) {
        change.facts.push(`단계: ${stageText(s0)} → ${stageText(s1)}`)
        const rank = (s: StageState) => (s.phase ? PHASES.indexOf(s.phase) : -1)
        const order = stepsFor(info.type, s1.track)
        const back = rank(s1) < rank(s0) || (rank(s1) === rank(s0) && !!s0.step && !!s1.step && order.indexOf(s1.step) < order.indexOf(s0.step))
        if (back) stop(EXIT.stageBack, `${id} ${row.name}: 단계 후퇴 ${stageText(s0)} → ${stageText(s1)}`)
      }
    }
    if (!change.facts.length) change.facts.push('글이 바뀜(읽어 낸 사실값은 같음)')
    changed.push(change)
  }

  const remodelEvents = new Map<string, RemodelProject['events']>()
  if (input.remodelNext) {
    const found = new Map(input.remodelNext.map((r) => [tight(r.name), r]))
    if (Math.abs(found.size - input.remodelPrev.length) >= input.remodelPrev.length * 0.2) stop(EXIT.count, `리모델링 표 ${input.remodelPrev.length} → ${found.size} (20% 이상 차이)`)
    for (const p of input.remodelPrev) {
      const row = found.get(tight(p.officialName))
      found.delete(tight(p.officialName))
      if (!row) {
        gone.push({ id: p.id, name: p.officialName, facts: [], raw: [] })
        stop(EXIT.gone, `${p.id} ${p.officialName}: 리모델링 표에서 사라짐`)
        continue
      }
      const events = REMODEL_KINDS.flatMap(([label, kind]) => (row.rows[label] ? [{ kind, date: row.rows[label] }] : []))
      const key = (e: RemodelProject['events'][number]) => `${e.date} ${e.kind}`
      const had = new Set(p.events.map(key))
      const has = new Set(events.map(key))
      const lines = [
        ...events.filter((e) => !had.has(key(e))).map((e) => `새 사건: ${e.date} ${eventName({ kind: e.kind, date: null, source: 'RM', grade: 'page' })}`),
        ...p.events.filter((e) => !has.has(key(e))).map((e) => `사라진 사건: ${e.date} ${eventName({ kind: e.kind, date: null, source: 'RM', grade: 'page' })}`),
      ]
      if (!lines.length) continue
      const last = (list: RemodelProject['events']) => Math.max(-1, ...list.map((e) => REMODEL_KINDS.findIndex(([, k]) => k === e.kind)))
      if (last(events) < last(p.events)) stop(EXIT.stageBack, `${p.id} ${p.officialName}: 리모델링 단계 후퇴`)
      changed.push({ id: p.id, name: p.officialName, facts: lines, raw: [] })
      remodelEvents.set(p.id, events)
    }
    for (const row of found.values()) added.push({ id: '(새 단지)', name: row.name, facts: Object.entries(row.rows).map(([k, v]) => `${k}: ${v}`), raw: [] })
  }

  return { stops, added, gone, changed, remodelEvents }
}

export const hasChanges = (r: Result) => r.added.length + r.gone.length + r.changed.length > 0
export function exitCode(r: Result): number {
  if (r.stops.length) return Math.min(...r.stops.map((s) => s.code))
  return hasChanges(r) ? EXIT.changed : EXIT.same
}

export interface ReportMeta { date: string; counts: [number, number]; verdict: string; notes: string[] }

/** publicOnly: PR 본문에 쓸 판. 원천 글을 넣지 않는다. */
export function report(r: Result, meta: ReportMeta, publicOnly: boolean): string {
  const section = (title: string, list: Change[]) => list.length
    ? [`## ${title} (${list.length})`, ...list.flatMap((c) => [
      `### ${c.name} (${c.id})`, ...c.facts.map((f) => `- ${f}`), ...(c.url ? [`- 원문: ${c.url}`] : []),
      ...(!publicOnly && c.raw.length ? ['', '원천 글(로컬 전용):', ...c.raw.map((l) => `> ${l}`)] : []), '',
    ])]
    : []
  return [
    `# 자료 확인 ${meta.date}`, '', meta.verdict, '',
    `시청 사업 ${meta.counts[0]}건 → ${meta.counts[1]}건 · 바뀜 ${r.changed.length} · 새로 ${r.added.length} · 사라짐 ${r.gone.length}`, '',
    ...(r.stops.length ? ['## 멈춘 까닭', ...r.stops.map((s) => `- [${s.code}] ${s.text}`), ''] : []),
    ...section('새 사업', r.added), ...section('사라진 사업', r.gone), ...section('바뀐 사업', r.changed),
    ...meta.notes.map((n) => `- ${n}`), '',
  ].join('\n')
}
