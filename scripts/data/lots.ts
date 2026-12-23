// 지번 → 점. docs/research/location-sources.md 2·3절의 방법을 lot-points.csv 에 그대로 적용한다.
// 조사표(project-candidates.csv)에 없는 지번에만 쓴다. 산 지번과 부번이 있는 지번은 같은 필지만 본다.
import { dist, type Pt } from '../lib/geo.ts'
import { parseCsv, readText } from './shared.ts'

const median = (values: number[]) => {
  const s = [...values].sort((a, b) => a - b)
  return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2
}
const middle = (points: Pt[]): Pt => [median(points.map((p) => p[0])), median(points.map((p) => p[1]))]

/** 본번 차이가 가장 작은 본번 최대 4개(차이 20 이내)의 점을 중앙값 */
function near(byBon: Map<number, Pt[]>, bon: number) {
  const bons = [...byBon.keys()].filter((b) => b !== bon && Math.abs(b - bon) <= 20)
    .sort((a, b) => Math.abs(a - bon) - Math.abs(b - bon) || a - b).slice(0, 4)
  if (!bons.length) return null
  const points = bons.flatMap((b) => byBon.get(b)!)
  const at = middle(points)
  const spread = Math.max(...points.map((p) => dist(at, p)))
  const diff = Math.abs(bons[0] - bon)
  const tier = diff <= 5 && bons.length >= 3 && spread <= 200 ? (spread <= 100 ? 'A' : 'B') : 'C'
  return { at, tier, gap: diff <= 1 ? 1 : diff <= 5 ? 2 : 3 }
}

const percentile = (sorted: number[], q: number) => {
  const i = (sorted.length - 1) * q
  const low = Math.floor(i)
  return sorted[low] + (sorted[Math.min(low + 1, sorted.length - 1)] - sorted[low]) * (i - low)
}

/** 조사표의 한 줄과 같은 모양으로 돌려준다. 근거가 모자라면 undefined. */
export function estimateLot(dong: string, lot: string): Record<string, string> | undefined {
  const rows = parseCsv(readText('data/source/jibun-location/lot-points.csv')).filter((r) => r.dong === dong && r.san === '0')
  const [bon, bu = 0] = lot.split('-').map(Number)
  const at = (list: typeof rows): Pt => middle(list.map((r): Pt => [Number(r.lon), Number(r.lat)]))
  const same = rows.filter((r) => Number(r.bon) === bon && Number(r.bu) === bu)
  if (same.length) {
    const [lon, lat] = at(same)
    return { match: '같은 필지', lon: String(lon), lat: String(lat) }
  }
  if (bu || rows.some((r) => Number(r.bon) === bon)) return undefined
  const byBon = new Map<number, Pt[]>()
  for (const key of new Set(rows.map((r) => `${r.bon}-${r.bu}`))) {
    const list = rows.filter((r) => `${r.bon}-${r.bu}` === key)
    const b = Number(list[0].bon)
    byBon.set(b, [...(byBon.get(b) ?? []), at(list)])
  }
  const found = near(byBon, bon)
  if (!found) return undefined
  // 오차: 위치를 아는 본번을 숨기고 같은 조건(본번 차이 묶음·등급)에서 다시 잰다.
  const errors: number[] = []
  for (const [known, points] of byBon) {
    const guess = near(byBon, known)
    if (guess && guess.gap === found.gap && guess.tier === found.tier) errors.push(...points.map((p) => dist(guess.at, p)))
  }
  if (errors.length < 20) return undefined
  errors.sort((a, b) => a - b)
  return {
    match: '근처 번호', lon: String(found.at[0]), lat: String(found.at[1]),
    err_p50_m: String(Math.round(percentile(errors, 0.5))), err_p90_m: String(Math.round(percentile(errors, 0.9))), err_n: String(errors.length),
  }
}
