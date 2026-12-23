/**
 * 한 번에 돌리는 검증 하네스.
 *   npm run verify          전체(타입·린트·테스트·빌드·정책·브라우저)
 *   npm run verify:quick    브라우저 제외
 * 포트는 QA_PORT 로 바꾼다. 결과는 qa/verify.json (저장소에는 올리지 않는다).
 */
import { spawn } from 'node:child_process'
import { readdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const quick = process.argv.includes('--quick')
const port = process.env.QA_PORT ?? '4174'
const base = `http://127.0.0.1:${port}/`
const bin = (name) => fileURLToPath(new URL(`../node_modules/.bin/${name}`, import.meta.url))

const run = (command, args, env = {}) => new Promise((resolve) => {
  const child = spawn(command, args, { cwd: root, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] })
  let output = ''
  child.stdout.on('data', (d) => (output += d))
  child.stderr.on('data', (d) => (output += d))
  child.on('error', (e) => resolve({ ok: false, output: String(e) }))
  child.on('close', (code) => resolve({ ok: code === 0, output }))
})

async function browser() {
  const server = spawn(process.execPath, [fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url)), 'preview', '--host', '127.0.0.1', '--port', port, '--strictPort'], { cwd: root, stdio: 'ignore' })
  let exited = false
  server.on('exit', () => (exited = true))
  try {
    for (let i = 0; ; i++) {
      // 다른 서버가 같은 포트를 쓰고 있으면 그쪽을 검사하지 않고 멈춘다.
      if (exited) return { ok: false, output: `미리보기 서버가 켜지지 않았다. 포트 ${port} 사용 여부를 확인한다.` }
      if (i > 5 && (await fetch(base).then((r) => r.ok, () => false))) break
      if (i > 60) return { ok: false, output: '미리보기 서버 응답 없음' }
      await new Promise((r) => setTimeout(r, 150))
    }
    return await run(process.execPath, ['qa/e2e.mjs'], { QA_URL: base })
  } finally {
    server.kill()
  }
}

// qa/lib 의 시험은 vitest 가 보지 않는다. 폴더를 넘기는 법은 Node 판마다 달라 파일을 하나씩 넘긴다.
const libTests = readdirSync(new URL('./lib/', import.meta.url)).filter((f) => f.endsWith('.test.mjs')).map((f) => `qa/lib/${f}`)

// 같은 묶음은 서로 기대지 않으므로 동시에 돌린다. 묶음 하나가 실패하면 다음 묶음으로 가지 않는다.
const groups = [
  [
    ['타입 검사', () => run(bin('tsc'), ['-b'])],
    ['린트', () => run(bin('oxlint'), ['src', 'scripts', 'vite.config.ts', '--deny-warnings'])],
    ['단위 테스트', () => run(bin('vitest'), ['run'])],
    ['검사 함수 테스트', () => run(process.execPath, ['--test', ...libTests])],
  ],
  [['빌드', () => run(bin('vite'), ['build'])]],
  [['정책 검사', () => run(process.execPath, ['qa/policy.mjs'])], ...(quick ? [] : [['브라우저 검증', browser]])],
]
const results = []
const began = Date.now()
for (const group of groups) {
  await Promise.all(group.map(async ([name, stage]) => {
    const t = Date.now()
    const { ok, output } = await stage()
    const seconds = +((Date.now() - t) / 1000).toFixed(1)
    results.push({ name, ok, seconds })
    const detail = !ok || ['정책 검사', '브라우저 검증'].includes(name) ? `\n${output.trim().split('\n').slice(-40).map((l) => `      ${l}`).join('\n')}` : ''
    console.log(`${ok ? '통과' : '실패'}  ${name}  ${seconds}s${detail}`)
  }))
  if (results.some((r) => !r.ok)) break
}
const passed = results.length === groups.flat().length && results.every((r) => r.ok)
writeFileSync(fileURLToPath(new URL('./verify.json', import.meta.url)), `${JSON.stringify({ at: new Date().toISOString(), mode: quick ? 'quick' : 'full', passed, results }, null, 2)}\n`)
console.log(`${passed ? '전체 통과' : '검증 실패'} · ${((Date.now() - began) / 1000).toFixed(1)}s`)
process.exit(passed ? 0 : 1)
