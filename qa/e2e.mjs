/**
 * 실제 Chrome 검증. `npm run build && npm run preview` 를 켠 뒤 `npm run qa` (또는 `npm run verify`).
 * 하나의 Chrome 에서 context 를 동시에 3개까지 쓴다. 고정 대기 대신 화면 상태를 기다린다.
 * 지도 안의 도형 수는 확인용 쪽 dev-map.html 로 센다(배포 빌드에 없으므로 Vite 개발 서버를 잠깐 띄운다).
 */
import assert from 'node:assert/strict'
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
const FIXED = '공개 자료를 모아 보여 주는 참고용 지도입니다. 투자 판단 자료가 아닙니다.'
const BANNED = ['유망', '호재', '저평가', '시세', '수익', '프리미엄', '분담금', '사업성', '매수', '매도', '추천', '재건축 가능', '재개발 가능', '예상 준공', '지연']

const failures = []
const outside = []
let count = 0
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist'] })
const dev = await createServer({ root, logLevel: 'silent', cacheDir: 'node_modules/.vite-qa', server: { host: '127.0.0.1', port: 48291, hmr: false } })
await dev.listen()
const DEV = dev.resolvedUrls.local[0]

/** 시나리오 하나. 실패해도 나머지를 돌린 뒤 모아서 알린다. */
async function scenario(name, run) {
  count++
  const start = Date.now()
  try {
    await run()
    console.log(`  통과  ${name}  ${((Date.now() - start) / 1000).toFixed(1)}s`)
  } catch (error) {
    failures.push(`${name}: ${String(error.message).split('\n').slice(0, 4).join(' / ')}`)
    console.log(`  실패  ${name}`)
  }
}

/** 새 context 와 page. 바깥 요청은 세고 막으며, 콘솔 오류를 모은다. */
async function open(options, url = BASE) {
  const context = await browser.newContext(options)
  context.setDefaultTimeout(8000)
  const origin = new URL(url).origin
  await context.route((u) => /^(https?|wss?):$/.test(u.protocol) && u.origin !== origin, (route) => route.abort())
  context.on('request', (r) => {
    const u = new URL(r.url())
    if (/^(https?|wss?):$/.test(u.protocol) && u.origin !== origin) outside.push(u.origin)
  })
  const page = await context.newPage()
  const errors = []
  let requested = Date.now()
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 200)))
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)))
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
async function until(page, predicate) {
  for (const end = Date.now() + 15000; !(await page.evaluate(predicate));) {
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
    await scenario('3 등급별 표현: 윤곽 19(면 31)·원 47(빈 원 13)·동 표지 4', async () => {
      await mapReady(page)
      const s = await sourceData(page)
      assert.equal(new Set(s.areas.map((a) => a.projectId)).size, 19, '윤곽 사업 수')
      assert.equal(s.areas.length, 31, '단지 면 수')
      assert.equal(s.points.length, 47, '원 수')
      assert.equal(s.points.filter((p) => p.hollow).length, 13, '빈 원 수')
      assert.equal(s.badges.length, 4, '동 표지 수')
      assert.equal(s.badges.reduce((n, b) => n + Number(b.text.match(/(\d+)곳/)[1]), 0), 4, '동 표지 숫자 합')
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
  await pick(page, 'c-27028')
  await has(detail, '산성동 안에 있다는 것까지만 확인했습니다. 지도에 위치를 찍지 않았습니다.')
  await back(page)
  await pick(page, 'c-17054')
  await has(detail, '단계 자료가 없습니다')
  await inspectScreen(page, '양지동 427 상세')
  await back(page)
  await pick(page, 'c-27003')
  await has(detail, '자료마다 다름', '마지막 기록 2022년 7월')
  await inspectScreen(page, '상대원2 상세')
  assert.deepEqual(page.errors, [], '콘솔 오류')
}))

const policies = () => scenario('7 제도 탭: 카드 11·재건축 11칸·주의 문장·관련 사업 6곳', () => withPage(DESKTOP, async (page) => {
  await page.getByRole('tab', { name: '제도' }).click()
  assert.equal(await page.locator('.policy').count(), 11, '카드 수')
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

const mobileShots = () => scenario('휴대전화 캡처: 원도심 탑뷰·입체, 동 목록', () => withPage(MOBILE, async (page) => {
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

/** context 를 동시에 3개까지만 연다. mobileShots 는 안에서 하나를 더 열므로 마지막에 혼자 돌린다. */
const queue = [mapJob, firstScreen, details, mobile, policies, filtering, keyboard, sourcesDialog, still]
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
