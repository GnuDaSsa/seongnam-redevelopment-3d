// 원천 → data/normalized/projects.json. 원천 문장은 분류에만 쓰고 저장하지 않는다.
import { classifyHistory, eventDay, kindOf, readLine, type ClassifyStats } from '../../src/model/classify.ts'
import type { Maybe, ProjectEvent, SourceId, Units } from '../../src/model/types.ts'
import { has, loadOverrides, loadSources, parseCsv, readJson, readText, writeJson, type Address, type NormalProject, type Override } from './shared.ts'

const C_FILE = 'data/source/seongnam-city-projects/projects.json'
const G_FILE = 'data/source/gg-general-redevelopment/seongnam.csv'
const M_FILE = 'data/source/molit-integrated/seongnam.csv'

const missingRaw = [C_FILE, G_FILE, M_FILE].filter((f) => !has(f))
if (missingRaw.length) {
  console.log(`원천 없음, 기존 중간 자료를 그대로 둔다: ${missingRaw.join(', ')}`)
  process.exit(0)
}

interface CityRow { id: string | number; name: string; location: string; area: string; scale: string[]; period: string; developer: string; history: string[]; url: string }
interface Extra {
  id: string; officialName: string; source: SourceId; url: string; unitsUnspecified?: number
  events: { kind: ProjectEvent['kind']; date: string | null; reportedOn?: string; result?: 'passed' }[]
}

const sources = loadSources()
const info = (id: SourceId) => sources.get(id)!
const sourceAsOf = (id: SourceId) => info(id).asOf ?? info(id).retrieved
const asOf = [...sources.values()].map((s) => s.retrieved).sort().at(-1)!

const city = new Map(readJson<CityRow[]>(C_FILE).map((r) => [`c-${r.id}`, r]))
const gg = new Map(parseCsv(readText(G_FILE)).map((r) => [r['정비구역명'], r]))
const molit = new Map(parseCsv(readText(M_FILE)).map((r) => [r['구역명칭'], r]))
const extraFile = readJson<{ checkedOn: string; projects: Extra[] }>('data/curated/extra-projects.json')
const extra = new Map(extraFile.projects.map((p) => [p.id, p]))

const zeros: string[] = []
const none = <T>(reason: 'not-in-source' | 'not-collected' = 'not-in-source'): Maybe<T> => ({ state: 'missing', reason })

/** 원천 순서대로 첫 값을 쓰고 나머지는 alternates. 0 은 없음으로 바꾸고 기록한다. */
function pick<T>(label: string, ...found: [T | undefined, SourceId][]): Maybe<T> {
  const values = found.filter((f): f is [T, SourceId] => {
    if (f[0] === 0) zeros.push(`${label} ${f[1]}`)
    return f[0] !== undefined && f[0] !== 0 && f[0] !== ''
  })
  if (!values.length) return none()
  const [[value, source], ...rest] = values
  return {
    state: 'known', value, source, asOf: sourceAsOf(source),
    ...(rest.length ? { alternates: rest.map(([v, s]) => ({ value: v, source: s, asOf: sourceAsOf(s) })) } : {}),
  }
}

const num = (text: string | undefined) => {
  const found = /\d[\d,]*(\.\d+)?/.exec(text ?? '')
  return found ? Number(found[0].replace(/,/g, '')) : undefined
}

/** DATA_MODEL 9절: 규모 글 읽기 */
function readScale(lines: string[]) {
  const out: { far: number[]; sale?: number; rental?: number; planned?: number; officetel?: number } = { far: [] }
  for (const line of lines) {
    // 결합구역은 빗금으로 두 값을 적는다. 둘 다 싣는다.
    if (/^\s*용적[률율]/.test(line)) out.far.push(...[...line.matchAll(/([\d.]+)\s*%/g)].map((m) => Number(m[1])))
    const sale = /^\s*분양(?:\(세대\))?\s*([\d,]+)/.exec(line)
    if (sale) out.sale = num(sale[1])
    const rental = /^\s*임대(?:\(세대\))?\s*([\d,]+)/.exec(line)
    if (rental) out.rental = num(rental[1])
    const planned = /총\s*([\d,]+)\s*세대/.exec(line) ?? /(?:계획세대수?|공급규모)\s*:?\s*([\d,]+)/.exec(line)
    if (planned) out.planned = num(planned[1])
    const officetel = /주거용\s*오피스텔\s*([\d,]+)\s*실/.exec(line)
    if (officetel) out.officetel = num(officetel[1])
  }
  return out
}

/** 원천의 위치 글을 지번·도로명·기준 시설로 나눈다. */
function readAddress(text: string): Address {
  const out: Address = {}
  const lots = [...text.matchAll(/(?<![가-힣])([가-힣]{1,4}동)\s*(\d+(?:-\d+)?)(?![\d-]|동)/g)]
  if (lots.length) out.lot = lots.map((m) => `${m[1]} ${m[2]}`).join(', ')
  const roads = [...text.matchAll(/(?<![가-힣])([가-힣]+(?:로|길)(?:\s*\d+번?길)?)\s*(\d+(?:-\d+)?)(?![\d번길-])/g)]
  if (roads.length) out.road = roads.map((m) => `${m[1].replace(/\s+/g, '')} ${m[2]}`).join(', ')
  const mark = /(성남여중|단대오거리)\s*([동서남북])측/.exec(text)
  if (mark) {
    out.landmark = mark[1] === '성남여중' ? '성남여자중학교' : mark[1]
    out.direction = mark[2] as Address['direction']
  }
  return out
}

const developerOf = (text: string): 'association' | 'LH' | 'trust' | 'city' | 'other' | undefined =>
  !text ? undefined : /LH|주택공사/.test(text) ? 'LH' : /신탁/.test(text) ? 'trust' : /조합|추진위/.test(text) ? 'association' : /市|시장|성남시/.test(text) ? 'city' : 'other'

const emptyUnits = (): Units => ({ existing: none(), planned: none(), sale: none(), rental: none(), unspecified: none(), officetel: none() })

function fromG(o: Override): Record<string, string> {
  const row = gg.get(o.g!)
  if (!row) throw new Error(`경기도 자료에 구역이 없습니다: ${o.id}`)
  return row
}
function fromM(o: Override) {
  const row = molit.get(o.m!)
  if (!row) throw new Error(`국토부 자료에 구역이 없습니다: ${o.id}`)
  return row
}

const total: ClassifyStats = { lines: 0, skipped: 0, split: 0, deduped: 0, events: 0 }
const others: string[] = []

function cityProject(o: Override, row: CityRow): NormalProject {
  const g = o.g ? fromG(o) : undefined
  const m = o.m ? fromM(o) : undefined
  const { events, stats } = classifyHistory(row.history, asOf)
  for (const key of Object.keys(total) as (keyof ClassifyStats)[]) total[key] += stats[key]
  for (const e of events) if (e.kind === 'other') others.push(`${o.id} ${eventDay(e)}`)

  const scale = readScale(row.scale)
  const sum = scale.planned ?? (scale.sale && scale.rental ? scale.sale + scale.rental : undefined)
  const area = num(row.area.replace(/\(.*$/, ''))
  const cityAddress = readAddress(row.location)
  const gAddress = g ? readAddress(g['위치']) : undefined
  const replaced = o.addressFrom === 'G'
  if (replaced && !gAddress?.lot) throw new Error(`바꿔 쓸 경기도 지번이 없습니다: ${o.id}`)
  const address: Address = replaced ? { ...gAddress } : cityAddress
  const addressSources: SourceId[] = [replaced ? 'G' : 'C']
  if (!address.lot && !address.road && gAddress?.lot) {
    address.lot = gAddress.lot
    addressSources.push('G')
  }
  const cityDeveloper = /지정권자/.test(row.developer) ? undefined : developerOf(row.developer)
  const links: NormalProject['links'] = [{ source: 'C', url: row.url }]
  if (m) links.push({ source: 'M', url: info('M').url })
  if (g) links.push({ source: 'G', url: info('G').url })

  return {
    id: o.id,
    officialName: row.name.replace(/\s+/g, ' ').trim(),
    address,
    addressSources,
    ...(replaced ? { cityAddress: cityAddress.road ?? cityAddress.lot } : {}),
    ...(gAddress?.lot ? { gLot: gAddress.lot } : {}),
    areaM2: pick(`${o.id} 면적`, [area, 'C'], [num(g?.['구역면적(㎡)']), 'G']),
    units: {
      ...emptyUnits(),
      existing: pick(`${o.id} 기존`, [num(g?.['(기존주택)세대수']), 'G']),
      planned: pick(`${o.id} 계획`, [sum, 'C'], [num(m?.['공급 예정 세대수']), 'M'], [num(g?.['사업시행세대수총계']), 'G']),
      sale: pick(`${o.id} 분양`, [scale.sale, 'C']),
      rental: pick(`${o.id} 임대`, [scale.rental, 'C'], [num(g?.['임대세대수']), 'G']),
      officetel: pick(`${o.id} 오피스텔`, [scale.officetel, 'C']),
    },
    builtYear: pick(`${o.id} 준공연도`, [g?.['(기존주택)준공년도'], 'G']),
    farLimit: pick(`${o.id} 용적률`, ...scale.far.map((v): [number, SourceId] => [v, 'C'])),
    developerKind: pick(`${o.id} 시행자`, [cityDeveloper, 'C'], [developerOf(g?.['사업시행자'] ?? ''), 'G']),
    publicDeveloper: /LH|주택공사|市/.test(`${row.developer} ${g?.['사업시행자'] ?? ''}`),
    sourceStages: [
      ...(m ? [{ source: 'M' as const, asOf: sourceAsOf('M'), text: m['현 사업추진단계'].replace(/^\d+\)/, '') }] : []),
      ...(g ? [{ source: 'G' as const, asOf: sourceAsOf('G'), text: g['사업단계'] }] : []),
    ],
    ...(/지속\s*추진/.test(row.period) ? { ongoing: true as const } : {}),
    ...(row.history.some((h) => h.includes('생활권계획') && kindOf(readLine(h)?.text ?? '') === 'basic-plan') ? { lifeZonePlan: true as const } : {}),
    events,
    links,
    checkedOn: info('C').retrieved,
  }
}

/** 경기도 자료에만 있는 재건축 예정구역 */
function ggProject(o: Override): NormalProject {
  const g = fromG(o)
  const day = g['정비예정구역고시일자'].replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error(`예정구역 고시일이 없습니다: ${o.id}`)
  return {
    id: o.id,
    officialName: g['정비구역명'],
    address: readAddress(g['위치']),
    addressSources: ['G'],
    areaM2: pick(`${o.id} 면적`, [num(g['구역면적(㎡)']), 'G']),
    units: {
      ...emptyUnits(),
      existing: pick(`${o.id} 기존`, [num(g['(기존주택)세대수']), 'G']),
      planned: pick(`${o.id} 계획`, [num(g['사업시행세대수총계']), 'G']),
      rental: pick(`${o.id} 임대`, [num(g['임대세대수']), 'G']),
    },
    builtYear: pick(`${o.id} 준공연도`, [g['(기존주택)준공년도'], 'G']),
    farLimit: none(),
    developerKind: pick(`${o.id} 시행자`, [developerOf(g['사업시행자']), 'G']),
    publicDeveloper: /LH|주택공사|市/.test(g['사업시행자']),
    sourceStages: [],
    events: [{ kind: 'basic-plan', date: { value: day, precision: 'day' }, planRef: '2030', source: 'G', grade: 'dataset' }],
    links: [{ source: 'G', url: info('G').url }],
    checkedOn: info('G').retrieved,
  }
}

/** 리모델링(RM)과 분당 선정 구역(N2): 손으로 옮긴 사실값 */
function extraProject(o: Override, p: Extra): NormalProject {
  const grade = info(p.source).grade
  const events: ProjectEvent[] = p.events.map((e) => ({
    kind: e.kind,
    date: e.date ? { value: e.date, precision: e.date.length === 4 ? 'year' : e.date.length === 7 ? 'month' : 'day' } : null,
    ...(e.reportedOn ? { reportedOn: e.reportedOn } : {}),
    ...(e.result ? { result: e.result } : {}),
    source: p.source,
    grade,
  }))
  return {
    id: o.id,
    officialName: p.officialName,
    address: {},
    addressSources: [p.source],
    areaM2: none(p.source === 'N2' ? 'not-collected' : 'not-in-source'),
    units: { ...emptyUnits(), unspecified: pick(`${o.id} 세대`, [p.unitsUnspecified, p.source]) },
    builtYear: none(),
    farLimit: none(),
    developerKind: none(),
    publicDeveloper: false,
    sourceStages: [],
    events,
    links: [{ source: p.source, url: p.url }],
    checkedOn: extraFile.checkedOn,
  }
}

/** 시청 페이지에 없지만 다른 공식 글에서 확인한 사건 */
interface Added { projectId: string; kind: ProjectEvent['kind']; date: string; party?: string; source: SourceId; url: string }
const added = readJson<{ events: Added[] }>('data/curated/added-events.json').events

function withAdded(p: NormalProject): NormalProject {
  for (const a of added.filter((x) => x.projectId === p.id)) {
    const precision = a.date.length === 4 ? 'year' : a.date.length === 7 ? 'month' : 'day'
    p.events.push({ kind: a.kind, date: { value: a.date, precision }, ...(a.party ? { party: a.party } : {}), source: a.source, grade: info(a.source).grade })
    p.links.push({ source: a.source, url: a.url })
  }
  p.events.sort((a, b) => eventDay(a).localeCompare(eventDay(b)))
  return p
}

const projects = loadOverrides().map((o) => {
  if (o.id.startsWith('c-')) {
    const row = city.get(o.id)
    if (!row) throw new Error(`시청 자료에 사업이 없습니다: ${o.id}`)
    return withAdded(cityProject(o, row))
  }
  if (o.id.startsWith('g-')) return ggProject(o)
  const found = extra.get(o.id)
  if (!found) throw new Error(`extra-projects.json 에 사업이 없습니다: ${o.id}`)
  return extraProject(o, found)
})

writeJson('data/normalized/projects.json', { stats: total, projects })

console.log(`읽은 줄 ${total.lines} · 사건 아닌 줄 ${total.skipped} · 나뉜 줄 ${total.split} · 겹쳐 줄어든 사건 ${total.deduped} · 남은 사건 ${total.events}`)
const counts = new Map<string, [number, number]>()
for (const p of projects)
  for (const e of p.events.filter((x) => x.source === 'C')) {
    const c = counts.get(e.kind) ?? [0, 0]
    c[0]++
    if (e.change) c[1]++
    counts.set(e.kind, c)
  }
console.log(`종류별: ${[...counts].map(([k, [n, ch]]) => `${k} ${n}${ch ? `/${ch}*` : ''}`).join(', ')}`)
const cityEvents = projects.flatMap((p) => p.events.filter((e) => e.source === 'C').map((e) => ({ id: p.id, e })))
const precision = (x: string) => cityEvents.filter(({ e }) => e.date?.precision === x).length
console.log(`변경·정정 ${cityEvents.filter(({ e }) => e.change).length} · 월까지 ${precision('month')} · 연도만 ${precision('year')}`)
console.log(`사건 없는 사업 ${projects.filter((p) => !p.events.length).map((p) => p.id).join(', ')} · 가장 늦은 ${cityEvents.map(({ id, e }) => `${eventDay(e)} ${id}`).sort().at(-1)}`)
console.log(`other ${others.length}: ${others.join(', ') || '없음'}`)
console.log(`0 을 없음으로 바꾼 값: ${zeros.join(', ') || '없음'}`)
console.log(`중간 자료 ${projects.length}건 (기준일 ${asOf})`)
