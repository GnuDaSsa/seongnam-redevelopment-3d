/**
 * docs/POLICY.md 의 「자동」 검사. 읽기만 한다. 실패는 모아서 한꺼번에 보여 준다.
 * 로컬 전용 원천(시청 projects.json 등)이 없어도 돌고, 원천이 필요한 항목은 「건너뜀」이라고 적는다.
 * 출력에는 걸린 위치와 종류만 적고 원문·이름·번호는 찍지 않는다(공개 로그).
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gunzipSync, gzipSync } from 'node:zlib'
import { NAME_LIMIT, compareCounts, copyCheck, grown, longNames, pieces } from './lib/copy-check.mjs'
import { fontProblems } from './lib/font-size.mjs'

const root = realpathSync(fileURLToPath(new URL('..', import.meta.url)))
const at = (p) => join(root, p)
const read = (p) => readFileSync(at(p), 'utf8')
const json = (p) => JSON.parse(read(p))
const walk = (dir) => (existsSync(dir) ? readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)])) : [])
const files = (dir) => walk(at(dir)).map((f) => relative(root, f)).filter((f) => !f.endsWith('.DS_Store'))

const failures = new Set()
const warnings = []
const skipped = []
let checks = 0
const passedRules = []
let current = ''
const rule = (name) => { current = name; passedRules.push(name) }
const check = (ok, message) => { checks++; if (!ok) failures.add(`[${current}] ${message}`); return ok }

/** 모든 객체를 돈다. visit(객체, 경로) */
const each = (value, visit, path = '') => {
  if (Array.isArray(value)) return value.forEach((v, i) => each(v, visit, `${path}[${v?.id ?? i}]`))
  if (value && typeof value === 'object') { visit(value, path); for (const [k, v] of Object.entries(value)) each(v, visit, `${path}.${k}`) }
}

const projectFile = json('public/data/projects.json')
const projects = projectFile.projects
const shapes = json('public/data/project-shapes.geojson').features
const dongs = json('public/data/dongs.json')
const sources = json('public/data/sources.json')
const policyFile = json('public/data/policies.json')
const normalized = json('data/normalized/projects.json')
const baseline = json('qa/baseline.json')
const dataFiles = ['public/data', 'data/curated', 'data/normalized'].flatMap(files)
const parsed = new Map(dataFiles.filter((f) => /\.(geo)?json$/.test(f)).map((f) => [f, json(f)]))

// ── 1. 자료 정직성 ──
rule('1.1·1.2 링크와 출처')
for (const p of projects) check(p.links?.length >= 1 && p.links.every((l) => /^https:\/\//.test(l.url)), `${p.id}: 원문 링크 없음`)
for (const [f, data] of parsed) each(data, (o, path) => {
  if (o.state === 'known') check(!!o.source && !!o.asOf, `${f}${path}: 값에 source·asOf 없음`)
})
check(sources.length >= 10, `sources.json 원천 ${sources.length}건(10건 이상이어야 한다)`)
for (const s of sources) check(s.provider && /^https:\/\//.test(s.url) && /^\d{4}-\d{2}-\d{2}$/.test(s.retrieved) && s.license, `원천 ${s.id}: 제공 기관·https 주소·받은 날·이용 조건 확인`)
const sourceIds = new Set(sources.map((s) => s.id))
for (const [f, data] of parsed) each(data, (o, path) => {
  if (o.state === 'known' || (o.kind && o.grade && o.source)) check(sourceIds.has(o.source), `${f}${path}: sources.json 에 없는 원천 ${o.source}`)
})

rule('1.3 0 과 모름')
const maybe = (v) => v?.state === 'missing' ? !!v.reason : v?.state === 'known' && v.value !== null && v.value !== ''
for (const p of [...projects, ...normalized.projects]) {
  for (const [name, v] of [['areaM2', p.areaM2], ['farLimit', p.farLimit], ...Object.entries(p.units ?? {}).map(([k, v]) => [`units.${k}`, v])]) {
    if (!check(maybe(v), `${p.id}.${name}: Maybe 모양이 아니다`) || v.state !== 'known') continue
    check(typeof v.value === 'number' && v.value > 0, `${p.id}.${name}: known 인데 0 이하이거나 숫자가 아니다`)
    for (const a of v.alternates ?? []) check(typeof a.value === 'number' && a.value > 0 && a.source && a.asOf, `${p.id}.${name}: 다른 값의 모양`)
  }
}

rule('1.4 원천끼리 다른 값')
for (const [id, field] of [['c-27033', 'units.planned'], ['c-27003', 'units.planned'], ['c-27002', 'area'], ['c-27029', 'location'], ['c-27030', 'location'], ['c-27006', 'completion']]) {
  const found = projects.find((p) => p.id === id)?.conflicts.find((c) => c.field === field)
  check(found && found.values.length >= 2 && found.values.every((v) => v.source && v.asOf && v.text), `${id}: 충돌 ${field} 이 없거나 모양이 틀렸다`)
}

rule('1.5 날짜 정밀도')
const LENGTH = { year: 4, month: 7, day: 10 }
for (const [f, data] of parsed) each(data, (o, path) => {
  if ('precision' in o) check(LENGTH[o.precision] === o.value?.length && /^\d{4}(-\d{2}){0,2}$/.test(o.value), `${f}${path}: 날짜 글과 precision 이 다르다`)
})

rule('1.6·3.x 금지 낱말과 추정 칸')
const BANNED = ['투자 유망', '유망', '호재', '저평가', '시세', '수익률', '수익', '프리미엄', '분담금', '사업성', '매수', '매도', '추천', '재건축 가능', '재개발 가능', '예상 준공', '지연']
const FIXED = '공개 자료를 모은 참고용 지도이며 투자 판단 자료가 아닙니다.'
const wordFiles = [...files('src').filter((f) => /\.(tsx?|css|html|json)$/.test(f)), ...dataFiles, 'index.html']
for (const f of wordFiles) {
  const lines = read(f).replaceAll(FIXED, '').replaceAll('투자 판단', '').split('\n')
  lines.forEach((line, i) => {
    for (const word of BANNED) check(!line.includes(word), `${f}:${i + 1}: 금지 낱말 「${word}」`)
  })
}
for (const [f, data] of parsed) each(data, (o, path) => {
  for (const k of Object.keys(o)) check(!/estimated|forecast|progress/i.test(k), `${f}${path}: 추정 칸 ${k}`)
})

rule('1.9 기준 건수')
const tally = (key) => projects.reduce((n, p) => ({ ...n, [key(p)]: (n[key(p)] ?? 0) + 1 }), {})
const same = (name, actual, expected) => {
  const keys = new Set([...Object.keys(actual), ...Object.keys(expected)])
  for (const k of keys) check((actual[k] ?? 0) === (expected[k] ?? 0), `${name}.${k}: 자료 ${actual[k] ?? 0}, 기준값 ${expected[k] ?? 0}`)
}
const fromCity = projects.filter((p) => p.id.startsWith('c-')).length
same('projects', { total: projects.length, fromCity, extra: projects.length - fromCity }, baseline.projects)
same('byType', tally((p) => p.type), baseline.byType)
same('byGu', tally((p) => p.location.gu), baseline.byGu)
same('byTrack', tally((p) => p.stage.track), baseline.byTrack)
same('byGrade', tally((p) => p.location.grade), baseline.byGrade)
same('byPhase', tally((p) => p.stage.phase ?? 'unknown'), baseline.byPhase)
same('cityEvents', normalized.stats, baseline.cityEvents)
same('sourceRows', Object.fromEntries(sources.filter((s) => s.id in baseline.sourceRows).map((s) => [s.id, s.rows])), baseline.sourceRows)
same('기타', { dongs: dongs.length, shapes: shapes.length, policies: policyFile.policies.length, policyLinks: policyFile.links.length },
  { dongs: baseline.dongs, shapes: baseline.shapes, policies: baseline.policies, policyLinks: baseline.policyLinks })
same('counts.byGrade', tally((p) => p.location.grade), projectFile.counts.byGrade)
check(projectFile.counts.total === projects.length, 'projects.json 의 counts.total 이 실제와 다르다')

rule('1.10 원천 나이')
for (const s of sources) {
  const days = Math.floor((Date.now() - Date.parse(s.retrieved)) / 864e5)
  if (days > 120) warnings.push(`원천 ${s.id}: 받은 지 ${days}일. 갱신 대상`)
}

rule('1.12·2.1·3.3·3.5 꼭 있어야 하는 글')
const screen = files('src').filter((f) => /\.tsx?$/.test(f) && !f.includes('.test.') && !f.startsWith('src/dev/')).map(read).join('\n')
for (const words of ['법정 경계 아님', '투자 판단 자료가 아닙니다', 'OpenStreetMap', '모든 정비사업이 들어 있다는 보장이 없습니다']) check(screen.includes(words), `화면에서 「${words}」 문구가 사라졌다`)
for (const f of ['src/components/Panel.tsx', 'src/components/SourcesDialog.tsx']) check(read(f).includes(FIXED), `${f}: 참고용 고정 문장이 없다`)
const tables = policyFile.policies.filter((p) => p.table)
check(tables.length > 0 && tables.every((p) => p.table.warning.includes('정해지는 것은 아닙니다')), '조례 기간 표의 주의 문장이 없다')
// 변수 이름은 따지지 않는다. 실제로 보이는지는 브라우저 시나리오(#27)가 본다.
check(/\btable\??\.warning\b/.test(screen), '기간 표의 주의 문장을 화면에 그리지 않는다')
check(read('src/components/Panel.tsx').includes('점선 윤곽은 법정 경계가 아닙니다'), 'src/components/Panel.tsx: 「점선 윤곽은 법정 경계가 아닙니다」 문장이 없다')

// docs/contracts/08-review-r1.md: 자료·모형 고침이 되돌아가지 않는지
rule('1.9 검토 반영 자료(계약 08)')
for (const p of projects) check(['association', 'public', 'undecided'].includes(p.stage.track), `${p.id}: 모르는 시행 방식 값`)
for (const [id, date] of [['c-27031', '2024-04-29'], ['c-27002', '2026-03-11'], ['c-27033', '2021-01-11'], ['c-27029', '2021-01-11']]) {
  check(projects.find((p) => p.id === id)?.stage.steps.find((s) => s.id === 'developer')?.date?.value === date, `${id}: 사업시행자 지정 칸 날짜가 ${date} 가 아니다`)
}
const plan2030 = policyFile.links.filter((l) => l.policyId === 'plan-2030')
check(plan2030.length === 17, `plan-2030 연결 ${plan2030.length}건(17건이어야 한다)`)
for (const id of ['g-seonkyung2', 'g-cheonggu', 'g-ilseong', 'g-hwangsong', 'g-doosan', 'g-hanshin', 'g-nongol']) {
  check(plan2030.find((l) => l.projectId === id)?.source === 'G', `${id}: plan-2030 연결(원천 G)이 없다`)
}
// 신흥3 시공자 선정의 근거는 그 기사 원천(N3)이다(#20).
const contractor = projects.find((p) => p.id === 'c-27031')?.events.filter((e) => e.kind === 'contractor-selected' && e.source !== 'C') ?? []
check(contractor.length === 1 && contractor[0].source === 'N3', 'c-27031: 시공자 선정의 근거 원천이 N3 이 아니다')
const far = projects.find((p) => p.id === 'c-13072')?.farLimit
check(far && ![far, ...(far.alternates ?? [])].some((v) => v.value === 30.96), 'c-13072: 용적률 칸에 건폐율 값이 있다')

// ── 2. 경계와 위치 ──
rule('2.2·2.4·2.5 등급별 도형')
const byId = new Map(projects.map((p) => [p.id, p]))
for (const s of shapes) {
  const id = String(s.id ?? s.properties?.id)
  const owner = byId.get(s.properties?.projectId)
  check(/^(way|relation)\/\d+$/.test(id), `도형 ${id}: OSM 번호가 아니다`)
  check(owner?.location.grade === 'outline' && owner.location.shapeIds?.includes(id), `도형 ${id}: outline 사업의 것이 아니다`)
}
const shapeIds = new Set(shapes.map((s) => String(s.id ?? s.properties?.id)))
for (const p of projects) {
  const l = p.location
  if (l.grade === 'dong' || l.grade === 'none') check(!l.anchor && !l.shapeIds && !l.buildingIds, `${p.id}: ${l.grade} 등급에 좌표·도형·건물이 있다`)
  if (l.grade === 'point') check(l.anchor && !l.shapeIds && !l.buildingIds, `${p.id}: point 등급에 좌표가 없거나 도형·건물이 있다`)
  if (l.grade === 'outline') check(l.shapeIds?.length && l.shapeIds.every((id) => shapeIds.has(id)), `${p.id}: outline 도형 없음`)
}

rule('2.3 점선 윤곽')
const mapCode = files('src/map').filter((f) => !f.includes('.test.')).map(read).join('\n')
const areaLines = mapCode.split('addLayer(').filter((l) => /type: 'line'/.test(l) && /'project-areas'/.test(l))
check(areaLines.length > 0 && areaLines.every((l) => l.includes('line-dasharray')), '단지 윤곽 선 레이어에 line-dasharray 가 없다')

rule('2.7·2.8 면적 검사와 좌표 범위')
for (const p of projects.filter((p) => p.location.grade === 'outline')) {
  const ratio = p.location.areaCheck?.ratio
  if (ratio === undefined) check(p.location.method === 'complex' && p.areaM2.state === 'missing', `${p.id}: 면적 검사가 없다`)
  else check(ratio >= 0.6 && ratio <= 1.25, `${p.id}: 면적 비 ${ratio}`)
}
const inside = ([x, y]) => x >= 127.02 && x <= 127.2 && y >= 37.33 && y <= 37.482
const coords = (c, where) => (typeof c[0] === 'number' ? check(inside(c), `${where}: 성남 범위 밖 좌표`) : c.forEach((v) => coords(v, where)))
projects.forEach((p) => p.location.anchor && coords(p.location.anchor, p.id))
dongs.forEach((d) => coords(d.point, `동 ${d.dong}`))
shapes.forEach((s) => coords(s.geometry.coordinates, String(s.id ?? s.properties?.id)))

rule('2.9 같은 원천 주소와 동 대조')
const addressOwner = new Map()
for (const p of projects) {
  for (const value of [p.location.address.road, p.location.address.lot].filter(Boolean).flatMap((v) => v.split(', '))) {
    const owner = addressOwner.get(value)
    check(!owner || owner === p.id, `${p.id}: ${owner} 와 같은 원천 주소를 쓴다`)
    addressOwner.set(value, p.id)
  }
}
// 점이 말한 법정동의 지번점(지번 좌표 자료)에서 250m 넘게 떨어지면 다른 곳을 찍은 것이다.
const lotPoints = new Map()
for (const line of read('data/source/jibun-location/lot-points.csv').trim().split('\n').slice(1)) {
  const [dong, , , , , lon, lat] = line.split(',')
  if (!lotPoints.has(dong)) lotPoints.set(dong, [])
  lotPoints.get(dong).push([Number(lon), Number(lat)])
}
const metres = (a, b) => Math.hypot((a[0] - b[0]) * 88500, (a[1] - b[1]) * 111000)
const unchecked = new Set()
let compared = 0
for (const p of projects.filter((p) => p.location.anchor)) {
  const points = lotPoints.get(p.location.dong)
  if (!points) { unchecked.add(p.location.dong); continue }
  compared++
  const nearest = Math.min(...points.map((q) => metres(p.location.anchor, q)))
  check(nearest <= 250, `${p.id}: 점이 ${p.location.dong} 지번점에서 ${Math.round(nearest)}m 떨어져 있다`)
}
if (unchecked.size) skipped.push(`2.9 동 대조: 지번점이 없는 동(${[...unchecked].join('·')})의 점·윤곽. 대조한 것 ${compared}곳`)

// ── 4·5. 개인정보와 공개 저장소 ──
/** 전화·이메일·담당자 이름·비밀값. 걸린 값은 찍지 않는다. */
const PRIVATE = [
  ['전화번호 모양', /(?<![\w.\-/])(?:(?:\+82[- ]?|0)(?:2|[3-6]\d|70)[-) ]\s?\d{3,4}-\d{4}|01[016-9][-. ]?\d{3,4}[-. ]?\d{4})(?![\w\-]|\.\d)/],
  ['이메일 모양', /(?<![\w.+-])(?!noreply@)[\w.+-]+@(?!users\.noreply\.github\.com)(?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,}(?![\w-])/],
  ['담당자·대표 이름', /(?:담당자|조합장|위원장|대표자|성명)["']?\s*[:：=]\s*["']?[가-힣]{2,4}(?![가-힣])/],
  ['비밀값 모양', /AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_\w{30,}|sk-[A-Za-z0-9_-]{24,}|AIza[0-9A-Za-z_-]{35}|-----BEGIN [A-Z ]*PRIVATE KEY-----|(?:api[_-]?key|secret|password|access[_-]?token)["']?\s*[:=]\s*["'][A-Za-z0-9_\-+/=]{12,}["']/i],
]
const privateIn = (text, where) => {
  for (const [name, pattern] of PRIVATE) {
    const found = pattern.exec(text)
    check(!found, `${where}${found ? `:${text.slice(0, found.index).split('\n').length}` : ''}: ${name}`)
  }
}

rule('4.1 화면·자료의 개인정보')
for (const f of [...wordFiles, ...files('public').filter((f) => /\.svg$/.test(f))]) privateIn(read(f), f)
for (const [f, data] of parsed) each(data, (o, path) => {
  for (const k of Object.keys(o)) check(!/담당자|조합장|위원장|성명|대표자|phone|^tel$|e-?mail|manager/i.test(k), `${f}${path}: 개인정보 칸 ${k}`)
})

const FORBIDDEN = [
  /^data\/source\/seongnam-city-projects\/(?!SOURCE\.md$)/, /^data\/source\/gg-general-redevelopment\/(?!SOURCE\.md$)/,
  /^data\/local\//, /^public\/data-local\//, /(^|\/)drive-[^/]*\.bin$/, /(^|\/)minslab(\/|$)|minslab[^/]*\.(csv|json|js|ts|html)$/i,
  /thejutaek/i, /(^|\/)\.env(\..*)?$/, /^qa\/reviews\//, /^qa\/verify\.json$/,
  /\.(hwpx?|pdf|xlsx?|zip|shp|dbf|pem|key)$/i,
]
const forbidden = (path) => FORBIDDEN.some((p) => p.test(path))

const git = (args, options = {}) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 29, stdio: ['pipe', 'pipe', 'ignore'], ...options })
const tryGit = (args) => { try { return git(args) } catch { return null } }
const top = tryGit(['rev-parse', '--show-toplevel'])?.trim()
const isRepo = !!top && realpathSync(top) === root
const hasCommits = isRepo && tryGit(['rev-parse', '--verify', '-q', 'HEAD']) !== null

// 5.2 원문 대조 준비: 원천이 로컬에 있을 때만. 판정은 lib/copy-check.mjs, 이름은 자료에서 읽는다.
const CITY = 'data/source/seongnam-city-projects/projects.json'
const texts = json('public/data/texts.json')
const nameFields = [
  ...policyFile.policies.map((p) => [`policies.json ${p.id}.name`, p.name]),
  // 제공 기관은 저작권 표시라 줄이지 않는다. 「 · 」로 나열한 기관을 하나씩 센다.
  ...sources.flatMap((s) => [[`sources.json ${s.id}.title`, s.title], ...s.provider.split(' · ').map((name) => [`sources.json ${s.id}.provider`, name])]),
  ...projects.flatMap((p) => [['name', p.name], ['officialName', p.officialName], ['gu', p.location.gu], ['dong', p.location.dong], ['adminDong', p.location.adminDong], ...Object.entries(p.location.address)].map(([k, v]) => [`projects.json ${p.id}.${k}`, v])),
  ...Object.entries({ ...texts.types, ...texts.steps }).map(([k, t]) => [`texts.json ${k}.name`, t.name]),
].filter(([, text]) => text).map(([where, text]) => ({ where, text }))
const names = nameFields.map((f) => f.text)
const copy = existsSync(at(CITY)) ? copyCheck(json(CITY).flatMap((row) => (row.history ?? []).map((text) => ({ id: row.id, text }))), names) : null
/** 걸린 곳과 길이만 적는다. 원문은 찍지 않는다. */
const copied = (text, where) => {
  for (const h of copy?.find(text) ?? []) check(false, `${where}: 원천 이력 글(시청 사업 ${h.id}, 겹침 ${h.length}자 / 줄 ${h.lineLength}자)`)
}
/** 자료는 문자열 하나씩 견준다. 이어 붙이면 칸과 칸 사이가 문장이 된다. */
const copiedData = (value, where, path = '') => {
  if (typeof value === 'string') copied(value, `${where}${path}`)
  else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) copiedData(v, where, `${path}.${v?.id ?? k}`)
}
/** 5.2 가 정한 자료 폴더. 그 밖(문서·코드)은 파일마다 걸린 조각 수가 기준값보다 늘지 않아야 한다. */
const DATA_DIRS = /^(public\/data|data\/curated|data\/normalized)\//
const outside = {}
rule('5.2 원천 이력 문장')
for (const { where, length } of longNames(nameFields)) check(false, `${where}: 이름 칸의 글 ${length}자(${NAME_LIMIT}자까지)`)
if (copy) for (const [f, data] of parsed) copiedData(data, f)
else skipped.push('5.2 원천 이력 문장 대조(자료 폴더와 그 밖의 파일·이력): 원본 없음, 건너뜀')

rule('5.3 허용한 칸만')
const words = (s) => s.split(/\s+/)
const MAYBE = 'state value source asOf alternates reason'
const TYPES = 'redevelopment reconstruction street-housing small-scale management-area residential-environment special-zone urban-complex remodeling'
const STEPS = 'plan diagnosis zone committee association developer council review project-plan management-plan relocation construction completion transfer'
const UNITS = 'units existing planned sale rental unspecified officetel'
const EVENT = 'events kind date precision endDate ongoing reportedOn change planned result planRef party noticeNo source grade'
const POLICY = `policies id kind name summary effective ${MAYBE} facts label article table caption warning columns rows url checkedOn appliesTo`
const SOURCE = 'id title provider url retrieved asOf license grade inRepo rows'
const TEXTS = `types name intro steps stepsByType plain ${TYPES} ${STEPS}`
const KEYS = {
  'public/data/projects.json': `generated asOf counts total byType ${TYPES} byGrade outline point dong none byPhase plan zone body approval works done unknown
    projects id name officialName type subtype location grade method gu adminDong address lot road landmark direction anchor shapeIds buildingIds areaCheck osmM2 sourceM2 ratio lotError p50 p90 samples note sources
    areaM2 ${MAYBE} ${UNITS} builtYear farLimit developerKind ${EVENT} stage track step phase status latest diagnosis steps changes conflicts field values text shown policies links url checkedOn`,
  'public/data/policies.json': `${POLICY} links policyId projectId basis status`,
  'public/data/sources.json': SOURCE,
  'public/data/texts.json': TEXTS,
  'public/data/dongs.json': 'dong gu point count',
  'public/data/project-shapes.geojson': 'type features id properties projectId osmName geometry coordinates',
  'data/curated/sources.json': SOURCE,
  'data/curated/texts.json': TEXTS,
  'data/curated/policies.json': `checkedOn ${POLICY}`,
  'data/curated/location-links.json': 'links projectId method dong lot evidence road namePrefix osm poi direction note conflicts',
  'data/curated/project-overrides.json': 'projects id name type track gu dong subtype adminDong g m addressFrom',
  'data/curated/added-events.json': 'checkedOn events projectId kind date party source url',
  'data/curated/extra-projects.json': 'checkedOn projects id officialName name type gu dong source url events kind date unitsUnspecified reportedOn result',
  'data/normalized/projects.json': `stats lines skipped split deduped events projects id officialName address lot road landmark direction addressSources areaM2 ${MAYBE} ${UNITS} builtYear farLimit developerKind publicDeveloper sourceStages ${EVENT} links url checkedOn gLot cityAddress text lifeZonePlan`,
}
for (const f of dataFiles) {
  if (!check(f in KEYS && parsed.has(f), `${f}: 허용 목록에 없는 자료 파일`)) continue
  const allowed = new Set(words(KEYS[f]))
  each(parsed.get(f), (o, path) => {
    for (const k of Object.keys(o)) check(allowed.has(k), `${f}${path}: 허용하지 않은 칸 ${k}`)
  })
}

rule('5.4 첨부·이미지')
for (const [f, data] of parsed) each(data, (o, path) => check(!('attachments' in o), `${f}${path}: attachments 칸`))
// public 의 그림은 앱 아이콘과, map:build 가 지형 원천에서 만든 지형 타일(z/x/y.png)뿐이다.
for (const f of files('public')) {
  check(!/\.(hwpx?|pdf)$/i.test(f), `${f}: 문서 첨부`)
  if (/\.(png|jpe?g|gif|webp|bmp|tiff?|svg)$/i.test(f)) check(f === 'public/icon.svg' || /^public\/tiles\/dem\/\d+\/\d+\/\d+\.png$/.test(f), `${f}: 아이콘·지형 타일이 아닌 그림`)
}

rule('5.1·5.5 추적 파일과 전체 이력')
if (!isRepo) skipped.push('5.1·5.5·5.7 추적 파일·이력 검사: git 저장소가 아님')
else {
  const tracked = git(['ls-files', '-z']).split('\0').filter(Boolean)
  for (const f of tracked) check(!forbidden(f), `추적 파일에 금지 경로: ${f}`)
  // 무시되지 않은 미추적 파일은 다음 add 로 올라가므로 추적 파일과 똑같이 본다. 링크는 내용이 올라가지 않는다.
  const untracked = git(['ls-files', '-z', '--others', '--exclude-standard']).split('\0').filter((f) => f && lstatSync(at(f), { throwIfNoEntry: false })?.isFile())
  for (const f of untracked) check(!forbidden(f), `미추적 파일에 금지 경로(무시되지 않음): ${f}`)

  /** 로컬 전용 원천은 이름을 바꿔 올려도 잡는다. */
  const G_HEADER = ['시군명', '사업단계', '사업유형', '정비구역명'].join(',')
  const binary = (buffer) => buffer.subarray(0, 8000).includes(0)
  const inspect = (buffer, path, where, current = false) => {
    let body = buffer
    if (path.endsWith('.gz')) body = gunzipSync(buffer)
    if (binary(body) || path === 'package-lock.json') return
    const text = body.toString('utf8')
    privateIn(text, where)
    check(!text.includes(G_HEADER), `${where}: 경기도 원천 CSV 의 머리줄`)
    check(!(/"history"\s*:\s*\[/.test(text) && /"attachments"\s*:\s*\[/.test(text)), `${where}: 시청 원본 모양의 JSON`)
    if (!copy) return
    if (!DATA_DIRS.test(path)) {
      // 이력의 것은 아래에서 커밋 앞뒤를 견준다.
      const count = current ? pieces(copy, text) : 0
      if (count) outside[path] = count
      return
    }
    if (/\.(geo)?json$/.test(path)) { try { copiedData(JSON.parse(text), where); return } catch { /* 깨진 JSON 은 글로 본다 */ } }
    copied(text, where)
  }
  // 이력에서는 여기서 본 것과 내용이 같은 것만 건너뛴다(고치고 아직 커밋하지 않은 파일의 커밋본은 다시 본다).
  const seen = new Set()
  for (const f of [...tracked, ...untracked]) if (existsSync(at(f))) {
    const buffer = readFileSync(at(f))
    seen.add(createHash('sha1').update(`blob ${buffer.length}\0`).update(buffer).digest('hex'))
    inspect(buffer, f, f, true)
  }
  if (copy) {
    rule('5.2 원천 이력 문장')
    const { over, under } = compareCounts(outside, baseline.copied.files)
    for (const f of over) check(false, `${f.file}: 원천 이력 글 조각 ${f.count}개(기준값 ${f.allowed}). 옮겨 적은 글을 지운다`)
    for (const f of under) warnings.push(`${f.file}: 원천 이력 글 조각이 ${f.allowed} → ${f.count} 로 줄었다. qa/baseline.json 의 copied.files 를 낮춘다`)
  }

  if (hasCommits) {
    if (git(['rev-parse', '--is-shallow-repository']).trim() === 'true') skipped.push('5.1 전체 이력: 얕은 복제라 받은 커밋만 검사함')
    for (const f of new Set(git(['-c', 'core.quotePath=false', 'log', '--all', '-m', '--name-only', '--pretty=format:']).split('\n').filter(Boolean))) check(!forbidden(f), `이력에 금지 경로: ${f}`)

    // 이력의 모든 내용(지금 파일과 같은 것은 위에서 봤다)
    const objects = git(['-c', 'core.quotePath=false', 'rev-list', '--all', '--objects']).split('\n').filter(Boolean).map((l) => [l.slice(0, 40), l.slice(41)])
    const names = new Map(objects.filter(([id, path]) => path && !seen.has(id)))
    const batch = git(['cat-file', '--batch'], { input: Buffer.from([...names.keys()].join('\n')), encoding: null })
    for (let offset = 0; offset < batch.length;) {
      const end = batch.indexOf(10, offset)
      const [id, type, size] = batch.subarray(offset, end).toString().split(' ')
      if (type === 'blob') inspect(batch.subarray(end + 1, end + 1 + Number(size)), names.get(id), `이력 ${id.slice(0, 7)} ${names.get(id)}`)
      offset = end + 2 + Number(size)
    }
    // 원천 파일과 내용이 같은 것이 이력에 있는지
    const all = new Set(objects.map(([id]) => id))
    const locals = ['data/source/seongnam-city-projects', 'data/source/gg-general-redevelopment', 'data/local', 'data/source/basemap'].flatMap(files)
      .filter((f) => forbidden(f))
    if (!locals.length) skipped.push('5.1 로컬 전용 파일과 내용 대조: 원천이 이 환경에 없음')
    else git(['hash-object', ...locals]).split('\n').filter(Boolean).forEach((id, i) => check(!all.has(id), `${locals[i]} 와 같은 내용이 이력에 있다`))

    // 기준 커밋 뒤의 커밋은 자료 폴더 밖 파일의 조각 수를 늘리지 못한다(늘렸다가 지운 것도 남는다).
    if (copy) {
      rule('5.2 원천 이력 문장')
      const { since } = baseline.copied
      if (git(['rev-parse', '--is-shallow-repository']).trim() === 'true') skipped.push('5.2 커밋별 조각 수: 얕은 복제')
      else if (check(tryGit(['cat-file', '-e', `${since}^{commit}`]) !== null, 'qa/baseline.json 의 copied.since 커밋이 없다')) {
        const log = git(['-c', 'core.quotePath=false', 'log', '--all', `^${since}`, '--diff-merges=first-parent', '--raw', '--no-abbrev', '-M', '--format=%x01%h'])
        const count = (blob) => {
          const buffer = git(['cat-file', 'blob', blob], { encoding: null })
          return binary(buffer) ? 0 : pieces(copy, buffer.toString('utf8'))
        }
        const skip = (path) => DATA_DIRS.test(path) || path === 'package-lock.json' || /\.(gz|png|woff2|bin)$/.test(path)
        for (const g of grown(log, count, skip)) check(false, `커밋 ${g.commit} ${g.path}: 원천 이력 글 조각 ${g.was} → ${g.now}`)
      }
    }

    rule('5.7 커밋 글과 작성자')
    for (const entry of git(['log', '--all', '--format=%h%x00%ae%x00%ce%x00%an %cn%x00%B%x01']).split('\x01').filter((e) => e.trim())) {
      const [id, author, committer, , message] = entry.trim().split('\0')
      for (const email of new Set([author, committer])) check(/^noreply@|@users\.noreply\.github\.com$/.test(email), `커밋 ${id}: 작성자 이메일이 noreply 주소가 아니다(기기 이름·개인 주소가 공개된다)`)
      privateIn(message ?? '', `커밋 ${id} 글`)
      copied(message ?? '', `커밋 ${id} 글`)
    }
  } else skipped.push('5.1 전체 이력: 커밋이 없음')
}

rule('5.6 무시 목록')
for (const f of ['qa/reviews/r1.json', 'qa/verify.json', '.env', CITY, 'data/source/gg-general-redevelopment/seongnam.csv', 'data/local/x', 'public/data-local/x']) {
  const ignored = isRepo ? tryGit(['check-ignore', '-q', '--no-index', f]) !== null : null
  if (ignored === null) { skipped.push('5.6 .gitignore 검사: git 저장소가 아님'); break }
  check(ignored, `.gitignore 가 ${f} 를 막지 않는다`)
}

// ── 화면 코드 ──
rule('4.3·6.1 분석 도구와 작은 글자')
check(!/sendBeacon|google-analytics|googletagmanager/.test(screen), '사용 기록을 보내는 코드가 있다')
for (const f of files('src').filter((f) => /\.(css|tsx?)$/.test(f) && !f.includes('.test.'))) {
  checks++
  for (const { line, reason } of fontProblems(read(f))) check(false, `${f}:${line}: ${reason}`)
}

rule('6.9 첫 화면 JS')
let weight = ''
if (check(existsSync(at('dist/index.html')), 'dist 가 없다. npm run build 를 먼저 돌린다')) {
  const html = read('dist/index.html')
  const zipped = (f) => gzipSync(readFileSync(at(`dist/${f}`))).length / 1000
  const first = [...html.matchAll(/(?:src|href)="\.\/(assets\/[^"]+\.m?js)"/g)].map((m) => zipped(m[1]))
  const kb = first.reduce((a, b) => a + b, 0)
  check(first.length > 0, '첫 화면 JS 를 찾지 못했다')
  check(kb <= 450, `첫 화면 JS ${kb.toFixed(0)}KB, 상한 450KB`)
  const worker = files('dist/assets').filter((f) => /worker.*\.m?js$/.test(f)).reduce((n, f) => n + zipped(f.slice(5)), 0)
  weight = `첫 화면 JS(index.html 이 부르는 것) ${kb.toFixed(0)}KB · 지도 워커까지 ${(kb + worker).toFixed(0)}KB`
  if (kb + worker > 450) warnings.push(`지도 워커까지 더하면 ${(kb + worker).toFixed(0)}KB 로 450KB 를 넘는다(대피지도와 같이 index.html 이 부르는 JS 로 판정)`)
}

if (Object.keys(outside).length) warnings.push(`자료 폴더 밖 ${Object.keys(outside).length}개 파일에 시청 이력과 같은 조각 ${Object.values(outside).reduce((a, b) => a + b, 0)}개(기준값까지 허용)`)
skipped.forEach((s) => console.log(`건너뜀  ${s}`))
warnings.forEach((w) => console.log(`경고  ${w}`))
if (weight) console.log(weight)
const list = [...failures]
list.slice(0, 30).forEach((f) => console.log(`실패  ${f}`))
if (list.length > 30) console.log(`… 그 밖 ${list.length - 30}건`)
console.log(list.length ? `정책 검사 실패 ${list.length}건 (규칙 ${new Set(passedRules).size}묶음, 확인 ${checks}번)` : `정책 검사 통과 · 사업 ${projects.length}곳 · 규칙 ${new Set(passedRules).size}묶음, 확인 ${checks}번`)
process.exit(list.length ? 1 : 0)
