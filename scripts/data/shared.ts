// 변환 스크립트가 함께 쓰는 읽기·쓰기 도우미.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { root } from '../lib/geo.ts'
import type { Maybe, ProjectEvent, ProjectType, SourceId, SourceInfo, Track, Units } from '../../src/model/types.ts'

export const path = (rel: string) => `${root}${rel}`
export const has = (rel: string) => existsSync(path(rel))
export const readText = (rel: string) => readFileSync(path(rel), 'utf8')
export const readJson = <T>(rel: string) => JSON.parse(readText(rel)) as T
export function writeText(rel: string, text: string) {
  mkdirSync(dirname(path(rel)), { recursive: true })
  writeFileSync(path(rel), text)
}
export const writeJson = (rel: string, value: unknown) => writeText(rel, `${JSON.stringify(value, null, 1)}\n`)

export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [[]]
  let cell = ''
  let quoted = false
  const body = text.replace(/^\uFEFF/, '')
  for (let i = 0; i < body.length; i++) {
    const c = body[i]
    if (quoted) {
      if (c !== '"') cell += c
      else if (body[i + 1] === '"') cell += body[++i]
      else quoted = false
    } else if (c === '"') quoted = true
    else if (c === ',') {
      rows.at(-1)!.push(cell)
      cell = ''
    } else if (c === '\n') {
      rows.at(-1)!.push(cell.replace(/\r$/, ''))
      cell = ''
      rows.push([])
    } else cell += c
  }
  if (cell) rows.at(-1)!.push(cell)
  const [head, ...rest] = rows.filter((r) => r.length > 1)
  return rest.map((r) => Object.fromEntries(head.map((name, i) => [name, r[i] ?? ''])))
}

export interface Override {
  id: string
  name: string
  type: ProjectType
  track: Track
  gu: '수정구' | '중원구' | '분당구'
  dong: string
  subtype?: 'urban' | 'life-zone' | 'combined'
  adminDong?: string
  /** 경기도 자료의 정비구역명 */
  g?: string
  /** 국토부 자료의 구역명칭 */
  m?: string
  /** 시청의 위치 칸이 틀려 경기도 자료의 지번을 쓴다 */
  addressFrom?: 'G'
}

export interface Address { lot?: string; road?: string; landmark?: string; direction?: '동' | '서' | '남' | '북' }

/** data/normalized/projects.json 의 한 건. 사실값만 있고 원천 문장은 없다. */
export interface NormalProject {
  id: string
  officialName: string
  address: Address
  addressSources: SourceId[]
  /** 위치 칸을 바꿔 쓸 때 시청이 적었던 주소 */
  cityAddress?: string
  /** 위치가 원천끼리 다른지 볼 때 쓰는 경기도 자료의 지번 */
  gLot?: string
  areaM2: Maybe<number>
  units: Units
  builtYear: Maybe<string>
  farLimit: Maybe<number>
  developerKind: Maybe<'association' | 'LH' | 'trust' | 'city' | 'other'>
  publicDeveloper: boolean
  /** 다른 기관 자료가 적은 사업 단계 */
  sourceStages: { source: SourceId; asOf: string; text: string }[]
  /** 시청 자료가 기간을 「지속 추진」으로 적었다 */
  ongoing?: true
  /** 시청 이력에 생활권계획 대상이라고 적혀 있다 */
  lifeZonePlan?: true
  events: ProjectEvent[]
  links: { source: SourceId; url: string }[]
  checkedOn: string
}

export interface NormalFile { stats: { lines: number; skipped: number; split: number; deduped: number; events: number }; projects: NormalProject[] }

export const num = (text: string | undefined) => {
  const found = /\d[\d,]*(\.\d+)?/.exec(text ?? '')
  return found ? Number(found[0].replace(/,/g, '')) : undefined
}

/** DATA_MODEL 9절: 규모 글 읽기 */
export function readScale(lines: string[]) {
  const out: { far: number[]; sale?: number; rental?: number; planned?: number; officetel?: number } = { far: [] }
  for (const line of lines) {
    // 결합구역은 빗금으로 두 값을 적는다. 둘 다 싣는다.
    // 같은 줄의 건폐율 뒤 숫자는 용적률이 아니다.
    if (/^\s*용적[률율]/.test(line)) out.far.push(...line.split('/').flatMap((part) => [...part.split(/건\s*폐/)[0].matchAll(/([\d.]+)\s*%/g)].map((m) => Number(m[1]))))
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
export function readAddress(text: string): Address {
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

export const developerOf = (text: string): 'association' | 'LH' | 'trust' | 'city' | 'other' | undefined =>
  !text ? undefined : /LH|주택공사/.test(text) ? 'LH' : /신탁/.test(text) ? 'trust' : /조합|추진위/.test(text) ? 'association' : /市|시장|성남시/.test(text) ? 'city' : 'other'

export const loadOverrides = () => readJson<{ projects: Override[] }>('data/curated/project-overrides.json').projects
export const loadSources = () => new Map(readJson<SourceInfo[]>('data/curated/sources.json').map((s) => [s.id, s]))
