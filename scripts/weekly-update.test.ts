// 가짜 원격(로컬 bare 저장소)과 gh 대역으로 돈다. GitHub 와 시청에는 닿지 않는다. 자료는 모두 지어낸 것이다.
import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const SCRIPT = fileURLToPath(new URL('./weekly-update.mjs', import.meta.url))
const C_FILE = 'data/source/seongnam-city-projects/projects.json'
const G_FILE = 'data/source/gg-general-redevelopment/seongnam.csv'
const NOREPLY = '1+t@users.noreply.github.com'

// 전화번호·전자우편 모양은 정책 검사에 걸리지 않게 이어 붙인다.
const TEL = ['031', '000', '0000'].join('-')
const MAIL = ['me', 'personal.test'].join('@')

const FAKE_GH = `#!/usr/bin/env node
const fs = require('fs'); const f = process.env.FAKE_GH; const s = JSON.parse(fs.readFileSync(f)); const a = process.argv.slice(2)
const opt = (n) => a[a.indexOf(n) + 1]; const save = () => fs.writeFileSync(f, JSON.stringify(s))
const open = (list) => list.filter((x) => x.state === 'OPEN')
if (a[0] === 'pr' && a[1] === 'view') console.log(JSON.stringify(s.prs[a[2] - 1]))
else if (a[1] === 'list') console.log(JSON.stringify(open(a[0] === 'pr' ? s.prs : s.issues)))
else if (a[0] === 'pr') { s.prs.push({ number: s.prs.length + 1, state: 'OPEN', title: opt('--title'), body: fs.readFileSync(opt('--body-file'), 'utf8'), head: opt('--head'), base: opt('--base'), draft: a.includes('--draft') }); save(); console.log('https://github.test/o/r/pull/' + s.prs.length) }
else if (a[0] === 'issue') { s.issues.push({ number: s.issues.length + 1, state: 'OPEN', title: opt('--title'), body: opt('--body') }); save(); console.log('https://github.test/o/r/issues/' + s.issues.length) }
`
const FAKE_UPDATE = `const fs = require('fs'); const os = require('os'); const path = require('path')
const c = JSON.parse(fs.readFileSync(process.env.FAKE_CONTROL)); const dry = process.argv.includes('--dry-run')
if (c.code === 1) { console.error('자료 확인 실패: 받지 못했습니다 ' + process.cwd() + ' "원천 글" ${TEL}'); process.exit(1) }
const prev = fs.readFileSync('${C_FILE}', 'utf8'); fs.appendFileSync(process.env.FAKE_CONTROL + '.seen', prev.trim() + '\\n')
if (c.code === 0) process.exit(0)
const dir = dry ? fs.mkdtempSync(path.join(os.tmpdir(), 'rep-')) : 'data/local/update'; fs.mkdirSync(dir, { recursive: true })
fs.writeFileSync(path.join(dir, 'd.pr.md'), '# 자료 확인\\n- [' + c.code + '] c-1: 시험 까닭\\n위치 ' + process.cwd() + '/x.json /Users/someone/y ${TEL} ${MAIL}\\n원문: https://example.test/tmp/1\\n')
if (!dry && c.code < 20) { fs.writeFileSync('${C_FILE}', JSON.stringify([c.version]) + '\\n'); fs.writeFileSync('public/data/p.json', JSON.stringify(c.version)) }
console.log('보고: ' + path.join(dir, 'd.md') + ' (공개용 d.pr.md)'); process.exit(c.code)
`
const FAKE_VERIFY = `const c = JSON.parse(require('fs').readFileSync(process.env.FAKE_CONTROL)); console.log((c.verifyFails ? '실패' : '통과') + '  단위 테스트  1s'); console.log('      ' + process.cwd()); process.exit(c.verifyFails ? 1 : 0)`

let box: string
let env: NodeJS.ProcessEnv
const at = (...p: string[]) => join(box, ...p)
const write = (file: string, text: string) => {
  mkdirSync(join(file, '..'), { recursive: true })
  writeFileSync(file, text)
}
const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env, encoding: 'utf8' }).trim()
const gh = () => JSON.parse(readFileSync(at('gh.json'), 'utf8')) as { prs: { state: string; body: string; head: string; base: string; draft: boolean }[]; issues: { title: string; body: string }[] }
const setPr = (state: string) => {
  const s = gh()
  s.prs.at(-1)!.state = state
  writeFileSync(at('gh.json'), JSON.stringify(s))
}
const weekly = (control: { code: number; version?: number; verifyFails?: boolean }, ...args: string[]) => {
  writeFileSync(at('control.json'), JSON.stringify(control))
  return spawnSync(process.execPath, [SCRIPT, ...args], { env, encoding: 'utf8' })
}
const main = (file: string) => readFileSync(at('main', file), 'utf8').trim()
const seen = () => readFileSync(at('control.json.seen'), 'utf8').trim().split('\n').at(-1)

beforeEach(() => {
  box = mkdtempSync(join(tmpdir(), 'weekly-'))
  write(at('bin/gh'), FAKE_GH)
  chmodSync(at('bin/gh'), 0o755)
  write(at('gh.json'), JSON.stringify({ prs: [], issues: [] }))
  // 이 컴퓨터의 기본 주소가 커밋에 들어가면 안 된다.
  write(at('gitconfig'), `[user]\n name = 개인\n email = ${MAIL}\n[init]\n defaultBranch = main\n`)
  env = {
    ...process.env, PATH: `${at('bin')}${delimiter}${process.env.PATH}`, GIT_CONFIG_GLOBAL: at('gitconfig'), GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_EMAIL: MAIL, GIT_COMMITTER_EMAIL: MAIL,
    MAIN_DIR: at('main'), UPDATE_DIR: at('update'), FAKE_GH: at('gh.json'), FAKE_CONTROL: at('control.json'),
  }
  git(box, 'init', '--quiet', '--bare', 'origin.git')
  git(box, 'clone', '--quiet', 'origin.git', 'main')
  write(at('main/.gitignore'), `node_modules\ndata/local/\n${C_FILE}\n${G_FILE}\n`)
  write(at('main/package.json'), JSON.stringify({ name: 'f', version: '1.0.0', scripts: { 'data:update': 'node update.cjs', 'verify:quick': 'node verify.cjs' } }))
  write(at('main/package-lock.json'), JSON.stringify({ name: 'f', version: '1.0.0', lockfileVersion: 3, requires: true, packages: { '': { name: 'f', version: '1.0.0' } } }))
  write(at('main/update.cjs'), FAKE_UPDATE)
  write(at('main/verify.cjs'), FAKE_VERIFY)
  write(at('main/public/data/p.json'), '0')
  write(at('main', C_FILE), '[0]\n')
  write(at('main', G_FILE), 'a\n')
  git(at('main'), 'config', 'user.name', 't')
  git(at('main'), 'config', 'user.email', NOREPLY)
  git(at('main'), 'add', '-A')
  git(at('main'), '-c', 'commit.gpgsign=false', 'commit', '--quiet', '--author', `t <${NOREPLY}>`, '-m', 'first')
  git(at('main'), 'push', '--quiet', 'origin', 'HEAD:main')
})
afterEach(() => rmSync(box, { recursive: true, force: true }))

describe('weekly-update', { timeout: 60_000 }, () => {
  it('0 은 기록만 하고 작업 폴더를 건드리지 않는다', () => {
    const run = weekly({ code: 0 })
    expect(run.status).toBe(0)
    expect(gh()).toEqual({ prs: [], issues: [] })
    expect(git(at('main'), 'status', '--porcelain')).toBe('')
    expect(readFileSync(at('update/logs/weekly.log'), 'utf8')).toContain('바뀐 것 없음')
    expect(existsSync(at('update/lock'))).toBe(false)
  })

  it('10 은 PR, 열려 있으면 대기, 합쳐지면 승인 판을 올린다', () => {
    const before = git(at('origin.git'), 'rev-parse', 'main')
    expect(weekly({ code: 10, version: 1 }).status).toBe(0)
    const [pr] = gh().prs
    expect(pr).toMatchObject({ base: 'main', draft: false })
    expect(pr.head).toMatch(/^data-update\/\d{4}-\d{2}-\d{2}$/)
    expect(pr.body).toContain('통과  단위 테스트')
    expect(pr.body).toContain('https://example.test/tmp/1')
    expect(pr.body.endsWith('🤖 Generated with [Claude Code](https://claude.com/claude-code)')).toBe(true)
    expect(pr.body).not.toMatch(/\/Users\/|weekly-|031-000|personal\.test/)
    const [author, committer, message] = git(at('origin.git'), 'log', '-1', '--format=%ae%x00%ce%x00%B', pr.head).split('\0')
    expect([author, committer]).toEqual([NOREPLY, NOREPLY])
    expect(message.trim().endsWith('Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>')).toBe(true)
    expect(git(at('origin.git'), 'ls-tree', '-r', '--name-only', pr.head)).not.toContain(C_FILE)
    expect(git(at('origin.git'), 'rev-parse', 'main')).toBe(before)
    expect(main(C_FILE)).toBe('[0]')

    expect(weekly({ code: 10, version: 2 }).stdout).toContain('승인 대기')
    expect(gh().prs).toHaveLength(1)

    setPr('MERGED')
    weekly({ code: 0 })
    expect(main(C_FILE)).toBe('[1]')
    expect(seen()).toBe('[1]')
    const [kept] = readdirSync(at('main/data/local/history'))
    expect(main(`data/local/history/${kept}/${C_FILE}`)).toBe('[0]')
    expect(git(at('main'), 'status', '--porcelain')).toBe('')
  })

  it('닫힌 PR 의 대기 판은 버린다', () => {
    weekly({ code: 10, version: 1 })
    setPr('CLOSED')
    weekly({ code: 0 })
    expect(seen()).toBe('[0]')
    expect(main(C_FILE)).toBe('[0]')
    expect(existsSync(at('update/state/pending.json'))).toBe(false)
  })

  it('11 과 검사 실패는 draft', () => {
    weekly({ code: 11, version: 1 })
    expect(gh().prs[0]).toMatchObject({ draft: true })
    expect(gh().prs[0].body).toContain('qa/baseline.json')
    setPr('CLOSED')
    weekly({ code: 10, version: 2, verifyFails: true })
    expect(gh().prs[1]).toMatchObject({ draft: true })
    expect(gh().prs[1].head).toMatch(/-2$/)
  })

  it('21 은 이슈 한 건', () => {
    weekly({ code: 21 })
    weekly({ code: 21 })
    expect(gh().prs).toEqual([])
    expect(gh().issues).toHaveLength(1)
    expect(gh().issues[0].body).not.toMatch(/\/Users\/|weekly-|031-000|personal\.test/)
  })

  it('1 은 두 번 이어질 때만 이슈', () => {
    expect(weekly({ code: 1 }).status).toBe(1)
    weekly({ code: 0 })
    weekly({ code: 1 })
    expect(gh().issues).toEqual([])
    weekly({ code: 1 })
    weekly({ code: 1 })
    expect(gh().issues).toHaveLength(1)
    expect(gh().issues[0].body).not.toMatch(/원천 글|031-000|weekly-/)
  })

  it('dry-run 은 보여 주기만 한다', () => {
    const run = weekly({ code: 10, version: 1 }, '--dry-run')
    expect(run.stdout).toContain('[dry-run] 만들 PR')
    expect(gh()).toEqual({ prs: [], issues: [] })
    expect(git(at('origin.git'), 'branch', '--list')).not.toContain('data-update')
    expect(existsSync(at('update/state'))).toBe(false)
  })

  it('잠겨 있으면 돌지 않는다', () => {
    write(at('update/lock'), String(process.pid))
    expect(weekly({ code: 10, version: 1 }).stdout).toContain('이미 도는 중')
    expect(gh().prs).toEqual([])
  })

  it('plist', () => {
    const out = weekly({ code: 0 }, '--print-plist').stdout
    expect(out).toContain('com.gnudassa.seongnam-redevelopment-update')
    expect(out).toContain('<key>Weekday</key><integer>1</integer><key>Hour</key><integer>10</integer>')
  })
})
