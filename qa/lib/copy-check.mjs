/**
 * docs/POLICY.md 5.2: 원천 이력 한 줄의 어느 13자 연속도 자료에 옮기지 않는다.
 * 견줄 때는 한글 음절과 로마자만 남긴다(공백·숫자·문장부호를 바꾼 복사도 걸리게).
 */
export const LENGTH = 13
/** 이름으로 빼 주는 칸의 글은 한글·로마자 이만큼까지다. 긴 글을 이름 칸에 넣어 빠져나가지 못하게 한다. */
export const NAME_LIMIT = 30

/**
 * 이름은 아니지만 누가 써도 같은 글이 되는 행정 용어. 조각 전체가 한 항목 안에 들어갈 때만 뺀다.
 * 15개를 넘기지 않고 문장은 넣지 않는다. 늘리면 docs/decisions.md 에 남긴다. [용어, 까닭]
 */
export const ALLOWED = [
]

export const letters = (text) => text.replace(/[^가-힣A-Za-z]/g, '')

/**
 * lines: [{ id, text }] 원천 이력 줄, names: 자료에서 읽은 이름들.
 * find(글) 은 걸린 것마다 { id, lineLength, length }. 원문은 돌려주지 않는다.
 */
export function copyCheck(lines, names = [], allowed = ALLOWED.map(([term]) => term)) {
  const short = names.map(letters).filter((n) => n.length <= NAME_LIMIT)
  const free = [...short, ...allowed.map(letters)].filter((n) => n.length >= LENGTH)
  const slices = new Map()
  for (const { id, text } of lines) {
    const bare = letters(text)
    for (let i = 0; i + LENGTH <= bare.length; i++) {
      const slice = bare.slice(i, i + LENGTH)
      if (!free.some((n) => n.includes(slice))) slices.set(slice, { id, lineLength: bare.length })
    }
  }
  const find = (text) => {
    const bare = letters(text)
    const hits = []
    // 이어지는 조각은 한 건으로 센다.
    for (let i = 0, last = -2; i + LENGTH <= bare.length; i++) {
      const line = slices.get(bare.slice(i, i + LENGTH))
      if (!line) continue
      const run = hits.at(-1)
      if (i === last + 1 && run.id === line.id) run.length++
      else hits.push({ ...line, length: LENGTH })
      last = i
    }
    return hits
  }
  return { size: slices.size, find }
}

/** 이름 칸 [{ where, text }] 가운데 한도를 넘는 것. 글은 돌려주지 않는다. */
export const longNames = (entries) => entries
  .map(({ where, text }) => ({ where, length: letters(text).length }))
  .filter((e) => e.length > NAME_LIMIT)

/** 글에 걸린 13자 조각 수. 이어진 겹침이 길어져도 는다. */
export const pieces = (check, text) => check.find(text).reduce((n, h) => n + h.length - LENGTH + 1, 0)

/** 파일별 조각 수와 기준값. 기준값에 없는 파일은 0 이다. */
export function compareCounts(actual, baseline) {
  const all = [...new Set([...Object.keys(actual), ...Object.keys(baseline)])]
    .map((file) => ({ file, count: actual[file] ?? 0, allowed: baseline[file] ?? 0 }))
  return { over: all.filter((f) => f.count > f.allowed), under: all.filter((f) => f.count < f.allowed) }
}

/**
 * `git log --raw --no-abbrev -M --format=%x01%h` 출력에서 조각 수가 늘어난 변경을 찾는다.
 * count(blob) 은 그 내용의 조각 수다. 새 파일의 이전 값은 0 이고, skip(경로) 는 따로 보는 파일이다.
 */
export function grown(log, count, skip = () => false) {
  const found = []
  let commit = ''
  for (const line of log.split('\n')) {
    if (line.startsWith('\x01')) { commit = line.slice(1); continue }
    if (!line.startsWith(':')) continue
    const [meta, ...paths] = line.split('\t')
    const [, mode, before, after] = meta.split(' ')
    const path = paths.at(-1)
    // 160000 은 하위 모듈이라 내용이 없다.
    if (/^0+$/.test(after) || mode === '160000' || skip(path)) continue
    const now = count(after)
    const was = /^0+$/.test(before) ? 0 : count(before)
    if (now > was) found.push({ commit, path, was, now })
  }
  return found
}
