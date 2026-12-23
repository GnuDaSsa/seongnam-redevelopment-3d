// npm run data:update — 시청 자료를 받아 견주고, 멈출 까닭이 없으면 반영한다. docs/contracts/07-data-update.md
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { root } from '../lib/geo.ts'
import type { CityRow } from './city-parse.ts'
import { compare, exitCode, EXIT, hasChanges, report, type Known, type RemodelProject } from './compare.ts'
import { fetchCity, type Fetched } from './fetch-city.ts'
import { has, loadOverrides, path, readJson, readText, writeJson, writeText, type NormalFile } from './shared.ts'
import type { ProjectEvent, SourceInfo } from '../../src/model/types.ts'

const C_FILE = 'data/source/seongnam-city-projects/projects.json'
const C_NOTE = 'data/source/seongnam-city-projects/SOURCE.md'
const EXTRA = 'data/curated/extra-projects.json'
const SOURCES = 'data/curated/sources.json'
/** normalize 가 읽는 다른 원천. 없으면 새 자료가 반영되지 않는다. */
const NEEDED = ['data/source/gg-general-redevelopment/seongnam.csv', 'data/source/molit-integrated/seongnam.csv']
/** 반영 전에 남기고, 실패하면 되돌리는 것 */
const KEPT = [C_FILE, C_NOTE, EXTRA, SOURCES, 'data/normalized/projects.json', 'public/data', 'src/assets/pretendard-subset.woff2']
/** 다른 원천을 다시 볼 간격(일). N3 은 지난 기사 한 건이라 다시 보지 않는다. 원천의 공표 주기를 확인한 값이 아니라 여기서 정한 값이다. */
const CYCLE: Record<string, number> = { M: 120, G: 120, A: 180, R: 180, O: 180, L: 90, N2: 30, B: 365, J: 180 }

type Extra = { checkedOn: string; projects: (RemodelProject & { source: string; checkedOn?: string })[] }

const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date())

function due(sources: SourceInfo[], date: string): string[] {
  const list = sources.flatMap((s) => {
    const days = Math.floor((Date.parse(date) - Date.parse(s.retrieved)) / 86_400_000)
    return CYCLE[s.id] && days >= CYCLE[s.id] ? [`${s.id}(받은 지 ${days}일, 주기 ${CYCLE[s.id]}일)`] : []
  })
  return list.length ? [`다시 볼 때가 된 다른 원천: ${list.join(', ')}`] : []
}

async function load(from: string | undefined): Promise<Fetched & { folder: string }> {
  if (from) {
    const dir = resolve(from)
    const read = <T>(name: string) => JSON.parse(readFileSync(join(dir, name), 'utf8')) as T
    return {
      folder: dir,
      city: read<CityRow[]>('projects.json'),
      remodel: existsSync(join(dir, 'remodeling.json')) ? read('remodeling.json') : null,
      problems: existsSync(join(dir, 'problems.json')) ? read('problems.json') : [],
    }
  }
  const fetched = await fetchCity((line) => console.log(line))
  const folder = mkdtempSync(join(tmpdir(), 'city-update-'))
  writeFileSync(join(folder, 'projects.json'), JSON.stringify(fetched.city, null, 1))
  if (fetched.remodel) writeFileSync(join(folder, 'remodeling.json'), JSON.stringify(fetched.remodel, null, 1))
  writeFileSync(join(folder, 'problems.json'), JSON.stringify(fetched.problems, null, 1))
  return { ...fetched, folder }
}
function backup(date: string): string {
  let dir = `data/local/history/${date}`
  for (let n = 2; existsSync(path(dir)); n++) dir = `data/local/history/${date}-${n}`
  for (const file of KEPT.filter(has)) cpSync(path(file), path(`${dir}/${file}`), { recursive: true })
  return dir
}
function restore(dir: string) {
  for (const file of KEPT.filter((f) => has(`${dir}/${f}`))) {
    if (file === 'public/data') for (const name of readdirSync(path(file))) rmSync(path(`${file}/${name}`), { recursive: true })
    cpSync(path(`${dir}/${file}`), path(file), { recursive: true })
  }
}

/** 확인한 날을 적는다. */
function stamp(date: string, remodelChecked: boolean) {
  const sources = readJson<SourceInfo[]>(SOURCES)
  for (const s of sources.filter((x) => x.id === 'C' || (x.id === 'RM' && remodelChecked))) {
    s.retrieved = date
    s.asOf = date
  }
  writeJson(SOURCES, sources)
  writeText(C_NOTE, readText(C_NOTE).replace(/^- 받은 날: \d{4}-\d{2}-\d{2}/m, `- 받은 날: ${date}`))
}

function step(script: string): { ok: boolean; output: string } {
  const run = spawnSync('npm', ['run', '--silent', script], { cwd: root, encoding: 'utf8' })
  const output = `${run.stdout ?? ''}${run.stderr ?? ''}`
  process.stdout.write(output)
  return { ok: run.status === 0, output }
}

/** normalize → build → font. 기준값만 다르면 반영을 두고 알린다. 그 밖의 실패는 되돌린다. */
function rebuild(saved: string): { code: number; notes: string[] } {
  const fail = (what: string) => {
    restore(saved)
    return { code: EXIT.failed, notes: [`${what} 실패. 이전 판으로 되돌렸다.`] }
  }
  if (!step('data:normalize').ok) return fail('data:normalize')
  const build = step('data:build')
  const at = build.output.indexOf('기준값과 다릅니다')
  if (!build.ok && at < 0) return fail('data:build')
  if (!step('font:build').ok) return fail('font:build')
  if (at < 0) return { code: EXIT.changed, notes: [] }
  const lines = build.output.slice(at).split('\n').slice(1).filter((l) => l.includes('기준'))
  return { code: EXIT.baseline, notes: [`qa/baseline.json 갱신 필요(까닭을 docs/decisions.md 에): ${lines.join(' · ')}`] }
}

async function main(): Promise<number> {
  const { values } = parseArgs({ options: { 'dry-run': { type: 'boolean' }, touch: { type: 'boolean' }, from: { type: 'string' } } })
  const dry = values['dry-run'] ?? false
  const missing = [C_FILE, ...(dry ? [] : NEEDED)].filter((f) => !has(f))
  if (missing.length) throw new Error(`로컬 원천이 없습니다: ${missing.join(', ')}`)

  const date = today()
  const got = await load(values.from)
  console.log(`받은 것: ${got.folder}`)

  const sources = readJson<SourceInfo[]>(SOURCES)
  const prevAsOf = sources.find((s) => s.id === 'C')!.retrieved
  const extra = readJson<Extra>(EXTRA)
  const normal = readJson<NormalFile>('data/normalized/projects.json').projects
  const added = readJson<{ events: { projectId: string; kind: ProjectEvent['kind']; date: string; source: ProjectEvent['source'] }[] }>('data/curated/added-events.json').events
  const known = new Map<string, Known>(loadOverrides().filter((o) => o.id.startsWith('c-')).map((o) => [o.id, {
    type: o.type,
    publicDeveloper: normal.find((p) => p.id === o.id)?.publicDeveloper ?? false,
    added: added.filter((a) => a.projectId === o.id).map((a) => ({ kind: a.kind, date: { value: a.date, precision: a.date.length === 4 ? 'year' : a.date.length === 7 ? 'month' : 'day' }, source: a.source, grade: 'bulletin' })),
  }]))
  const prev = readJson<CityRow[]>(C_FILE)
  const result = compare({
    prev, next: got.city,
    remodelPrev: extra.projects.filter((p) => p.source === 'RM'), remodelNext: got.remodel,
    problems: got.problems, known, prevAsOf, nextAsOf: date,
  })

  let code = exitCode(result)
  const notes: string[] = []
  if (result.added.length) notes.push('새 사업은 data/curated(project-overrides 또는 extra-projects)에 사람이 넣어야 지도에 나온다.')
  notes.push(...due(sources, date))

  const stopped = result.stops.length > 0
  if (!dry && !stopped && (hasChanges(result) || values.touch)) {
    const saved = backup(date)
    if (hasChanges(result)) writeJson(C_FILE, got.city)
    if (got.remodel) {
      for (const p of extra.projects.filter((x) => x.source === 'RM')) {
        p.events = result.remodelEvents.get(p.id) ?? p.events
        p.checkedOn = date
      }
      writeJson(EXTRA, extra)
    }
    stamp(date, !!got.remodel)
    const done = rebuild(saved)
    notes.push(`이전 판: ${saved}/`, 'map:build 는 돌리지 않았다(바탕 지도는 바뀌지 않는다).', ...done.notes)
    if (done.code !== EXIT.changed) code = done.code
    else if (!hasChanges(result)) code = EXIT.same
  }

  const verdict = stopped ? '**멈춤.** 기존 자료를 그대로 두었다.'
    : code === EXIT.failed ? '**반영 실패.** 이전 판으로 되돌렸다.'
      : !hasChanges(result) ? `바뀐 것 없음.${!dry && values.touch ? ' 확인한 날만 갱신했다.' : ''}`
        : dry ? '바뀐 것 있음. dry-run 이라 아무것도 바꾸지 않았다.' : '바뀐 것을 반영했다. 커밋 전에 아래를 확인한다.'
  const meta = { date, counts: [prev.length, got.city.length] as [number, number], verdict, notes }
  const local = report(result, meta, false)
  const open = report(result, meta, true)
  const dir = dry ? join(got.folder, 'report') : path('data/local/update')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, `${date}.md`), local)
  writeFileSync(join(dir, `${date}.pr.md`), open)
  console.log(`\n${open}\n보고: ${join(dir, `${date}.md`)} (공개용 ${date}.pr.md) · 종료 코드 ${code}`)
  return code
}

main().then((code) => { process.exitCode = code }, (error: Error) => {
  console.error(`자료 확인 실패: ${error.message}`)
  process.exitCode = EXIT.error
})
