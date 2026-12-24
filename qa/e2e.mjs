/**
 * 실제 Chrome 검증. `npm run build && npm run preview` 를 켠 뒤 `npm run qa` (또는 `npm run verify`).
 * 하나의 Chrome 에서 context 를 동시에 3개까지 쓴다. 고정 대기 대신 화면 상태를 기다린다.
 * 지도 안의 도형 수는 확인용 쪽 dev-map.html 로 센다(배포 빌드에 없으므로 Vite 개발 서버를 잠깐 띄운다).
 */
import assert from 'node:assert/strict'
import { AsyncLocalStorage } from 'node:async_hooks'
import { mkdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const BASE = process.env.QA_URL ?? 'http://127.0.0.1:4174/'
const root = fileURLToPath(new URL('..', import.meta.url))
const SHOTS = fileURLToPath(new URL('./screenshots/', import.meta.url))
mkdirSync(SHOTS, { recursive: true })
const data = (name) => JSON.parse(readFileSync(new URL(`../public/data/${name}`, import.meta.url), 'utf8'))

const DESKTOP = { viewport: { width: 1440, height: 900 }, locale: 'ko-KR' }
const MOBILE = { viewport: { width: 390, height: 844 }, locale: 'ko-KR', isMobile: true, hasTouch: true }
const FIXED = '공개 자료를 모은 참고용 지도이며 투자 판단 자료가 아닙니다.'
const DIFFERS = '자료마다 다름: 기관 자료끼리 값이 다른 사업만 보기'
const BANNED = ['유망', '호재', '저평가', '시세', '수익', '프리미엄', '분담금', '사업성', '매수', '매도', '추천', '재건축 가능', '재개발 가능', '예상 준공', '지연']

const failures = []
const outside = []
let count = 0
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist'] })
const dev = await createServer({ root, logLevel: 'silent', cacheDir: 'node_modules/.vite-qa', server: { host: '127.0.0.1', port: 48291, hmr: false } })
await dev.listen()
const DEV = dev.resolvedUrls.local[0]

/** 지금 도는 시나리오의 콘솔 오류와 예외 */
const running = new AsyncLocalStorage()

/**
 * 시나리오 하나. 실패해도 나머지를 돌린 뒤 모아서 알린다.
 * 그 안에서 연 모든 context 에 콘솔 오류·예외가 없어야 통과한다. 일부러 오류를 내는 시나리오만
 * consoleExpected 에 까닭을 적어 콘솔 오류를 뺀다(예외는 그때도 실패).
 */
async function scenario(name, run, { consoleExpected } = {}) {
  count++
  const start = Date.now()
  const found = { console: [], thrown: [] }
  try {
    await running.run(found, run)
    assert.deepEqual([...new Set([...found.thrown, ...(consoleExpected ? [] : found.console)])].slice(0, 3), [], '콘솔 오류·예외')
    console.log(`  통과  ${name}  ${((Date.now() - start) / 1000).toFixed(1)}s`)
  } catch (error) {
    failures.push(`${name}: ${String(error.message).split('\n').slice(0, 4).join(' / ')}`)
    console.log(`  실패  ${name}`)
  }
}

/** 새 context 와 page. 바깥 요청은 세고 막으며, 콘솔 오류를 모은다. */
async function open(options, url = BASE, origin = new URL(url).origin) {
  const context = await browser.newContext(options)
  context.setDefaultTimeout(8000)
  await context.route((u) => /^(https?|wss?):$/.test(u.protocol) && u.origin !== origin, (route) => route.abort())
  context.on('request', (r) => {
    const u = new URL(r.url())
    if (/^(https?|wss?):$/.test(u.protocol) && u.origin !== origin) outside.push(u.origin)
  })
  // 새 쪽까지 잡게 context 에 건다.
  const errors = []
  const seen = running.getStore()
  context.on('console', (m) => {
    if (m.type() !== 'error') return
    errors.push(m.text().slice(0, 200))
    seen?.console.push(m.text().slice(0, 200))
  })
  context.on('weberror', (e) => {
    errors.push(e.error().message.slice(0, 200))
    seen?.thrown.push(e.error().message.slice(0, 200))
  })
  const page = await context.newPage()
  let requested = Date.now()
  page.on('request', () => (requested = Date.now()))
  page.quietFor = () => Date.now() - requested
  page.errors = errors
  await page.goto(url)
  return { context, page }
}
const ready = (page) => page.getByText('70곳', { exact: true }).filter({ visible: true }).first().waitFor()
const withPage = async (options, run) => {
  const { context, page } = await open(options)
  try {
    await ready(page)
    await run(page, context)
  } finally {
    await context.close()
  }
}

/** 새 요청이 멎고 지도 그림이 두 번 이어 같아질 때까지 기다린다. */
async function settle(page) {
  let before
  for (const end = Date.now() + 10000; Date.now() < end;) {
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
    const now = await page.screenshot({ type: 'jpeg', quality: 40 })
    if (page.quietFor() > 400 && before?.equals(now)) return
    before = now
    await new Promise((r) => setTimeout(r, 150))
  }
}
const shot = async (page, name) => {
  await settle(page)
  await page.screenshot({ path: `${SHOTS}${name}.png` })
}

/** 지금 화면의 글자 크기·빈 값 글·금지 낱말 */
async function inspectScreen(page, where) {
  const found = await page.evaluate(() => {
    const small = []
    const smallSource = []
    const shown = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && el.getClientRects().length > 0 && !el.closest('.sr-only')
    for (const el of document.body.querySelectorAll('*')) {
      if (['STYLE', 'SCRIPT', 'OPTION'].includes(el.tagName) || !shown(el)) continue
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) || ['INPUT', 'SELECT'].includes(el.tagName)
      if (!own) continue
      const size = parseFloat(getComputedStyle(el).fontSize)
      const label = `${el.tagName.toLowerCase()}.${el.className} ${size}px`
      if (size < 13) small.push(label)
      if (size < 14 && el.closest('.value__source, .value__differ, .detail .sub, .source-table, .policy__foot, .policy .sub')) smallSource.push(label)
    }
    return { small: small.slice(0, 5), smallSource: smallSource.slice(0, 5), text: document.body.innerText }
  })
  assert.deepEqual(found.small, [], `${where}: 13px 보다 작은 글자`)
  assert.deepEqual(found.smallSource, [], `${where}: 출처·기준일 글이 14px 보다 작다`)
  assert.equal(/N\/A|\bnull\b|\bundefined\b|\bNaN\b/.exec(found.text)?.[0], undefined, `${where}: 빈 값 글`)
  const text = found.text.replaceAll(FIXED, '').replaceAll('투자 판단', '')
  assert.deepEqual(BANNED.filter((w) => text.includes(w)), [], `${where}: 금지 낱말`)
}

const text = (locator) => locator.innerText()
const has = async (locator, ...words) => {
  const body = await text(locator)
  for (const word of words) assert.ok(body.includes(word), `「${word}」 이 없다`)
}
const pick = async (page, id) => {
  await page.locator(`[data-id="${id}"]`).click()
  await page.locator('.detail h2').waitFor()
}
const back = async (page) => {
  await page.getByRole('button', { name: '목록', exact: true }).click()
  await page.locator('.cards').waitFor()
}
const counted = (page, value) => page.locator('.list__count', { hasText: value }).waitFor()

/** 저작권 표시와 「자료 안내」 단추가 다른 것에 가리지 않았는가 */
async function onTop(page, locator, name) {
  await locator.waitFor()
  assert.ok(await locator.evaluate((el) => {
    const r = el.getBoundingClientRect()
    return r.bottom <= innerHeight && r.right <= innerWidth && el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
  }), `${name} 이 가려졌다`)
}

// ── 지도 확인용 쪽 ──
const sourceData = (page) => page.evaluate(async () => {
  const { map } = window.mapController
  const read = async (id) => (await map.getSource(`project-${id}`).getData()).features
  const [areas, points, badges] = await Promise.all([read('areas'), read('points'), read('badges')])
  return {
    areas: areas.map((f) => f.properties), points: points.map((f) => f.properties), badges: badges.map((f) => ({ ...f.properties, at: f.geometry.coordinates })),
    dash: map.getPaintProperty('project-outline', 'line-dasharray'),
    works: map.queryRenderedFeatures({ layers: ['project-area'] }).length,
  }
})
/** 비동기 조건을 기다린다. waitForFunction 은 Promise 를 참으로 보므로 쓰지 않는다. */
async function until(page, predicate, arg) {
  for (const end = Date.now() + 15000; !(await page.evaluate(predicate, arg));) {
    assert.ok(Date.now() < end, '지도 상태를 기다리다 시간이 넘었다')
    await new Promise((r) => setTimeout(r, 100))
  }
}
const mapReady = (page) => until(page, async () => {
  const map = window.mapController?.map
  if (!map?.style || !map.getSource('project-points')) return false
  return (await map.getSource('project-points').getData()).features.length > 0 && map.loaded()
})
let dongAt

async function mapJob() {
  const { context, page } = await open(DESKTOP, `${DEV}dev-map.html`)
  try {
    await scenario('3 등급별 표현: 윤곽 19(면 31)·원 48(빈 원 14)·동 표지 3', async () => {
      await mapReady(page)
      const s = await sourceData(page)
      assert.equal(new Set(s.areas.map((a) => a.projectId)).size, 19, '윤곽 사업 수')
      assert.equal(s.areas.length, 31, '단지 면 수')
      assert.equal(s.points.length, 48, '원 수')
      assert.equal(s.points.filter((p) => p.hollow).length, 14, '빈 원 수')
      assert.equal(s.badges.length, 3, '동 표지 수')
      assert.equal(s.badges.reduce((n, b) => n + Number(b.text.match(/(\d+)곳/)[1]), 0), 3, '동 표지 숫자 합')
      assert.ok(Array.isArray(s.dash) && s.dash.length >= 2, '점선 속성')
    })
    await scenario('6-지도 동 표지 자리', async () => {
      // 앱과 같은 패널 여백을 주면 첫 화면에서 표지의 화면 좌표가 같다.
      await page.evaluate(() => window.mapController.setPadding({ top: 0, right: 0, bottom: 0, left: 424 }))
      await page.evaluate(() => window.mapController.map.fire('moveend'))
      await settle(page)
      const { badges } = await sourceData(page)
      dongAt = await page.evaluate((list) => list.map((b) => ({ dong: b.dong, ...window.mapController.map.project(b.at) })), badges)
      assert.ok(dongAt.length)
    })
    await scenario('4-지도 가로주택정비만: 원 13·동 표지 양지동 1', async () => {
      await page.goto(`${DEV}dev-map.html?type=street-housing`)
      await mapReady(page)
      await until(page, async () => (await window.mapController.map.getSource('project-points').getData()).features.length === 13)
      const s = await sourceData(page)
      assert.equal(s.areas.length, 0)
      assert.deepEqual(s.badges.map((b) => b.text), ['양지동 1곳'])
    })
    await scenario('확인용 쪽 콘솔 오류 없음', async () => assert.deepEqual(page.errors, [], '콘솔 오류'))
  } finally {
    await context.close()
  }
  await scenario('6 동 표지를 누르면 목록이 좁혀지고 안내 문장', () => withPage(DESKTOP, async (page) => {
    await settle(page)
    const badge = dongAt?.find((d) => d.x > 440 && d.x < 1360 && d.y > 20 && d.y < 860)
    assert.ok(badge, '첫 화면에 보이는 동 표지가 없다')
    await page.mouse.click(badge.x, badge.y)
    await page.getByText(`이 사업들은 ${badge.dong} 안 어디인지`).waitFor()
    await counted(page, '70곳 가운데 1곳')
    await inspectScreen(page, '동 목록')
    await shot(page, 'desktop-dong-list')
  }))
}

// ── 데스크톱 ──
const firstScreen = () => scenario('1 첫 화면: 지도·패널·70곳·콘솔 오류 없음', () => withPage(DESKTOP, async (page) => {
  await page.locator('canvas.maplibregl-canvas').waitFor()
  await settle(page)
  await inspectScreen(page, '첫 화면')
  await shot(page, 'desktop-home')
  await page.getByRole('button', { name: '지도 확대' }).click()
  await settle(page)
  await page.getByRole('button', { name: '지도 확대' }).click()
  await shot(page, 'desktop-oldtown-top')
  await page.getByRole('button', { name: '기울여 보기(입체)' }).click()
  await shot(page, 'desktop-oldtown-tilt')
  assert.deepEqual(page.errors, [], '콘솔 오류')
}))

const filtering = () => scenario('4 필터: 재건축+이주·공사 2곳, 가로주택정비 14곳', () => withPage(DESKTOP, async (page) => {
  await page.getByRole('button', { name: /^유형/ }).click()
  await page.getByRole('button', { name: '재건축', exact: true }).click()
  await page.getByRole('button', { name: /^단계/ }).click()
  await page.getByRole('button', { name: '이주·공사', exact: true }).click()
  await counted(page, '70곳 가운데 2곳')
  await has(page.locator('.cards'), '은행주공', '성지·궁전')
  await page.getByRole('button', { name: '이주·공사 빼기' }).click()
  await page.getByRole('button', { name: '재건축 빼기' }).click()
  await page.getByRole('button', { name: /^유형/ }).click()
  await page.getByRole('button', { name: '가로주택정비', exact: true }).click()
  await counted(page, '70곳 가운데 14곳')
  await inspectScreen(page, '필터')
}))

const details = () => scenario('5·13 상세 5건과 늘 보이는 출처 표시', () => withPage(DESKTOP, async (page) => {
  const detail = page.locator('.detail')
  await pick(page, 'c-27001')
  await has(detail, '이주·철거', '2026년 4월', '변경 1회', '2,111세대', '경기도', '3,198세대', '국토부')
  assert.equal(await detail.locator('.timeline__step').count(), 11, '타임라인 칸')
  assert.equal(await detail.locator('.timeline__step--done, .timeline__step--current').count(), 8, '채워진 칸')
  await inspectScreen(page, '은행주공 상세')
  await onTop(page, page.locator('.credit span'), '저작권 표시')
  await onTop(page, page.getByRole('button', { name: '자료 안내' }), '자료 안내 단추')
  await has(page.locator('.credit'), 'OpenStreetMap')
  await shot(page, 'desktop-eunhaeng-detail')
  await back(page)
  await pick(page, 'c-385974')
  await has(detail, '추진위원회 승인', '2026년 8월 31일 정비구역 지정', '근처 지번(수진동 3603)으로 어림한 위치입니다. 구역의 중심이 아닙니다.')
  await inspectScreen(page, '수진2 상세')
  await back(page)
  await pick(page, 'c-26018')
  await has(detail, '중앙동 안에 있다는 것까지만 확인했습니다. 지도에 위치를 찍지 않았습니다.')
  await back(page)
  await pick(page, 'c-17054')
  await has(detail, '건축심의')
  await inspectScreen(page, '양지동 427 상세')
  await back(page)
  await pick(page, 'c-27003')
  await has(detail, '자료마다 다름', '3년 넘게 새 기록이 없습니다(마지막 기록 2022년 7월). 사업이 멈췄는지, 자료가 갱신되지 않은 것인지는 알 수 없습니다.')
  await inspectScreen(page, '상대원2 상세')
  assert.deepEqual(page.errors, [], '콘솔 오류')
}))

const policies = () => scenario('7 제도 탭: 카드 13·재건축 11칸·주의 문장·관련 사업 6곳', () => withPage(DESKTOP, async (page) => {
  await page.getByRole('tab', { name: '제도' }).click()
  assert.equal(await page.locator('.policy').count(), 13, '카드 수')
  await page.locator('.policies').getByRole('button', { name: '재건축', exact: true }).click()
  assert.equal(await page.locator('.procedure li').count(), 11, '재건축 절차 칸')
  const warning = data('policies.json').policies.find((p) => p.table).table.warning
  await page.getByText(warning).waitFor()
  await inspectScreen(page, '제도 탭')
  await shot(page, 'desktop-policies')
  await page.locator('.policy', { has: page.locator('h4', { hasText: '생활권계획' }) }).getByRole('button', { name: /관련 사업 6곳/ }).click()
  await counted(page, '70곳 가운데 6곳')
}))

const sourcesDialog = () => scenario('8 자료 안내: 원천 표·Esc·초점 되돌아옴', () => withPage(DESKTOP, async (page) => {
  const button = page.getByRole('button', { name: '자료 안내' })
  await button.click()
  const dialog = page.getByRole('dialog')
  await dialog.waitFor()
  assert.equal(await dialog.locator('.source-table tbody tr').count(), data('sources.json').length, '원천 수')
  await has(dialog, '모든 정비사업이 들어 있다는 보장이 없습니다', '법정 경계 아님')
  await inspectScreen(page, '자료 안내')
  await shot(page, 'desktop-sources')
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'detached' })
  assert.ok(await button.evaluate((el) => el === document.activeElement), '초점이 단추로 돌아오지 않았다')
}))

const keyboard = () => scenario('11 키보드만으로 사업 → 상세 → 목록 → 제도 → 자료 안내', () => withPage(DESKTOP, async (page) => {
  await page.locator('.cards button').first().waitFor()
  const tabTo = async (selector, key = 'Tab') => {
    for (let i = 0; i < 200; i++) {
      if (await page.evaluate((s) => document.activeElement?.matches(s), selector)) return
      await page.keyboard.press(key)
    }
    assert.fail(`Tab 으로 ${selector} 에 닿지 않는다`)
  }
  await tabTo('.card')
  const id = await page.evaluate(() => document.activeElement.dataset.id)
  await page.keyboard.press('Enter')
  await page.locator('.detail h2').waitFor()
  await tabTo('.detail__bar .button', 'Shift+Tab')
  await page.keyboard.press('Enter')
  await page.waitForFunction((want) => document.activeElement?.dataset.id === want, id)
  await tabTo('#tab-projects', 'Shift+Tab')
  await page.keyboard.press('ArrowRight')
  await page.locator('.policy').first().waitFor()
  await tabTo('.credit button')
  await page.keyboard.press('Enter')
  await page.getByRole('dialog').waitFor()
  await page.keyboard.press('Escape')
  await page.getByRole('dialog').waitFor({ state: 'detached' })
}))

const still = () => scenario('14 움직임 줄이기: 사업을 골라도 오류 없음', () => withPage({ ...DESKTOP, reducedMotion: 'reduce' }, async (page) => {
  await pick(page, 'c-27001')
  await settle(page)
  assert.deepEqual(page.errors, [], '콘솔 오류')
}))

// ── 휴대전화 ──
/** 가로 넘침과 누르는 곳 44px */
async function mobileLayout(page, where) {
  const found = await page.evaluate(() => {
    const small = []
    for (const el of document.querySelectorAll('button, a[href], input:not([type=checkbox]), select, summary, label.check, [role=tab]')) {
      if (!el.checkVisibility({ visibilityProperty: true }) || el.closest('.sr-only, .maplibregl-canvas-container')) continue
      const r = el.getBoundingClientRect()
      if (r.width && (r.width < 43.5 || r.height < 43.5)) small.push(`${el.tagName.toLowerCase()}.${el.className} 「${(el.textContent || el.ariaLabel || '').slice(0, 16)}」 ${Math.round(r.width)}×${Math.round(r.height)}`)
    }
    return { width: document.documentElement.scrollWidth, small: small.slice(0, 5) }
  })
  assert.ok(found.width <= 390, `${where}: 가로 넘침 ${found.width}px`)
  assert.deepEqual(found.small, [], `${where}: 44px 보다 작은 누르는 곳`)
}

const mobile = () => scenario('10 390px: 넘침 없음·시트 세 높이·44px', () => withPage(MOBILE, async (page) => {
  const sheet = page.locator('.sheet')
  const handle = page.locator('.sheet__handle')
  const height = (want) => page.waitForFunction((h) => Math.abs(document.querySelector('.sheet').getBoundingClientRect().height - h) < 2, want)
  await settle(page)
  await mobileLayout(page, '중간 시트')
  await inspectScreen(page, '휴대전화 첫 화면')
  await shot(page, 'mobile-home')
  await handle.press('ArrowDown')
  await height(120)
  await mobileLayout(page, '낮은 시트')
  await inspectScreen(page, '낮은 시트')
  await handle.press('ArrowUp')
  await handle.press('ArrowUp')
  await height(Math.round(Math.min(844 * 0.92, 744)))
  await mobileLayout(page, '높은 시트')
  await onTop(page, page.locator('.credit'), '저작권 표시')
  await onTop(page, page.getByRole('button', { name: '자료 안내' }), '자료 안내 단추')
  assert.ok(await sheet.isVisible())

  await pick(page, 'c-27001')
  await page.getByRole('button', { name: '자세히' }).click()
  await height(744)
  await mobileLayout(page, '상세')
  await inspectScreen(page, '휴대전화 상세')
  await shot(page, 'mobile-eunhaeng-detail')
  await onTop(page, page.locator('.credit'), '저작권 표시')
  await back(page)
  await page.getByRole('tab', { name: '제도' }).click()
  await mobileLayout(page, '제도')
  await inspectScreen(page, '휴대전화 제도')
  await shot(page, 'mobile-policies')
  await page.getByRole('button', { name: '자료 안내' }).click()
  await page.getByRole('dialog').waitFor()
  await mobileLayout(page, '자료 안내')
  await inspectScreen(page, '휴대전화 자료 안내')
  await shot(page, 'mobile-sources')
  assert.deepEqual(page.errors, [], '콘솔 오류')
}))

const mobileShots = () => scenario('#1 동 표지 → 중간 시트에 카드 · 캡처: 원도심 탑뷰·입체, 동 목록', () => withPage(MOBILE, async (page) => {
  await page.locator('.sheet__handle').press('ArrowDown')
  await page.getByRole('button', { name: '지도 확대' }).click()
  await settle(page)
  await page.getByRole('button', { name: '지도 확대' }).click()
  await shot(page, 'mobile-oldtown-top')
  await page.getByRole('button', { name: '기울여 보기(입체)' }).click()
  await shot(page, 'mobile-oldtown-tilt')
  // 휴대전화의 동 목록은 동 단위 사업을 고른 뒤의 화면 대신, 지도에서 표지를 눌러 연다.
  await page.reload()
  await ready(page)
  await settle(page)
  const box = await page.evaluate(() => ({ bottom: document.querySelector('.sheet').getBoundingClientRect().top }))
  // 범례·조작 단추에 가리지 않고 지도가 드러난 표지를 고른다.
  let at
  for (const d of await dongsOnMobile(box)) {
    if (await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName === 'CANVAS', [d.x, d.y])) { at = d; break }
  }
  assert.ok(at, '휴대전화 첫 화면에 누를 수 있는 동 표지가 없다')
  await page.mouse.click(at.x, at.y)
  await page.getByText(`이 사업들은 ${at.dong} 안 어디인지`).waitFor()
  await mobileLayout(page, '동 목록')
  await shot(page, 'mobile-dong-list')
  await narrowedAtMid(page, '동 표지를 누른 뒤')
}))

async function dongsOnMobile({ bottom }) {
  const { context, page } = await open(MOBILE, `${DEV}dev-map.html`)
  try {
    await mapReady(page)
    await page.evaluate((h) => window.mapController.setPadding({ top: 44, right: 0, bottom: h, left: 0 }), Math.round(844 * 0.48))
    await page.evaluate(() => window.mapController.map.fire('moveend'))
    await settle(page)
    const { badges } = await sourceData(page)
    const list = await page.evaluate((items) => items.map((b) => ({ dong: b.dong, ...window.mapController.map.project(b.at) })), badges)
    return list.filter((d) => d.x > 20 && d.x < 370 && d.y > 60 && d.y < bottom - 20)
  } finally {
    await context.close()
  }
}

// ── UI 감사(docs/research/audit-ui.md)에서 고친 동작의 회귀 검사 ──
/** 앱의 지도. 앱에 확인용 문을 두지 않으므로 React 가 들고 있는 ref 에서 읽는다. */
const appMap = () => {
  const el = document.querySelector('.base-map')
  for (let f = el?.[Object.keys(el).find((k) => k.startsWith('__reactFiber'))]; f; f = f.return)
    for (let hook = f.memoizedState; hook; hook = hook.next) if (hook.memoizedState?.current?.map?.project) return hook.memoizedState.current.map
  return null
}
/** 새 context 에서 지도 손잡이(window.__qa)를 달고 연다. before 는 첫 요청 전에 부른다. */
async function withApp(options, run, { before, url = BASE } = {}) {
  const { context, page } = await open(options, 'about:blank', new URL(BASE).origin)
  try {
    await context.addInitScript(`window.__qa = ${appMap}`)
    await before?.(context, page)
    await page.goto(url)
    await run(page, context)
  } finally {
    await context.close()
  }
}
const mapIdle = async (page) => {
  await until(page, () => !!window.__qa()?.loaded() && !window.__qa().isMoving())
}
const camera = (page) => page.evaluate(() => {
  const m = window.__qa()
  return { lng: m.getCenter().lng, lat: m.getCenter().lat, zoom: m.getZoom(), pitch: m.getPitch() }
})
const near = (a, b) => Math.abs(a.lng - b.lng) < 0.002 && Math.abs(a.lat - b.lat) < 0.002 && Math.abs(a.zoom - b.zoom) < 0.05
const noDetail = async (page) => assert.equal(await page.locator('.detail').count(), 0, '상세가 남아 있다')

const followSearch = (options, label) => scenario(`R1 검색 「정자동」 5곳이 가리지 않는 지도 안에, 지우면 첫 자리 (${label})`, () => withApp(options, async (page) => {
  await ready(page)
  await mapIdle(page)
  const home = await camera(page)
  const search = page.locator('input.search')
  await search.fill('정자동')
  await counted(page, '70곳 가운데 5곳')
  const { projects } = data('projects.json')
  const dongs = data('dongs.json')
  const { features } = data('project-shapes.geojson')
  const spots = projects.filter((p) => [p.location.dong, p.location.adminDong, p.name, p.officialName, ...Object.values(p.location.address)].some((t) => t?.includes('정자동')))
    .flatMap((p) => {
      if (p.location.grade === 'dong') return [dongs.find((d) => d.dong === p.location.dong).point]
      const rings = features.filter((f) => p.location.shapeIds?.includes(String(f.id ?? f.properties.id))).flatMap((f) => f.geometry.coordinates.flat(f.geometry.type === 'MultiPolygon' ? 2 : 1))
      return [p.location.anchor, ...rings]
    })
  assert.ok(spots.length >= 5, '대조할 자리')
  await until(page, (start) => !window.__qa().isMoving() && Math.abs(window.__qa().getCenter().lat - start.lat) > 0.01, home)
  await mapIdle(page)
  const hidden = await page.evaluate((list) => {
    const covers = [...document.querySelectorAll('.panel, .sheet, .topbar')].map((el) => el.getBoundingClientRect())
    const box = window.__qa().getContainer().getBoundingClientRect()
    return list.filter((c) => {
      const p = window.__qa().project(c)
      const x = box.x + p.x
      const y = box.y + p.y
      return x < 0 || y < 0 || x > innerWidth || y > innerHeight || covers.some((r) => x > r.left && x < r.right && y > r.top && y < r.bottom)
    }).length
  }, spots)
  assert.equal(hidden, 0, `가려지거나 화면 밖인 자리 ${hidden}/${spots.length}`)
  await search.fill('')
  await until(page, (start) => !window.__qa().isMoving() && Math.abs(window.__qa().getCenter().lat - start.lat) < 0.002 && Math.abs(window.__qa().getZoom() - start.zoom) < 0.05, home)
  assert.ok(near(await camera(page), home), '첫 화면 자리로 돌아오지 않았다')
}))

const controlGap = () => scenario('R2 390px: 지도 단추 사이 빈 곳은 지도가 받는다', () => withApp(MOBILE, async (page) => {
  await ready(page)
  await mapIdle(page)
  const at = await page.evaluate(() => {
    const all = document.querySelector('.map-controls').getBoundingClientRect()
    const zoom = document.querySelector('.map-controls .map-zoom').getBoundingClientRect()
    return { x: all.left + 8, y: zoom.top + zoom.height / 2, gap: zoom.left - all.left }
  })
  assert.ok(at.gap > 20, '빈 곳이 없어 검사할 수 없다')
  assert.equal(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y).tagName, at), 'CANVAS', '빈 곳의 맨 위가 지도가 아니다')
  await page.evaluate(() => window.__qa().once('click', () => (window.__clicked = true)))
  await page.touchscreen.tap(at.x, at.y)
  await until(page, () => window.__clicked === true)
}))

const addresses = () => scenario('R3 주소와 뒤로 가기, 검색어는 주소·기록에 남지 않는다', () => withApp(DESKTOP, async (page, context) => {
  await ready(page)
  const steps = () => page.evaluate(() => history.length)
  const first = await steps()
  const search = page.locator('input.search')
  await search.pressSequentially('정자동')
  await counted(page, '70곳 가운데 5곳')
  assert.equal(await steps(), first, '글자를 치면 기록이 는다')
  const trace = await page.evaluate(() => decodeURIComponent(location.href) + JSON.stringify(history.state))
  assert.ok(!trace.includes('정자') && !/[#&?]q=/.test(trace), '검색어가 주소나 기록에 있다')
  await search.fill('')
  await pick(page, 'c-27001')
  assert.match(page.url(), /p=c-27001/)
  await page.reload()
  await page.locator('.detail h2', { hasText: '은행주공' }).waitFor()
  await page.goBack()
  await page.locator('.cards').waitFor()
  await noDetail(page)
  await page.getByRole('tab', { name: '제도' }).click()
  await page.locator('.policy').first().waitFor()
  await page.goBack()
  await page.locator('.cards').waitFor()
  assert.equal(await page.getByRole('tab', { name: '사업' }).getAttribute('aria-selected'), 'true')

  const shared = await context.newPage()
  await shared.goto(`${BASE}#p=c-27001`)
  await shared.locator('.detail h2', { hasText: '은행주공' }).waitFor()
  await shared.goBack()
  await shared.locator('.cards').waitFor()
  await noDetail(shared)
  const wrong = await context.newPage()
  await wrong.goto(`${BASE}#p=c-000000&dong=${encodeURIComponent('없는동')}`)
  await ready(wrong)
  await until(wrong, () => location.hash === '')
  await noDetail(wrong)
}))

const narrowing = () => scenario('R4 「분당」 16곳·「중원구」 32곳·「자료마다 다름」 6곳, 「모두 지우기」', () => withApp(DESKTOP, async (page) => {
  await ready(page)
  const search = page.locator('input.search')
  await search.fill('분당')
  await counted(page, '70곳 가운데 16곳')
  await search.fill('중원구')
  await counted(page, '70곳 가운데 32곳')
  await search.fill('')
  await page.getByRole('button', { name: DIFFERS, exact: true }).click()
  await counted(page, '70곳 가운데 6곳')
  await search.fill('없는사업이름')
  await page.getByRole('button', { name: '모두 지우기' }).click()
  await ready(page)
  assert.equal(await search.inputValue(), '')
}))

/** 가로 넘침, 늘 보이는 글끼리 겹침, 온전히 보이는 카드 */
const fits = (label, viewport, bigText) => scenario(`R5 ${label}: 넘침·덮임 없음, 카드 1장 이상`, () => withApp({ ...DESKTOP, viewport }, async (page) => {
  await ready(page)
  await mapIdle(page)
  await page.locator('.card').first().waitFor()
  // 글꼴과 시트 높이가 자리를 잡아 두 번 이어 같아질 때까지 기다린다.
  await page.evaluate(() => document.fonts.ready.then(() => true))
  await settle(page)
  const found = await page.evaluate(() => {
    const boxes = ['.credit', '.legend', '.panel__foot'].map((s) => ({ name: s, el: document.querySelector(s) })).filter((b) => b.el?.checkVisibility())
      .map((b) => ({ name: b.name, r: b.el.getBoundingClientRect() }))
    const overlaps = boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => a.r.left < b.r.right - 1 && b.r.left < a.r.right - 1 && a.r.top < b.r.bottom - 1 && b.r.top < a.r.bottom - 1).map((b) => `${a.name}×${b.name}`))
    const outsideScreen = boxes.filter(({ r }) => r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1).map((b) => b.name)
    const whole = [...document.querySelectorAll('.card')].filter((card) => {
      const r = card.getBoundingClientRect()
      return [[r.left + 3, r.top + 3], [r.right - 3, r.top + 3], [r.left + 3, r.bottom - 3], [r.right - 3, r.bottom - 3]]
        .every(([x, y]) => card.contains(document.elementFromPoint(x, y)) || (document.elementFromPoint(x, y) === card.closest('.cards')))
    }).length
    return { width: document.documentElement.scrollWidth, font: getComputedStyle(document.documentElement).fontSize, shown: boxes.length, overlaps, outsideScreen, whole }
  })
  if (bigText) assert.equal(found.font, '32px', '글자 크기 200% 가 걸리지 않았다')
  assert.ok(found.width <= viewport.width, `가로 넘침 ${found.width}px`)
  assert.ok(found.shown >= 2, '출처·안내 글이 보이지 않는다')
  assert.deepEqual(found.overlaps, [], '서로 덮는다')
  assert.deepEqual(found.outsideScreen, [], '화면 밖으로 나간다')
  assert.ok(found.whole >= 1, '온전히 보이는 카드가 없다')
}, { before: bigText ? largeText : undefined }))

/** 사용자가 글자 크기를 키운 것처럼 처음부터 루트 글자를 200% 로 한다. */
const largeText = (context) => context.route(BASE, async (route) => {
  const response = await route.fetch()
  await route.fulfill({ response, body: (await response.text()).replace('</head>', '<style>html { font-size: 200% }</style></head>') })
})

/** 첫 화면에서 점이 겹쳐 고르는 창이 뜨는 자리 */
async function overlapPoint(page) {
  await ready(page)
  await mapIdle(page)
  await settle(page)
  const anchors = data('projects.json').projects.filter((p) => p.location.grade === 'point').map((p) => p.location.anchor)
  const at = await page.evaluate((list) => {
    const m = window.__qa()
    const px = list.map((c) => m.project(c))
    return px.find((a) => px.filter((b) => Math.hypot(a.x - b.x, a.y - b.y) < 6).length > 1
      && document.elementFromPoint(a.x, a.y)?.tagName === 'CANVAS' && !m.queryRenderedFeatures([a.x, a.y], { layers: ['project-badge'] }).length)
  }, anchors)
  assert.ok(at, '첫 화면에 겹친 점이 없다')
  return at
}

const tiltAndChooser = () => scenario('R6 입체→탑뷰 확대 유지, 겹친 점 고르기(화살표·Enter·Esc)', () => withApp(DESKTOP, async (page) => {
  await ready(page)
  await mapIdle(page)
  const before = await camera(page)
  await page.getByRole('button', { name: '기울여 보기(입체)' }).click()
  await until(page, () => !window.__qa().isMoving() && window.__qa().getPitch() > 50)
  await page.getByRole('button', { name: '위에서 보기(탑뷰)' }).click()
  await until(page, () => !window.__qa().isMoving() && window.__qa().getPitch() < 1)
  assert.ok(Math.abs((await camera(page)).zoom - before.zoom) < 0.01, '확대가 달라졌다')
  const at = await overlapPoint(page)
  const chooser = page.getByRole('dialog', { name: '겹친 사업 고르기' })
  const options = chooser.locator('li button')
  const focused = (n) => options.nth(n).evaluate((el) => el === document.activeElement)
  await page.mouse.click(at.x, at.y)
  await chooser.waitFor()
  assert.ok((await options.count()) >= 2, '고를 것이 둘 이상이어야 한다')
  assert.ok(await focused(0), '첫 항목에 초점이 없다')
  await page.keyboard.press('ArrowDown')
  assert.ok(await focused(1), '아래 화살표')
  await page.keyboard.press('ArrowUp')
  assert.ok(await focused(0), '위 화살표')
  await page.keyboard.press('Escape')
  await chooser.waitFor({ state: 'detached' })
  await noDetail(page)
  await page.mouse.click(at.x, at.y)
  await chooser.waitFor()
  await page.keyboard.press('ArrowDown')
  const name = await options.nth(1).locator('.chooser__name').innerText()
  await page.keyboard.press('Enter')
  await page.locator('.detail h2', { hasText: name }).waitFor()
}))

const skipAndEscape = () => scenario('R7 첫 Tab 은 건너뛰기, 상세에서 Esc 는 목록', () => withApp(DESKTOP, async (page) => {
  await ready(page)
  await page.keyboard.press('Tab')
  assert.equal(await page.evaluate(() => document.activeElement.textContent), '지도 단추로 건너뛰기')
  await page.keyboard.press('Enter')
  assert.ok(await page.evaluate(() => !!document.activeElement.closest('.app__controls')), '지도 단추로 가지 않았다')
  await pick(page, 'c-27001')
  await page.keyboard.press('Escape')
  await page.locator('.cards').waitFor()
  await noDetail(page)
}))

const tileFailure = () => {
  let broken = true
  return scenario('R7 바탕 타일 실패 안내와 「다시 시도」', () => withApp(DESKTOP, async (page) => {
    const alert = page.getByRole('alert').filter({ hasText: '지도를 읽지 못했습니다' })
    await alert.waitFor()
    broken = false
    const again = page.waitForResponse((r) => r.url().includes('/tiles/city/') && r.ok())
    await alert.getByRole('button', { name: '다시 시도' }).click()
    await again
    await mapIdle(page)
    await alert.waitFor({ state: 'detached' })
  }, { before: (context) => context.route('**/tiles/city/**', (route) => (broken ? route.abort() : route.fallback())) }),
  { consoleExpected: '타일 요청을 일부러 끊는다' })
}

// ── 계약 08 화면 완료 조건(#1 #2 #3 #4 #6 #11 #12) ──
const SIZE = { low: 'ArrowDown', high: 'ArrowUp' }
/** 휴대전화 시트 높이를 손잡이 화살표로 바꾸고 움직임이 끝나기를 기다린다. */
async function sheetTo(page, size) {
  const handle = page.locator('.sheet__handle')
  if (size === 'mid') {
    for (let i = 0; i < 2 && !(await page.locator('.sheet--mid').count()); i++) await handle.press(await page.locator('.sheet--low').count() ? 'ArrowUp' : 'ArrowDown')
  } else {
    await handle.press(SIZE[size])
    if (!(await page.locator(`.sheet--${size}`).count())) await handle.press(SIZE[size])
  }
  await page.locator(`.sheet--${size}`).waitFor()
  await until(page, () => document.querySelector('.sheet').getAnimations({ subtree: false }).length === 0)
}
/** 스크롤 영역에 잘리거나 다른 것에 덮이지 않고 온전히 보이는 요소 수 */
const whole = (page, selector) => page.evaluate((s) => [...document.querySelectorAll(s)].filter((el) => {
  const r = el.getBoundingClientRect()
  const clip = el.closest('.panel__body')?.getBoundingClientRect() ?? { top: 0, bottom: innerHeight, left: 0, right: innerWidth }
  if (!r.height || r.top < clip.top - 1 || r.bottom > Math.min(clip.bottom, innerHeight) + 1 || r.left < clip.left - 1 || r.right > clip.right + 1) return false
  return [[r.left + 3, r.top + 3], [r.right - 3, r.bottom - 3]].every(([x, y]) => {
    const top = document.elementFromPoint(x, y)
    // 둥근 모서리에서는 바로 위 상자가 잡힌다.
    return el.contains(top) || top?.contains(el)
  })
}).length, selector)
const seen = async (page, selector, name) => assert.ok(await whole(page, selector) >= 1, `${name} 이 시트 안에 온전히 보이지 않는다`)
const noOld = async (page) => assert.ok(!(await page.evaluate(() => document.body.innerText)).includes('값 다름'), '「값 다름」 이 남아 있다')

/** #1: 좁혀 본 직후 중간 시트를 스크롤하지 않고 */
async function narrowedAtMid(page, where) {
  await page.locator('.notice--view').waitFor()
  await settle(page)
  assert.equal(await page.locator('.sheet--mid').count(), 1, `${where}: 중간 시트가 아니다`)
  await seen(page, '.card', `${where}: 사업 카드`)
  await seen(page, '.notice--view p', `${where}: 안내 문장`)
  await seen(page, '.notice--view button', `${where}: 「전체 보기」`)
}

const lensAtMid = () => scenario('#1 제도 탭에서 넘어온 목록: 중간 시트에 안내·「전체 보기」·카드', () => withApp(MOBILE, async (page) => {
  await ready(page)
  for (const [name, pattern] of [['관련 사업', /관련 사업 \d+곳 지도에서 보기/], ['지금 이 단계', /지금 이 단계인 사업 \d+곳/]]) {
    await page.getByRole('tab', { name: '제도' }).click()
    await page.getByRole('button', { name: pattern }).first().click()
    await narrowedAtMid(page, `「${name}」 뒤`)
    if (name === '관련 사업') await shot(page, 'mobile-lens-list')
    await page.getByRole('button', { name: '전체 보기' }).click()
    await ready(page)
  }
}))

const plainNow = () => scenario('#2 지금 단계의 쉬운 설명: 은행주공·수진2·청구아파트, 「단계 이름 풀이」', () => withApp(MOBILE, async (page) => {
  for (const id of ['c-27001', 'c-385974', 'g-cheonggu']) {
    await page.goto(`${BASE}#p=${id}`)
    await page.locator('.detail h2', { hasText: data('projects.json').projects.find((p) => p.id === id).name }).waitFor()
    await sheetTo(page, 'mid')
    await settle(page)
    await seen(page, '.now__step', `${id}: 단계 이름`)
    await seen(page, '.now__plain', `${id}: 쉬운 설명`)
    const plain = await page.locator('.now__plain').evaluate((el) => ({ size: getComputedStyle(el).fontSize, lines: Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)), text: el.innerText }))
    assert.equal(plain.size, '16px', `${id}: 설명 글자 크기`)
    if (id === 'g-cheonggu') assert.ok(plain.text.includes('아직 구역이 정해진 것은 아닙니다.'), '청구아파트의 설명 문장')
    if (plain.lines <= 2) {
      assert.ok(await page.locator('.now__latest').first().evaluate((el) => {
        const r = el.getBoundingClientRect()
        return r.top + parseFloat(getComputedStyle(el).lineHeight) <= el.closest('.panel__body').getBoundingClientRect().bottom + 1
      }), `${id}: 「최근 일」 첫 줄이 보이지 않는다`)
    } else console.log(`  참고  #2 ${id}: 설명 ${plain.lines}줄`)
  }
  await sheetTo(page, 'high')
  await glossary(page)
}))
async function glossary(page) {
  const box = page.locator('.timeline__glossary')
  assert.equal(await box.locator('summary').innerText(), '단계 이름 풀이')
  await box.locator('summary').focus()
  await page.keyboard.press('Enter')
  await box.locator('dd').first().waitFor()
  assert.equal(await box.locator('dt').count(), await page.locator('.timeline__step').count(), '풀이 항목 수')
  assert.ok((await box.locator('dd').allInnerTexts()).every((t) => t.trim()), '빈 풀이')
  await inspectScreen(page, '단계 이름 풀이')
}
const plainDesktop = () => scenario('#2 데스크톱: 설명과 「단계 이름 풀이」 키보드로 펼치기', () => withApp(DESKTOP, async (page) => {
  await ready(page)
  await pick(page, 'c-27001')
  await seen(page, '.now__plain', '쉬운 설명')
  await glossary(page)
}))

/** #3: 아래 고정 문장. 첫 문장이 보이고 두 줄을 넘지 않는다. */
async function footLine(page, where) {
  await seen(page, '.panel__foot strong', `${where}: 「법정 경계가 아닙니다」 문장`)
  const found = await page.locator('.panel__foot').evaluate((el) => {
    const range = document.createRange()
    range.selectNodeContents(el)
    // 굵은 글과 보통 글은 높이가 조금 달라, 줄 높이의 반보다 가까우면 같은 줄로 센다.
    const tops = [...range.getClientRects()].map((r) => r.top + r.height / 2).sort((a, b) => a - b)
    const half = parseFloat(getComputedStyle(el).fontSize) / 2
    const r = el.getBoundingClientRect()
    return { lines: tops.filter((t, i) => i === 0 || t - tops[i - 1] > half).length, bottom: r.bottom, first: el.querySelector('strong').innerText, weight: getComputedStyle(el.querySelector('strong')).fontWeight }
  })
  assert.equal(found.first, '점선 윤곽은 법정 경계가 아닙니다.', `${where}: 첫 문장`)
  assert.equal(found.weight, '600', `${where}: 첫 문장 굵기`)
  assert.ok(found.lines <= 2, `${where}: 아래 문장이 ${found.lines}줄`)
  assert.ok(found.bottom <= page.viewportSize().height + 1, `${where}: 아래 문장이 화면 밖`)
}
const boundaryLine = () => scenario('#3 「법정 경계가 아닙니다」: 세 시트 높이·두 줄 이하, 데스크톱', async () => {
  // 필터 줄 가림은 끝에 판정해, 높은 시트와 데스크톱 검사가 건너뛰어지지 않게 한다.
  let filtersSeen
  await withApp(MOBILE, async (page) => {
    await ready(page)
    for (const size of ['mid', 'low', 'high']) {
      if (size !== 'mid') await sheetTo(page, size)
      await settle(page)
      assert.equal(await page.locator('.legend[data-open="true"]').count(), 0, `${size}: 범례가 열려 있다`)
      await footLine(page, `${size} 시트`)
      if (size === 'low') filtersSeen = await whole(page, '.filters__toggle')
    }
  })
  await withApp(DESKTOP, async (page) => {
    await ready(page)
    await footLine(page, '데스크톱')
  })
  assert.equal(filtersSeen, 4, '낮은 시트에서 필터 단추가 잘렸다(온전히 보이는 수)')
})

const filterRow = () => scenario('#4 390·360px: 조건 2개씩 골라도 필터 한 줄·44px, 「자료마다 다름」 칩', async () => {
  for (const width of [390, 360]) {
    await withApp({ ...MOBILE, viewport: { width, height: 844 } }, async (page) => {
      await ready(page)
      for (const group of ['types', 'phases', 'gus']) {
        await page.locator(`[data-group="${group}"]`).click()
        const options = page.locator('.filters__options .chip')
        await options.nth(0).click()
        await options.nth(1).click()
        await page.locator(`[data-group="${group}"]`).click()
      }
      const toggle = page.getByRole('button', { name: DIFFERS, exact: true })
      assert.equal(await toggle.innerText(), '자료마다 다름')
      await toggle.click()
      await page.getByRole('button', { name: '기관 자료끼리 값이 다른 사업만 조건 빼기', exact: true }).waitFor()
      assert.ok((await page.locator('.filters__chosen').innerText()).includes('기관 자료끼리 값이 다른 사업만'), '고른 조건 칩')
      const row = await page.locator('.filters__row').evaluate((el) => {
        const boxes = [...el.children].map((c) => c.getBoundingClientRect())
        return { tops: new Set(boxes.map((r) => Math.round(r.top))).size, over: el.scrollWidth - el.clientWidth, page: document.documentElement.scrollWidth, right: Math.max(...boxes.map((r) => r.right)), height: Math.min(...boxes.map((r) => r.height)) }
      })
      assert.equal(row.tops, 1, `${width}px: 필터 줄이 한 줄이 아니다`)
      assert.ok(row.over <= 1 && row.page <= width && row.right <= width, `${width}px: 가로로 넘친다`)
      assert.ok(row.height >= 43.5, `${width}px: 단추 높이 ${row.height}`)
      await noOld(page)
    })
  }
})

const openTrack = () => scenario('#6 방식 자료 없는 특별정비·금광2 주민대표회의·제도 탭 방식 고르기', () => withApp(MOBILE, async (page) => {
  const texts = data('texts.json')
  await page.goto(`${BASE}#p=n-bd17`)
  await page.locator('.detail h2').waitFor()
  await sheetTo(page, 'high')
  assert.equal(await page.locator('.timeline__step').count(), 2, '타임라인 칸')
  assert.equal(await page.locator('.timeline__open').innerText(), '구역 지정 뒤의 절차는 조합이 맡는지, 사업시행자를 지정하는지에 따라 달라집니다. 이 사업은 어느 쪽인지 자료에 아직 없어 여기까지만 적었습니다.')
  assert.ok(!(await page.locator('.detail').textContent()).includes('사업시행자 지정'), '「사업시행자 지정」 이 있다')
  await inspectScreen(page, '이매촌1 상세')
  await page.locator('.timeline__open').scrollIntoViewIfNeeded()
  await shot(page, 'mobile-undecided-detail')

  await page.goto(`${BASE}#p=c-385971`)
  await page.locator('.detail h2', { hasText: '금광2' }).waitFor()
  assert.equal(await page.locator('.now__step').innerText(), '주민대표회의 구성')
  assert.equal(await page.locator('.now__plain').innerText(), texts.steps.council.plain)

  await page.goto(`${BASE}#tab=policies&proc=special-zone`)
  const steps = page.locator('.procedure__name')
  const track = (name) => page.getByRole('button', { name, exact: true })
  await steps.first().waitFor()
  assert.equal(await track('공공·지정 시행').getAttribute('aria-pressed'), 'true', '특별정비의 처음 방식')
  assert.ok(!(await steps.allInnerTexts()).includes('조합설립인가'))
  assert.equal(await track('시행 방식 자료 없음').count(), 0)
  await track('조합 방식').click()
  await steps.filter({ hasText: '조합설립인가' }).waitFor()
  await track('재개발').first().click()
  assert.equal(await track('조합 방식').getAttribute('aria-pressed'), 'true', '재개발의 처음 방식')
}))

/** 화면에 보이는 좁히기·필터·정렬·건수 */
const shownState = (page) => page.evaluate(() => ({
  count: document.querySelector('.list__count')?.textContent,
  sort: document.querySelector('.list__bar select')?.value,
  view: document.querySelector('.notice--view p')?.textContent ?? '',
  chosen: [...document.querySelectorAll('.filters__chosen button')].map((b) => b.getAttribute('aria-label')),
}))
/** 주소의 해시로 다시 연 화면이 지금 화면과 같다. */
async function sameAsHash(page, where) {
  await page.locator('.cards').waitFor({ state: 'attached' })
  const before = await shownState(page)
  await page.reload()
  await page.locator('.cards').waitFor({ state: 'attached' })
  await until(page, (count) => document.querySelector('.list__count')?.textContent === count, before.count)
  assert.deepEqual(await shownState(page), before, `${where}: 주소와 화면이 다르다`)
}
const keepFilters = () => scenario('#11 동 목록의 「전체 보기」는 필터·정렬을 남기고, 뒤로 가기·주소가 맞는다', async () => {
  const open = `${BASE}#dong=${encodeURIComponent('양지동')}`
  await withApp(MOBILE, async (page) => {
    await page.locator('.notice--view').waitFor()
    await page.locator('.list__find').click()
    await page.getByRole('combobox', { name: '정렬' }).selectOption('name')
    await page.getByRole('button', { name: /^구/ }).click()
    await page.getByRole('button', { name: '수정구', exact: true }).click()
    await page.getByRole('button', { name: '전체 보기' }).click()
    await counted(page, '70곳 가운데 22곳')
    assert.equal(await page.locator('.notice--view').count(), 0, '동 좁히기가 남았다')
    assert.equal(await page.getByRole('combobox', { name: '정렬' }).inputValue(), 'name', '정렬이 풀렸다')
    await page.getByRole('button', { name: '수정구 빼기' }).waitFor()
    assert.ok(!page.url().includes('dong='), '주소에 동이 남았다')
    await sameAsHash(page, '「전체 보기」 뒤')
    await page.goBack()
    await settle(page)
    await sameAsHash(page, '뒤로 가기 뒤')
  }, { url: open })
  await withApp(MOBILE, async (page) => {
    await page.locator('.notice--view').waitFor()
    await page.goBack()
    await page.locator('.notice--view').waitFor({ state: 'detached' })
    await counted(page, '70곳')
    assert.equal(new URL(page.url()).hash, '', '동 목록 이전 화면의 주소')
  }, { url: open })
})

/** 조건 칩 넷(재개발·재건축·값이 다른 사업·완료 제외)을 고른 화면 */
async function chooseFour(page) {
  await ready(page)
  const differs = page.getByRole('button', { name: DIFFERS, exact: true })
  await sheetTo(page, 'high')
  await page.locator('[data-group="types"]').click()
  await page.getByRole('button', { name: '재개발', exact: true }).click()
  await page.getByRole('button', { name: '재건축', exact: true }).click()
  await page.locator('[data-group="types"]').click()
  await differs.click()
  await page.locator('[data-group="phases"]').click()
  await page.getByRole('checkbox', { name: '완료한 사업 보기' }).uncheck()
  await page.locator('[data-group="phases"]').click()
}
const lowTab = () => scenario('#12 낮은 시트: 안 보이거나 잘린 단추에 Tab 이 닿지 않는다', () => withApp(MOBILE, async (page) => {
  await chooseFour(page)
  await sheetTo(page, 'low')
  await settle(page)
  const hidden = await page.evaluate(() => {
    let n = 0
    for (const el of document.querySelectorAll('.sheet :is(button, a[href], input, select, summary)')) {
      const r = el.getBoundingClientRect()
      const seen = r.height && r.bottom <= innerHeight + 1 && [[r.left + 4, r.top + 4], [r.right - 4, r.bottom - 4]].every(([x, y]) => el.contains(document.elementFromPoint(x, y)) || document.elementFromPoint(x, y)?.contains(el))
      if (!seen) { el.dataset.qaHidden = '1'; n++ }
    }
    return n
  })
  assert.ok(hidden > 0, '낮은 시트에 가려진 단추가 없어 검사할 수 없다')
  await page.locator('.sheet__handle').focus()
  const reached = []
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press('Tab')
    const bad = await page.evaluate(() => document.activeElement.dataset.qaHidden && (document.activeElement.getAttribute('aria-label') ?? document.activeElement.textContent.trim().slice(0, 20)))
    if (bad) reached.push(bad)
  }
  assert.deepEqual([...new Set(reached)].slice(0, 5), [], '낮은 시트에서 안 보이거나 잘린 단추에 Tab 이 닿는다')
}))

const focusKept = () => scenario('#12 누르면 사라지는 단추 뒤의 초점', () => withApp(MOBILE, async (page) => {
  await chooseFour(page)
  const press = async (name) => {
    const button = page.getByRole('button', { name, exact: true })
    await button.focus()
    await page.keyboard.press('Enter')
    await button.waitFor({ state: 'detached' })
  }
  const focused = () => page.evaluate(() => {
    const el = document.activeElement
    return el === document.body ? 'body' : el.matches('.list__count') ? '.list__count' : el.getAttribute('aria-label') ?? el.textContent.trim()
  })
  await press('재개발 빼기')
  assert.equal(await focused(), '재건축 빼기', '다음 칩')
  await press('완료한 사업 다시 보기')
  assert.equal(await focused(), '기관 자료끼리 값이 다른 사업만 조건 빼기', '앞 칩')
  await press('재건축 빼기')
  await press('기관 자료끼리 값이 다른 사업만 조건 빼기')
  assert.equal(await focused(), DIFFERS, '「자료마다 다름」 단추')
  await page.locator('[data-group="phases"]').click()
  await page.getByRole('checkbox', { name: '완료한 사업 보기' }).uncheck()
  await page.locator('[data-group="phases"]').click()
  await press('완료한 사업 다시 보기')
  assert.match(await focused(), /^단계/, '「단계」 단추')

  await page.goto(`${BASE}#dong=${encodeURIComponent('양지동')}`)
  await page.locator('.notice--view').waitFor()
  await press('전체 보기')
  assert.equal(await focused(), '.list__count', '「전체 보기」 뒤 건수 줄')
}))

// ── 계약 09 완료 조건(#13 #14 #15 #17 #20 #22 #23 #24. #16 은 5, #18·#19 는 단위 테스트) ──
const top = async (locator) => (await locator.boundingBox()).y

const foldedFind = () => scenario('#13 좁힌 목록: 중간 시트는 「검색·필터」 뒤, 펼치거나 높으면 카드 위(390·360)', async () => {
  for (const width of [390, 360]) {
    await withApp({ ...MOBILE, viewport: { width, height: 844 } }, async (page) => {
      for (const hash of [`dong=${encodeURIComponent('양지동')}`, 'lens=redevelopment:committee:association']) {
        const where = `${width}px ${hash.split('=')[0]}`
        await page.goto(`${BASE}#${hash}`)
        await page.locator('.notice--view').waitFor()
        const find = page.locator('.list__find')
        const search = page.locator('input.search')
        const card = page.locator('.card').first()
        await narrowedAtMid(page, where)
        assert.equal(await find.getAttribute('aria-expanded'), 'false', `${where}: 처음부터 펼쳐져 있다`)
        assert.equal(await search.count(), 0, `${where}: 접었는데 검색 칸이 있다`)
        await find.click()
        assert.equal(await find.getAttribute('aria-expanded'), 'true')
        assert.ok(await top(search) < await top(card) && await top(page.locator('.filters')) < await top(card), `${where}: 검색·필터가 카드 뒤에 있다`)
        await page.locator('[data-group="gus"]').click()
        await page.getByRole('button', { name: '수정구', exact: true }).click()
        await find.click()
        assert.equal(await search.count(), 0)
        assert.equal((await find.innerText()).trim(), '검색·필터 1', `${where}: 고른 필터 수`)
        assert.ok(await find.evaluate((el) => el.classList.contains('list__find--on')), `${where}: 고른 필터가 있다는 표시`)
        await mobileLayout(page, where)
        await sheetTo(page, 'high')
        assert.equal(await find.count(), 0, `${where}: 높은 시트에 펼침 단추`)
        assert.ok(await top(search) < await top(card), `${where}: 높은 시트에서 검색이 카드 뒤에 있다`)
        await sheetTo(page, 'mid')
      }
    })
  }
})

const trackedSteps = () => scenario('#14 시행 방식: 이름·설명, 고른 방식만 센 건수와 목록, 주소 lens·track', () => withApp(MOBILE, async (page) => {
  const { projects } = data('projects.json')
  const here = (type, step, track) => projects.filter((p) => p.type === type && p.stage.step === step && (!track || p.stage.track === track)).length
  const query = () => Object.fromEntries(new URLSearchParams(new URL(page.url()).hash.slice(1)))
  const chip = (name) => page.locator('.procedure__track').getByRole('button', { name, exact: true })
  const counts = () => page.locator('.procedure li').evaluateAll((items) => items.map((li) => Number(li.textContent.match(/지금 이 단계인 사업 (\d+)곳/)?.[1])))
  const { stepsFor } = await dev.ssrLoadModule('/src/model/stage.ts')
  await page.goto(`${BASE}#tab=policies`)
  await chip('조합 방식').waitFor()
  await sheetTo(page, 'high')
  assert.equal(await page.locator('.procedure__track legend').innerText(), '시행 방식')
  assert.ok((await page.locator('.procedure__track legend').boundingBox()).width > 20, '「시행 방식」 이 눈에 보이지 않는다')
  assert.ok(await page.getByText('조합 방식은 소유자들이 조합을 만들어 사업을 맡고, 공공·지정 시행은 지정된 공공기관이나 신탁회사 등이 맡습니다.').isVisible(), '방식 설명')
  for (const [track, name] of [['association', '조합 방식'], ['public', '공공·지정 시행']]) {
    if (track === 'public') await chip(name).click()
    assert.deepEqual(await counts(), stepsFor('redevelopment', track).map((step) => here('redevelopment', step, track)), `${name}: 단계별 건수`)
  }
  await until(page, () => new URLSearchParams(location.hash.slice(1)).get('track') === 'public')
  await page.reload()
  await chip('공공·지정 시행').waitFor()
  assert.equal(await chip('공공·지정 시행').getAttribute('aria-pressed'), 'true', '주소의 방식이 남지 않았다')
  const n = here('redevelopment', 'developer', 'public')
  const listed = async (title, where) => {
    await counted(page, `70곳 가운데 ${n}곳`)
    assert.equal(await page.locator('.notice--view p').innerText(), title, where)
    assert.equal(await page.locator('.card').count(), n, where)
  }
  await page.locator('.procedure li', { has: page.locator('.procedure__name', { hasText: '사업시행자 지정' }) }).getByRole('button').click()
  await listed('재개발(공공·지정 시행) · 지금 사업시행자 지정 단계', '넘어간 목록')
  assert.equal(query().lens, 'redevelopment:developer:public')
  await page.reload()
  await listed('재개발(공공·지정 시행) · 지금 사업시행자 지정 단계', '다시 연 목록')
  await page.goto(`${BASE}#lens=redevelopment:developer`)
  await listed('재개발 · 지금 사업시행자 지정 단계', '방식이 없는 옛 주소')

  await page.goto(`${BASE}#tab=policies&proc=special-zone`)
  await chip('공공·지정 시행').waitFor()
  const unknown = here('special-zone', 'plan', 'undecided')
  assert.ok(unknown > 0, '방식 자료가 없는 사업이 없어 검사할 수 없다')
  const first = page.locator('.procedure li').first()
  assert.equal(await first.locator('.procedure__unknown').innerText(), `시행 방식 자료가 없는 ${unknown}곳은 세지 않았습니다.`)
  assert.ok((await first.innerText()).includes('지금 이 단계인 사업 0곳'), '방식을 모르는 사업을 셌다')
}))

const policyWords = () => scenario('#15 #17 #20 법 카드의 쉬운 뜻·주택법 「허가와 승인」, 신흥3 기사 원천', () => withApp(DESKTOP, async (page) => {
  await ready(page)
  await page.getByRole('tab', { name: '제도' }).click()
  const card = (id) => page.locator(`#policy-${id}`)
  await card('law-housing').waitFor()
  for (const [id, words] of [['law-urban-renewal', ['토지등소유자', '구분소유자']], ['law-small-scale', ['토지등소유자', '구분소유자']]]) {
    const body = await card(id).textContent()
    for (const word of words) assert.equal(body[body.indexOf(word) + word.length], '(', `${id}: 처음 나온 「${word}」 에 뜻이 없다`)
  }
  assert.ok((await card('law-old-town').textContent()).includes('땅 넓이에 견준 건물 지상층 바닥 넓이의 비율'), '용적률의 뜻')
  await card('law-housing').locator('summary').click()
  await has(card('law-housing'), '2026년 9월 8일', '허가와 승인', '시장의 허가 대상', '30세대 이상이면 사업계획승인 대상', '제66조, 제15조, 시행령 제27조')
  await inspectScreen(page, '법 카드')
  await page.getByRole('tab', { name: '사업' }).click()
  await pick(page, 'c-27031')
  assert.match(await page.locator('.detail .links a', { hasText: '비전성남 기사' }).getAttribute('href'), /uid=22380$/)
  await page.getByRole('button', { name: '자료 안내' }).click()
  await has(page.getByRole('dialog'), '비전성남 기사(신흥3 시공자 선정)', '비전성남 기사(분당 2026년 선정 구역)')
}))

const policyEscape = () => scenario('#22 제도 탭의 Esc 는 숨은 사업 선택과 주소를 바꾸지 않는다', () => withApp(DESKTOP, async (page) => {
  await ready(page)
  await pick(page, 'c-27001')
  await page.getByRole('tab', { name: '제도' }).click()
  await page.locator('.policy').first().waitFor()
  const before = page.url()
  assert.match(before, /p=c-27001/)
  await page.keyboard.press('Escape')
  await settle(page)
  assert.equal(page.url(), before, '주소가 바뀌었다')
  await page.getByRole('tab', { name: '사업' }).click()
  await page.locator('.detail h2', { hasText: '은행주공' }).waitFor()
}))

const chooserFocus = () => scenario('#23 고르는 창: 「닫기」의 화살표, Tab 으로 벗어나면 닫힘, 닫으면 지도로 초점', () => withApp(DESKTOP, async (page) => {
  const at = await overlapPoint(page)
  const chooser = page.getByRole('dialog', { name: '겹친 사업 고르기' })
  const close = chooser.getByRole('button', { name: '닫기' })
  const options = chooser.locator('li button')
  const focused = (locator) => locator.evaluate((el) => el === document.activeElement)
  const open = async () => {
    await page.mouse.click(at.x, at.y)
    await chooser.waitFor()
  }
  const backOnMap = async (how) => {
    await chooser.waitFor({ state: 'detached' })
    assert.equal(await page.evaluate(() => document.activeElement.tagName), 'CANVAS', `${how}: 초점이 지도로 돌아오지 않았다`)
  }
  await open()
  await close.focus()
  await page.keyboard.press('ArrowDown')
  assert.ok(await focused(options.first()), '「닫기」에서 아래 화살표')
  await close.focus()
  await page.keyboard.press('ArrowUp')
  assert.ok(await focused(options.last()), '「닫기」에서 위 화살표')
  await page.keyboard.press('Tab')
  await backOnMap('마지막 항목에서 Tab')
  await open()
  await close.focus()
  await page.keyboard.press('Shift+Tab')
  await backOnMap('「닫기」에서 Shift+Tab')
  await open()
  await page.keyboard.press('Escape')
  await backOnMap('Esc')
  await open()
  await close.click()
  await backOnMap('「닫기」')
  await noDetail(page)
}))

const skipFromHigh = () => scenario('#24 높은 시트의 건너뛰기: 중간으로 낮추고 지도 단추로(보통·200%·320×568)', async () => {
  for (const [label, options, before] of [['390×844', MOBILE], ['390×844 200%', MOBILE, largeText], ['320×568', { ...MOBILE, viewport: { width: 320, height: 568 } }]]) {
    await withApp(options, async (page) => {
      await ready(page)
      if (before) assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize), '32px')
      if (!(await page.locator('.sheet--high').count())) await sheetTo(page, 'high')
      await page.locator('.skip').focus()
      await page.keyboard.press('Enter')
      await page.locator('.sheet--mid').waitFor()
      await until(page, () => !!document.activeElement.closest('.app__controls'))
      await settle(page)
      await onTop(page, page.locator('.app__controls button:focus'), `${label}: 초점을 받은 지도 단추`)
    }, { before })
  }
})

// ── 계약 10 완료 조건(#25 #26 #27 #31 #33) ──
const reviewNote = () => scenario('#25 「연결 확인 중」 표시와 한 줄 설명(그런 제도가 있을 때만)', () => withApp(MOBILE, async (page) => {
  const note = '이 제도가 이 사업에 적용되는지 저희가 아직 확인하지 못했습니다.'
  const { links } = data('policies.json')
  const review = links.find((l) => l.status === 'review')?.projectId
  assert.ok(review, '확인 중인 연결이 없어 검사할 수 없다')
  const plain = data('projects.json').projects.find((p) => p.policies.length && !links.some((l) => l.projectId === p.id && l.status === 'review')).id
  for (const [id, flagged] of [[review, true], [plain, false]]) {
    await page.goto(`${BASE}#p=${id}`)
    await page.locator('.detail h2', { hasText: data('projects.json').projects.find((p) => p.id === id).name }).waitFor()
    await sheetTo(page, 'high')
    const flags = page.locator('.chip__flag')
    assert.deepEqual(await flags.allInnerTexts(), flagged ? links.filter((l) => l.projectId === id && l.status === 'review').map(() => '연결 확인 중') : [], id)
    assert.deepEqual(await page.locator('.policies__unchecked').allInnerTexts(), flagged ? [note] : [], id)
    assert.ok(!(await page.locator('.detail').textContent()).includes('검토 필요'), '「검토 필요」 가 남아 있다')
    if (flagged) {
      await page.locator('.policies__unchecked').scrollIntoViewIfNeeded()
      await seen(page, '.policies__unchecked', '설명 한 줄')
      await mobileLayout(page, '확인 중 상세')
    }
  }
}))

const threeTracks = () => scenario('#26 재건축·가로주택·소규모의 시행 방식: 처음은 조합, 공공은 시행자 지정', () => withApp(DESKTOP, async (page) => {
  const { projects } = data('projects.json')
  const { stepsFor } = await dev.ssrLoadModule('/src/model/stage.ts')
  const { stepLabel } = await dev.ssrLoadModule('/src/model/labels.ts')
  for (const type of ['reconstruction', 'street-housing', 'small-scale']) {
    await page.goto(`${BASE}#tab=policies&proc=${type}`)
    const chips = page.locator('.procedure__track')
    await chips.waitFor()
    for (const [track, name] of [['association', '조합 방식'], ['public', '공공·지정 시행']]) {
      const chip = chips.getByRole('button', { name, exact: true })
      if (track === 'association') assert.equal(await chip.getAttribute('aria-pressed'), 'true', `${type}: 처음 방식`)
      else await chip.click()
      const names = await page.locator('.procedure__name').allInnerTexts()
      assert.deepEqual(names, stepsFor(type, track).map((s) => stepLabel(s, type)), `${type} ${name}: 절차 칸`)
      assert.equal(names.includes('사업시행자 지정'), track === 'public', `${type} ${name}: 사업시행자 지정`)
      assert.equal(names.includes('조합설립인가'), track === 'association', `${type} ${name}: 조합설립인가`)
      const counted = await page.locator('.procedure li').evaluateAll((items) => items.map((li) => Number(li.textContent.match(/지금 이 단계인 사업 (\d+)곳/)?.[1])))
      assert.deepEqual(counted, stepsFor(type, track).map((s) => projects.filter((p) => p.type === type && p.stage.step === s && p.stage.track === track).length), `${type} ${name}: 건수`)
    }
  }
}))

const ageTable = () => scenario('#27 기간 표는 조례 카드 안에 하나, 주의 문장이 보이고 390·360 에서 넘치지 않는다', async () => {
  const { warning, rows } = data('policies.json').policies.find((p) => p.table).table
  for (const width of [390, 360]) {
    await withApp({ ...MOBILE, viewport: { width, height: 844 } }, async (page) => {
      await page.goto(`${BASE}#tab=policies`)
      const box = page.locator('#policy-ordinance-seongnam .policy__table')
      await box.waitFor()
      await sheetTo(page, 'high')
      assert.equal(await page.locator('.age-table').count(), 1, '표가 한 개가 아니다')
      assert.equal(await box.locator('.age-table tbody tr').count(), rows.length, '표의 줄')
      await box.getByText(warning).evaluate((el) => el.scrollIntoView({ block: 'center' }))
      assert.equal(await box.locator(':scope > .warn').innerText(), warning, '주의 문장')
      await seen(page, '#policy-ordinance-seongnam .policy__table > .warn', '주의 문장')
      const over = await box.evaluate((el) => {
        const body = el.closest('.panel__body')
        const table = el.querySelector('table')
        return { page: document.documentElement.scrollWidth - innerWidth, body: body.scrollWidth - body.clientWidth, table: Math.round(table.getBoundingClientRect().right - el.getBoundingClientRect().right) }
      })
      assert.ok(over.page <= 0 && over.body <= 1 && over.table <= 1, `${width}px: 가로로 넘친다 ${JSON.stringify(over)}`)
      await inspectScreen(page, '기간 표')
      if (width === 390) await shot(page, 'mobile-age-table')
    })
  }
})

const prepName = () => scenario('#31 특별정비 첫 칸은 「기본계획·구역 준비」, 선도지구 4곳은 사건·제도로 보인다', () => withApp(DESKTOP, async (page) => {
  const { projects } = data('projects.json')
  const lead = data('policies.json').links.filter((l) => l.policyId === 'program-lead-district').map((l) => l.projectId)
  assert.equal(lead.length, 4, '선도지구 연결')
  // 사건 표시는 끝에 판정해, 나머지 검사가 첫 사업에서 멈추지 않게 한다.
  const unseen = []
  for (const id of lead) {
    await page.goto(`${BASE}#p=${id}`)
    await page.locator('.detail h2', { hasText: projects.find((p) => p.id === id).name }).waitFor()
    assert.equal(await page.locator('.timeline__name').first().innerText(), '기본계획·구역 준비', id)
    const all = await page.locator('.detail').textContent()
    if (!/선도지구 (선정|지정)/.test(all)) unseen.push(id)
    await page.locator('.detail .chip', { hasText: '분당 선도지구' }).waitFor()
    assert.ok(!all.includes('기본계획·선도지구'), `${id}: 옛 칸 이름`)
  }
  await page.goto(`${BASE}#p=n-bd17`)
  await page.locator('.now__step', { hasText: '기본계획·구역 준비' }).waitFor()
  assert.deepEqual(unseen, [], '상세에 「선도지구 선정·지정」 사건이 보이지 않는 사업')
}))

const policyView = () => scenario('#33 상세를 내려 본 뒤 제도 칩·제도 탭: 제목 「제도 안내」, 첫 자리, 상세 유지', async () => {
  const titled = async (page, where) => {
    await page.locator('.policies').waitFor()
    assert.equal(await page.locator('.sheet__title').innerText(), '제도 안내', `${where}: 시트 제목`)
    assert.match(await page.locator('.sheet__handle').getAttribute('aria-label'), /^제도 안내\./, `${where}: 읽는 이름`)
  }
  const scrolled = async (page) => {
    await page.locator('.panel__body').evaluate((el) => { el.scrollTop = el.scrollHeight })
    assert.ok(await page.locator('.panel__body').evaluate((el) => el.scrollTop > 100), '상세를 내리지 못했다')
  }
  const fromTop = async (page, where) => assert.equal(await page.locator('.panel__body').evaluate((el) => el.scrollTop), 0, `${where}: 맨 위에서 시작하지 않는다`)
  const detail = (page) => page.locator('.detail h2', { hasText: '은행주공' }).waitFor()
  await withApp(MOBILE, async (page) => {
    await page.goto(`${BASE}#p=c-27001`)
    await detail(page)
    await sheetTo(page, 'high')
    await scrolled(page)
    const chip = page.locator('.detail .chip').first()
    const name = (await chip.innerText()).trim()
    await chip.click()
    await titled(page, '제도 칩')
    await settle(page)
    await seen(page, '.policy:focus h4', '누른 제도 카드')
    assert.equal(await page.locator('.policy:focus h4').innerText(), name)
    await page.getByRole('tab', { name: '사업' }).click()
    await detail(page)
    // 휴대전화의 상세에는 탭 줄이 없다. 탭으로 들어온 것과 같은 화면은 주소로 연다.
    await sheetTo(page, 'high')
    await scrolled(page)
    await page.goto(`${BASE}#tab=policies&p=c-27001`)
    await titled(page, '제도 탭')
    await fromTop(page, '제도 탭')
    await page.getByRole('tab', { name: '사업' }).click()
    await detail(page)
  })
  await withApp(DESKTOP, async (page) => {
    await ready(page)
    await pick(page, 'c-27001')
    await scrolled(page)
    await page.getByRole('tab', { name: '제도' }).click()
    await page.locator('.policies').waitFor()
    await fromTop(page, '데스크톱 제도 탭')
    await page.getByRole('tab', { name: '사업' }).click()
    await detail(page)
  })
})

/** context 를 동시에 3개까지만 연다. mobileShots 는 안에서 하나를 더 열므로 마지막에 혼자 돌린다. */
const queue = [mapJob, firstScreen, details, mobile, policies, filtering, keyboard, sourcesDialog, still,
  () => followSearch(DESKTOP, '1440'), () => followSearch(MOBILE, '390'), controlGap, addresses, narrowing,
  () => fits('글자 200% 1440×900', { width: 1440, height: 900 }, true), () => fits('글자 200% 390×844', { width: 390, height: 844 }, true),
  ...[[960, 640], [320, 568], [844, 390], [720, 450]].map(([width, height]) => () => fits(`${width}×${height}`, { width, height })),
  tiltAndChooser, skipAndEscape, tileFailure,
  lensAtMid, plainNow, plainDesktop, boundaryLine, filterRow, openTrack, keepFilters, lowTab, focusKept,
  foldedFind, trackedSteps, policyWords, policyEscape, chooserFocus, skipFromHigh,
  reviewNote, threeTracks, ageTable, prepName, policyView]
try {
  await Promise.all([0, 1, 2].map(async () => { while (queue.length) await queue.shift()() }))
  await mobileShots()
  await scenario('2 바깥 요청 0건', async () => assert.deepEqual([...new Set(outside)], [], `바깥 요청 ${outside.length}건`))
} finally {
  await browser.close()
  await dev.close()
}
failures.forEach((f) => console.log(`실패  ${f}`))
console.log(failures.length ? `브라우저 검증 실패 ${failures.length}/${count}` : `브라우저 검증 통과 ${count}개 시나리오 · 캡처 qa/screenshots/`)
process.exit(failures.length ? 1 : 0)
