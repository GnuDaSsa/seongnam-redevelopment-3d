// 시청 두 쪽을 받는다. 요청은 한 번에 하나, 1초 간격. robots.txt 가 막은 경로는 부르지 않는다. 원 HTML 은 저장하지 않는다.
import { CITY_URL, REMODEL_URL, parseDetail, parseList, parseRemodel, type CityRow, type RemodelRow } from './city-parse.ts'

const AGENT = 'data-update-check/1.0'
const GAP_MS = 1000
const RETRIES = 2

export interface Fetched { city: CityRow[]; remodel: RemodelRow[] | null; problems: string[] }

/** robots.txt 의 `User-agent: *` 묶음에 있는 Disallow 경로 */
export function disallowed(robots: string): string[] {
  const out: string[] = []
  let mine = false
  let inAgents = false
  for (const line of robots.split('\n')) {
    const [, key, value] = /^\s*([\w-]+)\s*:\s*([^#\r]*)/.exec(line) ?? []
    if (!key) continue
    if (key.toLowerCase() === 'user-agent') {
      mine = (inAgents && mine) || value.trim() === '*'
      inAgents = true
      continue
    }
    inAgents = false
    if (mine && key.toLowerCase() === 'disallow' && value.trim()) out.push(value.trim())
  }
  return out
}

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms))

async function get(url: string): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    await sleep(GAP_MS * (attempt + 1))
    try {
      // 다른 경로(차단 경로일 수 있다)로 넘기면 따라가지 않는다.
      const res = await fetch(url, { headers: { 'User-Agent': AGENT }, redirect: 'manual', signal: AbortSignal.timeout(30_000) })
      if (res.status !== 200) throw new Error(`응답 ${res.status}`)
      return await res.text()
    } catch (error) {
      if (attempt >= RETRIES) throw new Error(`받지 못했습니다: ${url} (${(error as Error).message})`)
    }
  }
}

export async function fetchCity(log: (line: string) => void = () => {}): Promise<Fetched> {
  const blocked = disallowed(await get(new URL('/robots.txt', CITY_URL).href))
  const page = (url: string) => {
    const { pathname } = new URL(url)
    if (blocked.some((b) => pathname.startsWith(b))) throw new Error(`robots.txt 가 막은 경로입니다: ${pathname}`)
    return get(url)
  }
  const first = parseList(await page(CITY_URL))
  const items = [...first.items]
  for (let n = 2; n <= first.pages; n++) items.push(...parseList(await page(`${CITY_URL}?curPage=${n}`)).items)
  const unique = [...new Map(items.map((i) => [i.id, i])).values()]
  const problems: string[] = []
  if (unique.length !== first.total) problems.push(`목록: 총 ${first.total}건이라는데 ${unique.length}건을 읽음`)
  log(`목록 ${unique.length}건 (${first.pages}쪽)`)

  const city: CityRow[] = []
  for (const item of unique) {
    const found = parseDetail(await page(`${CITY_URL}/${item.id}`), item)
    city.push(found.row)
    problems.push(...found.problems.map((p) => `c-${item.id}: ${p}`))
    if (city.length % 10 === 0) log(`상세 ${city.length}/${unique.length}`)
  }

  let remodel: RemodelRow[] | null = null
  const html = await page(REMODEL_URL)
  try {
    remodel = parseRemodel(html)
  } catch (error) {
    problems.push(`리모델링: ${(error as Error).message}`)
  }
  return { city, remodel, problems }
}
