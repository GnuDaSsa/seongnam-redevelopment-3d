/**
 * 매주 도는 자료 확인. 전용 사본에서 data:update 를 돌리고 PR 또는 이슈를 만든다. docs/contracts/07-data-update.md
 *   node scripts/weekly-update.mjs [--dry-run | --print-plist]
 * 환경 변수: MAIN_DIR(원래 작업 폴더), UPDATE_DIR(전용 사본 자리). 병합·main push·force push 는 하지 않는다.
 */
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { delimiter, dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const LABEL = 'data-update'
const PLIST_LABEL = 'com.gnudassa.seongnam-redevelopment-update'
const C_FILE = 'data/source/seongnam-city-projects/projects.json'
const G_FILE = 'data/source/gg-general-redevelopment/seongnam.csv'
const PR_FOOTER = '🤖 Generated with [Claude Code](https://claude.com/claude-code)'
const TRAILER = 'Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>'
const STOPS = { 21: '분류하지 못한 문구', 22: '단계 후퇴', 23: '사업이 사라짐', 24: '위치의 동이 바뀜', 25: '건수 차이', 26: '쪽 구조가 다름', 30: '반영 실패' }

const MAIN = resolve(process.env.MAIN_DIR || fileURLToPath(new URL('..', import.meta.url)))
const HOME_DIR = resolve(process.env.UPDATE_DIR || join(MAIN, '..', '.seongnam-redevelopment-update'))
const REPO = join(HOME_DIR, 'repo')
const STATE_DIR = join(HOME_DIR, 'state')
const LOG = join(HOME_DIR, 'logs', 'weekly.log')
const DRY = process.argv.includes('--dry-run')

const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date())
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** 공개되는 모든 글이 지나는 거름: 로컬 절대 경로, 전화번호, 전자우편. 웹 주소 안의 같은 글자(/tmp 등)는 두려고 앞 글자를 본다. */
function publicText(text) {
  const own = [REPO, HOME_DIR, MAIN, tmpdir(), homedir()].flatMap((p) => [p, existsSync(p) ? realpathSync(p) : p]).sort((a, b) => b.length - a.length)
  return own.reduce((s, p) => s.replace(new RegExp(`(?<![\\w.-])${escape(p.replace(/\/$/, ''))}[^\\s)'"\`]*`, 'g'), '<경로>'), text)
    .replace(/file:\/\/\S+/g, '<경로>')
    .replace(/(?<![\w.:/-])\/(?:Users|home|private|var|tmp|opt|Volumes|usr)\/[^\s)'"`]*/g, '<경로>')
    .replace(/(?<![\d.])(?:\(?0\d{1,2}\)?[-.) ]{0,2}\d{3,4}[-. ]\d{4}|\d{2,4}-\d{3,4}-\d{4}|1[5-9]\d{2}-\d{4})(?!\d)/g, '<번호>')
    .replace(/(?!noreply@anthropic\.com)[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '<주소>')
}
/** 예외 글에는 원천 문장이 따옴표로 섞일 수 있다. 첫 줄만, 따옴표 안은 지운다. */
const publicError = (message) => publicText(message.split('\n')[0].replace(/"[^"]*"|'[^']*'|「[^」]*」/g, '…')).slice(0, 200)

function log(line) {
  console.log(line)
  mkdirSync(dirname(LOG), { recursive: true })
  appendFileSync(LOG, `${new Date().toISOString()} ${line}\n`)
}

function run(command, args, { cwd = REPO, env, allow } = {}) {
  const done = spawnSync(command, args, { cwd, encoding: 'utf8', maxBuffer: 1 << 28, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', ...env } })
  const output = `${done.stdout ?? ''}${done.stderr ?? ''}`
  appendFileSync(LOG, `$ ${command} ${args[0] ?? ''} ${args[1] ?? ''} → ${done.status}\n${done.status ? output : ''}`)
  if (done.status !== 0 && !allow) throw new Error(`${command} ${args.slice(0, 2).join(' ')} 실패(${done.status ?? done.error?.message}): ${output.trim().split('\n').at(-1)}`)
  return { status: done.status, output, stdout: (done.stdout ?? '').trim() }
}
const git = (args, options) => run('git', args, options).stdout
const gh = (args, options) => run('gh', args, options).stdout

const statePath = () => join(STATE_DIR, 'state.json')
const readState = () => (existsSync(statePath()) ? JSON.parse(readFileSync(statePath(), 'utf8')) : { errors: 0 })
function writeState(state) {
  mkdirSync(STATE_DIR, { recursive: true })
  writeFileSync(`${statePath()}.tmp`, JSON.stringify(state, null, 1))
  renameSync(`${statePath()}.tmp`, statePath())
}
const put = (from, to) => {
  mkdirSync(dirname(to), { recursive: true })
  copyFileSync(from, to)
}

function lock() {
  const file = join(HOME_DIR, 'lock')
  mkdirSync(HOME_DIR, { recursive: true })
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      writeFileSync(file, String(process.pid), { flag: 'wx' })
      process.on('exit', () => rmSync(file, { force: true }))
      for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => process.exit(1))
      return true
    } catch {
      const pid = Number(readFileSync(file, 'utf8'))
      try {
        if (pid > 0) process.kill(pid, 0)
        return false
      } catch {
        rmSync(file, { force: true })
      }
    }
  }
  return false
}

/** 전용 사본을 origin/main 에 맞춘다. 우리가 만든 사본만 건드린다. */
function sync() {
  const marker = join(HOME_DIR, 'clone-owned')
  if (!relative(MAIN, REPO).startsWith('..')) throw new Error('UPDATE_DIR 이 작업 폴더 안을 가리킨다')
  const origin = git(['remote', 'get-url', 'origin'], { cwd: MAIN })
  if (!existsSync(join(REPO, '.git'))) {
    writeFileSync(marker, '')
    git(['clone', '--quiet', origin, REPO], { cwd: HOME_DIR })
  }
  if (!existsSync(marker)) throw new Error('UPDATE_DIR/repo 는 이 스크립트가 만든 사본이 아니다')
  git(['remote', 'set-url', 'origin', origin])
  git(['fetch', '--quiet', '--prune', 'origin'])
  git(['checkout', '--quiet', '--force', '--detach', 'origin/main'])
  git(['clean', '-fdq'])
}

function install(state) {
  const hash = createHash('sha256').update(readFileSync(join(REPO, 'package-lock.json'))).digest('hex')
  if (state.lockHash === hash && existsSync(join(REPO, 'node_modules'))) return
  log('npm ci')
  run('npm', ['ci', '--no-audit', '--no-fund'])
  if (!DRY) {
    state.lockHash = hash
    writeState(state)
  }
}

/** 승인 판(없으면 원래 작업 폴더에서 처음 한 번)과 다른 로컬 전용 원천을 사본에 놓는다. */
function placeSources(base) {
  const approved = join(STATE_DIR, 'approved.json')
  if (!base && !existsSync(approved) && !DRY) put(join(MAIN, C_FILE), approved)
  put(base ?? (existsSync(approved) ? approved : join(MAIN, C_FILE)), join(REPO, C_FILE))
  put(join(MAIN, G_FILE), join(REPO, G_FILE))
}

/** 대기 중인 PR 을 확인한다. 돌려주는 값: 비교 기준으로 쓸 파일(dry-run), 또는 'wait' */
function settle(state) {
  const pending = join(STATE_DIR, 'pending.json')
  let base
  if (state.pending) {
    const { state: status } = JSON.parse(gh(['pr', 'view', String(state.pending.pr), '--json', 'state']))
    if (status === 'OPEN') return 'wait'
    if (status === 'MERGED') {
      log(`PR #${state.pending.pr} 합쳐짐: 대기 판을 승인 판으로 올린다${DRY ? '(dry-run: 올리지 않음)' : ''}`)
      if (DRY) base = pending
      else {
        const target = join(MAIN, C_FILE)
        let kept = join(MAIN, 'data/local/history', `${today()}-weekly`)
        for (let n = 2; existsSync(kept); n++) kept = join(MAIN, 'data/local/history', `${today()}-weekly-${n}`)
        if (existsSync(target)) put(target, join(kept, C_FILE))
        put(pending, target)
        put(pending, join(STATE_DIR, 'approved.json'))
      }
    } else log(`PR #${state.pending.pr} 닫힘: 대기 판을 버린다${DRY ? '(dry-run: 그대로 둠)' : ''}`)
    if (!DRY) {
      rmSync(pending, { force: true })
      delete state.pending
      writeState(state)
    }
  }
  const open = JSON.parse(gh(['pr', 'list', '--label', LABEL, '--state', 'open', '--json', 'number']))
  return open.length ? 'wait' : base
}

const ensureLabel = () => gh(['label', 'create', LABEL, '--color', '1d76db', '--description', '자료 갱신'], { allow: true })

/** 같은 표식의 열린 이슈가 없을 때만 만든다. */
function issue(key, title, body) {
  const marker = `<!-- ${LABEL}:${key} -->`
  if (DRY) return log(`[dry-run] 만들 이슈: ${publicText(title)}\n${publicText(body)}`)
  const open = JSON.parse(gh(['issue', 'list', '--label', LABEL, '--state', 'open', '--limit', '100', '--json', 'number,body']))
  const same = open.find((i) => i.body.includes(marker))
  if (same) return log(`같은 까닭의 이슈가 열려 있다: #${same.number}`)
  ensureLabel()
  log(`이슈: ${gh(['issue', 'create', '--title', publicText(title), '--label', LABEL, '--body', `${publicText(body)}\n\n${marker}`])}`)
}

function author() {
  const get = (key) => git(['config', '--local', '--get', key], { cwd: MAIN, allow: true })
  const [name, email] = [get('user.name'), get('user.email')]
  if (!name || !/@users\.noreply\.github\.com$/.test(email)) throw new Error('작업 폴더의 로컬 git config 에 noreply 작성자가 없다')
  return { GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: email, GIT_COMMITTER_NAME: name, GIT_COMMITTER_EMAIL: email }
}

/** 검사 결과는 묶음 이름과 통과 여부만 싣는다. */
function verify() {
  const done = run('npm', ['run', '--silent', 'verify:quick'], { allow: true })
  const lines = done.output.split('\n').filter((l) => /^(통과|실패) {2}|^(전체 통과|검증 실패)/.test(l))
  return { ok: done.status === 0, lines }
}

function propose(state, code, body) {
  const identity = author()
  const checks = verify()
  const date = today()
  const taken = (b) => git(['ls-remote', '--heads', 'origin', b]) !== '' || git(['branch', '--list', b]) !== ''
  let branch = `${LABEL}/${date}`
  for (let n = 2; taken(branch); n++) branch = `${LABEL}/${date}-${n}`
  git(['checkout', '--quiet', '-b', branch])
  git(['add', '-A', '--', ...['data', 'public', 'src/assets'].filter((p) => existsSync(join(REPO, p)))])
  const staged = git(['diff', '--cached', '--name-only']).split('\n').filter(Boolean)
  if (!staged.length) return log('저장소에 올릴 변화가 없다')
  const banned = staged.filter((f) => f === C_FILE || f === G_FILE || f.startsWith('data/local/') || f.startsWith('public/data-local/'))
  if (banned.length) throw new Error(`로컬 전용 파일이 커밋에 들어갔다: ${banned.join(', ')}`)
  git(['-c', 'commit.gpgsign=false', 'commit', '--quiet', '-m', `자료 갱신 ${date}`, '-m', TRAILER], { env: identity })

  const why = [...(code === 11 ? ['기준값(qa/baseline.json)과 달라 고쳐야 한다.'] : []), ...(checks.ok ? [] : ['검사(verify:quick)가 실패했다.'])]
  const text = publicText([
    body.trim(), '', '## 검사', ...(checks.lines.length ? checks.lines.map((l) => `- ${l}`) : [`- verify:quick ${checks.ok ? '통과' : '실패'}`]),
    ...(why.length ? ['', '## 초안(draft)인 까닭', ...why.map((w) => `- ${w}`)] : []), '', PR_FOOTER,
  ].join('\n'))

  git(['push', '--quiet', 'origin', `HEAD:refs/heads/${branch}`])
  ensureLabel()
  mkdirSync(STATE_DIR, { recursive: true })
  const bodyFile = join(STATE_DIR, 'pr-body.md')
  writeFileSync(bodyFile, text)
  const url = gh(['pr', 'create', '--base', 'main', '--head', branch, '--title', `자료 갱신 ${date}`, '--label', LABEL, '--body-file', bodyFile, ...(why.length ? ['--draft'] : [])])
  const pr = Number(/\/pull\/(\d+)/.exec(url)?.[1])
  if (!pr) throw new Error('gh 가 PR 주소를 돌려주지 않았다')
  put(join(REPO, C_FILE), join(STATE_DIR, 'pending.json'))
  state.pending = { pr, branch, date }
  writeState(state)
  log(`PR${why.length ? '(draft)' : ''}: ${url}`)
}

/** data:update 가 쓴 공개용 보고 */
function readReport(output) {
  if (DRY) {
    const found = /보고: (.+?\.md) \(공개용 (.+?\.md)\)/.exec(output)
    return found ? readFileSync(join(dirname(found[1]), found[2]), 'utf8') : ''
  }
  const dir = join(REPO, 'data/local/update')
  const file = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.pr.md')).sort().at(-1) : undefined
  return file ? readFileSync(join(dir, file), 'utf8') : ''
}

function check(state) {
  sync()
  const base = settle(state)
  if (base === 'wait') return log('승인 대기: 열린 PR 이 있다')
  install(state)
  placeSources(base)
  rmSync(join(REPO, 'data/local/update'), { recursive: true, force: true })
  const done = run('npm', ['run', '--silent', 'data:update', ...(DRY ? ['--', '--dry-run'] : [])], { allow: true })
  appendFileSync(LOG, done.output)
  const code = done.status
  if (code === 0) return log('바뀐 것 없음')
  const body = [10, 11, ...Object.keys(STOPS).map(Number)].includes(code) ? readReport(done.output) : ''
  if (!body) throw new Error(/자료 확인 실패: .*/.exec(done.output)?.[0] ?? `data:update 종료 코드 ${code}`)
  if (STOPS[code]) {
    // 날짜가 달라도 까닭이 같으면 같은 이슈로 본다.
    const reasons = body.split('\n').filter((l) => /^- \[\d+\] |실패\. 이전 판/.test(l)).sort().join('\n')
    const key = `${code}-${createHash('sha256').update(reasons).digest('hex').slice(0, 12)}`
    return issue(key, `자료 갱신 멈춤 [${code}] ${STOPS[code]}`, body)
  }
  if (!DRY) return propose(state, code, body)
  log(`[dry-run] 만들 PR: 자료 갱신 ${today()} (기준값·검사 결과는 반영해 봐야 안다)\n${publicText(`${body.trim()}\n\n${PR_FOOTER}`)}`)
}

function plist() {
  const found = (name) => (process.env.PATH ?? '').split(delimiter).find((d) => d && existsSync(join(d, name)))
  const [node, ghDir] = [found('node'), found('gh')]
  if (!node || !ghDir) throw new Error('PATH 에서 node·gh 를 찾지 못했다')
  const xml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const str = (s) => `<string>${xml(s)}</string>`
  const env = { PATH: [...new Set([node, ghDir, '/usr/bin', '/bin'])].join(':'), MAIN_DIR: MAIN, UPDATE_DIR: HOME_DIR }
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>${str(PLIST_LABEL)}
  <key>ProgramArguments</key><array>${str(join(node, 'node'))}${str(join(MAIN, 'scripts/weekly-update.mjs'))}</array>
  <key>WorkingDirectory</key>${str(MAIN)}
  <key>EnvironmentVariables</key>
  <dict>
${Object.entries(env).map(([k, v]) => `    <key>${k}</key>${str(v)}`).join('\n')}
  </dict>
  <key>StartCalendarInterval</key>
  <dict><key>Weekday</key><integer>1</integer><key>Hour</key><integer>10</integer><key>Minute</key><integer>0</integer></dict>
  <key>StandardOutPath</key>${str(join(HOME_DIR, 'launchd.log'))}
  <key>StandardErrorPath</key>${str(join(HOME_DIR, 'launchd.log'))}
</dict>
</plist>
`
}

function main() {
  if (process.argv.includes('--print-plist')) return void process.stdout.write(plist())
  if (!lock()) return console.log('이미 도는 중이다')
  log(`시작${DRY ? ' (dry-run)' : ''}`)
  const state = readState()
  try {
    check(state)
    if (!DRY && state.errors) writeState({ ...state, errors: 0 })
  } catch (error) {
    process.exitCode = 1
    log(`실행 오류: ${error.message}`)
    if (DRY) return
    state.errors = (state.errors ?? 0) + 1
    writeState(state)
    if (state.errors >= 2) {
      try {
        issue('error', '자료 갱신 실행 오류가 이어짐', `매주 확인이 ${state.errors}번 이어서 실패했다. 자세한 기록은 실행한 컴퓨터에만 있다.\n\n마지막 오류: ${publicError(error.message)}`)
      } catch (second) {
        log(`이슈도 만들지 못함: ${second.message}`)
      }
    }
  }
}

main()
