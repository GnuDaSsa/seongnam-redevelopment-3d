// 개발 중 빠른 확인용: node qa/shot.mjs <url> <출력.png> [폭x높이]
import { chromium } from 'playwright-core'

const [url, out, size = '1440x900'] = process.argv.slice(2)
if (!url || !out) {
  console.error('사용법: node qa/shot.mjs <url> <출력.png> [폭x높이]')
  process.exit(2)
}
const [width, height] = size.split('x').map(Number)
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: width < 500 ? 2 : 1, locale: 'ko-KR' })
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(m.type(), m.text().slice(0, 300)))
page.on('pageerror', (e) => console.log('pageerror', e.message))
page.on('response', (r) => r.status() >= 400 && console.log(r.status(), r.url()))
await page.goto(url, { waitUntil: 'networkidle' })
// 지도 그림이 이어서 같아지면 다 그린 것으로 본다.
let before
for (const end = Date.now() + 10000; Date.now() < end;) {
  const now = await page.screenshot({ path: out })
  if (before?.equals(now)) break
  before = now
  await new Promise((r) => setTimeout(r, 250))
}
await browser.close()
