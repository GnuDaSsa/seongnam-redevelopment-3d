// data/normalized + data/curated → public/data. 공개 저장소의 파일만으로 돌아간다.
import { hasBaseBuildings, inRing, loadBaseBuildings, loadBoundaries, readGz, type Pt } from '../lib/geo.ts'
import { eventDay } from '../../src/model/classify.ts'
import { assertTrackKnown, PHASES, stageOf } from '../../src/model/stage.ts'
import type { Conflict, LocationGrade, Maybe, Phase, Policy, PolicyLink, Project, ProjectFile, ProjectType } from '../../src/model/types.ts'
import { center, createLocator, loadLinks } from './locate.ts'
import { has, loadOverrides, loadSources, parseCsv, readJson, readText, writeJson, writeText, type NormalFile, type NormalProject, type Override } from './shared.ts'

const OUT = 'public/data/projects.json'
const sources = loadSources()
const asOf = [...sources.values()].map((s) => s.retrieved).sort().at(-1)!
const overrides = new Map(loadOverrides().map((o) => [o.id, o]))
const { stats, projects: normal } = readJson<NormalFile>('data/normalized/projects.json')
const locate = createLocator()
const locationConflicts = loadLinks().conflicts

// ── 건물 번호 ──────────────────────────────────────────────
const buildings = hasBaseBuildings() ? loadBaseBuildings().map((b, i) => ({ id: i + 1, at: center(b.ring) })) : null
const previous = new Map(!buildings && has(OUT) ? readJson<ProjectFile>(OUT).projects.map((p) => [p.id, p.location.buildingIds]) : [])
if (!buildings) console.log('바탕 건물 파일 없음, 기존 public/data 의 건물 번호를 그대로 쓴다')

// ── 원천끼리 다른 값 (DATA_MODEL 7절) ────────────────────────
const G_PHASE: [RegExp, Phase][] = [
  [/예정구역/, 'plan'], [/정비구역/, 'zone'], [/추진위|조합설립|사업시행자/, 'body'],
  [/사업시행|관리처분/, 'approval'], [/착공/, 'works'], [/준공|청산/, 'done'],
]
const phaseOfText = (text: string) => G_PHASE.find(([re]) => re.test(text))?.[1]
const format = (n: number) => n.toLocaleString('en-US')

function numberConflict(field: 'units.planned' | 'area', value: Maybe<number>, unit: string): Conflict[] {
  if (value.state !== 'known' || !value.alternates) return []
  const others = value.alternates.filter((a) => Math.abs(a.value - value.value) / value.value > 0.01)
  if (!others.length) return []
  return [{ field, values: [value, ...others].map((v) => ({ source: v.source, asOf: v.asOf, text: `${format(v.value)}${unit}` })), shown: value.source }]
}

function conflictsOf(o: Override, p: NormalProject, phase: Phase | null): Conflict[] {
  const out = [...numberConflict('units.planned', p.units.planned, '세대'), ...numberConflict('area', p.areaM2, '㎡')]
  const city = sources.get('C')!
  const cityAsOf = city.asOf ?? city.retrieved
  if (phase) {
    const ahead = p.sourceStages.filter((s) => {
      const other = phaseOfText(s.text)
      return other && PHASES.indexOf(other) > PHASES.indexOf(phase)
    })
    // 시청이 「지속 추진」으로 적은 곳이 다른 자료에서 준공이면 준공 여부의 충돌이다.
    const done = p.ongoing ? ahead.filter((s) => phaseOfText(s.text) === 'done') : []
    if (done.length) out.push({ field: 'completion', values: [{ source: 'C', asOf: cityAsOf, text: '지속 추진' }, ...done], shown: 'C' })
    const stages = ahead.filter((s) => !done.includes(s))
    if (stages.length) {
      const latest = p.events.map(eventDay).sort().at(-1) ?? cityAsOf
      out.push({ field: 'stage', values: [{ source: 'C', asOf: latest, text: phase }, ...stages], shown: 'C' })
    }
  }
  if (locationConflicts.has(o.id) && p.gLot) {
    const g = sources.get('G')!
    const mine = p.cityAddress ?? p.address.road ?? p.address.lot
    if (!mine) throw new Error(`위치 충돌을 적을 시청 주소가 없습니다: ${o.id}`)
    out.push({ field: 'location', values: [{ source: 'C', asOf: cityAsOf, text: mine }, { source: 'G', asOf: g.asOf ?? g.retrieved, text: p.gLot }], shown: o.addressFrom ?? 'C' })
  }
  return out
}

// ── 사업 ──────────────────────────────────────────────────
const shapes: { type: 'Feature'; id: string; properties: { id: string; projectId: string; osmName: string }; geometry: { type: 'Polygon'; coordinates: Pt[][] } }[] = []

const projects: Project[] = normal.map((p) => {
  const o = overrides.get(p.id)
  if (!o) throw new Error(`연결표(project-overrides)에 없습니다: ${p.id}`)
  const { location, shapes: found } = locate(o, p)
  if (location.grade === 'outline') {
    const rings = found.map((s) => s.ring)
    location.buildingIds = buildings ? buildings.filter((b) => rings.some((r) => inRing(b.at, r))).map((b) => b.id) : previous.get(p.id)
  }
  for (const s of found) shapes.push({ type: 'Feature', id: s.id, properties: { id: s.id, projectId: p.id, osmName: s.osmName }, geometry: { type: 'Polygon', coordinates: [s.ring] } })
  const stage = stageOf(o.type, p.events, asOf, p.publicDeveloper)
  if (stage.track !== o.track) throw new Error(`추진 방식이 기준표와 다릅니다: ${p.id} ${stage.track}`)
  assertTrackKnown(p.id, o.type, stage.track, p.events)
  return {
    id: p.id,
    name: o.name,
    officialName: p.officialName,
    type: o.type,
    ...(o.subtype ? { subtype: o.subtype } : {}),
    location,
    areaM2: p.areaM2,
    units: p.units,
    builtYear: p.builtYear,
    farLimit: p.farLimit,
    developerKind: p.developerKind,
    events: p.events,
    stage,
    conflicts: conflictsOf(o, p, stage.phase),
    policies: [],
    links: p.links,
    checkedOn: p.checkedOn,
  }
})

// ── 제도 연결 (DATA_MODEL 10절) ─────────────────────────────
const policies = readJson<{ policies: Policy[] }>('data/curated/policies.json').policies
const lifeZone = new Set(normal.filter((p) => p.lifeZonePlan).map((p) => p.id))
const ordinance = policies.find((x) => x.id === 'ordinance-seongnam')!
const links: PolicyLink[] = []
const link = (policyId: string, p: Project, basis: PolicyLink['basis'], source: PolicyLink['source'], status: PolicyLink['status'] = 'confirmed') => {
  links.push({ policyId, projectId: p.id, basis, status, source })
  p.policies.push(policyId)
}
const LAW: Partial<Record<ProjectType, string>> = {
  redevelopment: 'law-urban-renewal', reconstruction: 'law-urban-renewal', 'residential-environment': 'law-urban-renewal',
  'special-zone': 'law-old-town',
  'urban-complex': 'law-public-housing', remodeling: 'law-housing',
  'street-housing': 'law-small-scale', 'small-scale': 'law-small-scale', 'management-area': 'law-small-scale',
}
for (const p of projects) {
  const cityEvent = (test: (e: Project['events'][number]) => boolean) => p.events.some((e) => e.source === 'C' && test(e))
  const law = LAW[p.type]
  if (law) link(law, p, 'type-rule', 'L')
  if (ordinance.appliesTo.includes(p.type)) link(ordinance.id, p, 'type-rule', 'L')
  // 계획 연결은 사건의 원천을 가리지 않는다. 연결의 원천은 그 사건의 원천이다(시청 것이 있으면 시청).
  for (const [ref, policyId] of [['2030', 'plan-2030'], ['2035-old-town', 'plan-2035-old-town']] as const) {
    const named = p.events.filter((e) => e.planRef === ref)
    const from = named.find((e) => e.source === 'C') ?? named[0]
    if (from) link(policyId, p, 'source-event', from.source)
  }
  if (p.type === 'special-zone' && p.events.some((e) => e.source === 'N2')) link('plan-2035-old-town', p, 'source-list', 'N2', 'review')
  if (cityEvent((e) => e.kind === 'lead-district-selected' || e.kind === 'lead-district-designated')) link('program-lead-district', p, 'source-event', 'C')
  if (p.subtype === 'life-zone' || lifeZone.has(p.id)) link('program-life-zone', p, 'source-event', 'C')
  if (p.type === 'management-area') link('program-small-area', p, 'source-event', 'C')
  if (p.type === 'remodeling') link('program-remodeling-support', p, 'source-list', 'RM')
  if (p.type === 'urban-complex') link('program-urban-complex', p, 'source-event', 'C')
}
const unknownPolicy = links.find((l) => !policies.some((x) => x.id === l.policyId))
if (unknownPolicy) throw new Error(`제도 자료에 없습니다: ${unknownPolicy.policyId}`)

// ── 동 표지 ────────────────────────────────────────────────
const pois = readGz<{ p: Pt; t: { name?: string; place?: string } }[]>('osm-pois.json.gz')
const boundaries = loadBoundaries()
const byDong = new Map<string, { dong: string; gu: string; point: Pt; count: number }>()
for (const p of projects.filter((x) => x.location.grade === 'dong')) {
  const { gu, dong } = p.location
  const found = byDong.get(dong)
  if (found) found.count++
  else {
    const rings = Object.entries(boundaries).find(([name]) => name.includes(gu))?.[1]
    if (!rings) throw new Error(`구 경계가 없습니다: ${gu}`)
    const poi = pois.find((q) => q.t.name === dong && /^(quarter|suburb|neighbourhood)$/.test(q.t.place ?? '') && rings.some((r) => inRing(q.p, r)))
    if (!poi) throw new Error(`동 표지점이 없습니다: ${dong}`)
    byDong.set(dong, { dong, gu, point: poi.p, count: 1 })
  }
}
const dongs = [...byDong.values()].sort((a, b) => a.dong.localeCompare(b.dong, 'ko'))

// ── 셈 ───────────────────────────────────────────────────
function tally<K extends string>(keys: readonly K[], values: K[]) {
  const out = Object.fromEntries(keys.map((k) => [k, 0])) as Record<K, number>
  for (const v of values) out[v] = (out[v] ?? 0) + 1
  return out
}
const TYPES: ProjectType[] = ['redevelopment', 'reconstruction', 'street-housing', 'special-zone', 'remodeling', 'management-area', 'residential-environment', 'small-scale', 'urban-complex']
const GRADES: LocationGrade[] = ['outline', 'point', 'dong', 'none']
const counts: ProjectFile['counts'] = {
  total: projects.length,
  byType: tally(TYPES, projects.map((p) => p.type)),
  byGrade: tally(GRADES, projects.map((p) => p.location.grade)),
  byPhase: tally<Phase | 'unknown'>([...PHASES, 'unknown'], projects.map((p) => p.stage.phase ?? 'unknown')),
}

writeJson(OUT, { generated: asOf, asOf, counts, projects } satisfies ProjectFile)
writeJson('public/data/project-shapes.geojson', { type: 'FeatureCollection', features: shapes })
writeJson('public/data/dongs.json', dongs)
writeJson('public/data/policies.json', { policies, links })
for (const name of ['sources.json', 'texts.json']) writeText(`public/data/${name}`, readText(`data/curated/${name}`))

// ── 기준값과 견주기 ─────────────────────────────────────────
const csvRows = (rel: string) => (has(rel) ? parseCsv(readText(rel)).length : null)
const cFile = 'data/source/seongnam-city-projects/projects.json'
const actual = {
  projects: { total: projects.length, fromCity: projects.filter((p) => p.id.startsWith('c-')).length, extra: projects.filter((p) => !p.id.startsWith('c-')).length },
  byType: counts.byType,
  byGu: tally(['수정구', '중원구', '분당구'], projects.map((p) => p.location.gu)),
  byTrack: tally(['association', 'public', 'undecided'], projects.map((p) => p.stage.track)),
  byGrade: counts.byGrade,
  byPhase: counts.byPhase,
  cityEvents: { ...stats, events: projects.reduce((n, p) => n + p.events.filter((e) => e.source === 'C').length, 0) },
  dongs: dongs.length,
  shapes: shapes.length,
  policies: policies.length,
  policyLinks: links.length,
  sourceRows: {
    C: has(cFile) ? readJson<unknown[]>(cFile).length : null,
    M: csvRows('data/source/molit-integrated/seongnam.csv'),
    G: csvRows('data/source/gg-general-redevelopment/seongnam.csv'),
    A: csvRows('data/source/seongnam-apartments/seongnam-apartments.csv'),
    R: csvRows('data/source/reb-apartment-complex/seongnam.csv'),
  },
}

const different: string[] = []
function compare(expected: unknown, got: unknown, key: string) {
  // 로컬 전용 원천이 없으면(null) 그 행 수는 견주지 않는다.
  if (got === null || got === undefined) return
  if (typeof expected === 'object' && expected) for (const [k, v] of Object.entries(expected)) compare(v, (got as Record<string, unknown>)[k], `${key}.${k}`)
  else if (expected !== got) different.push(`${key.slice(1)}: 기준 ${String(expected)} / 실제 ${String(got)}`)
}
compare(readJson('qa/baseline.json'), actual, '')

console.log(JSON.stringify({ counts, byTrack: actual.byTrack, byGu: actual.byGu, cityEvents: actual.cityEvents, dongs: dongs.length, shapes: shapes.length, policies: policies.length, links: links.length }))
console.log(`윤곽 건물 수: ${projects.filter((p) => p.location.grade === 'outline').map((p) => `${p.id} ${p.location.buildingIds?.length}`).join(', ')}`)
console.log(`면적 검사: ${projects.filter((p) => p.location.areaCheck).map((p) => `${p.id} ${p.location.areaCheck!.ratio}`).join(', ')}`)
console.log(`충돌: ${projects.flatMap((p) => p.conflicts.map((c) => `${p.id} ${c.field}`)).join(', ')}`)
if (different.length) {
  console.error(`기준값과 다릅니다\n${different.join('\n')}`)
  process.exit(1)
}
console.log('기준값과 같습니다')
