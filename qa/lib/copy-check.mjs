/**
 * docs/POLICY.md 5.2: 원천 이력 한 줄의 어느 13자 연속도 자료에 옮기지 않는다.
 * 견줄 때는 한글 음절과 로마자만 남긴다(공백·숫자·문장부호를 바꾼 복사도 걸리게).
 */
export const LENGTH = 13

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
  const free = [...names, ...allowed].map(letters).filter((n) => n.length >= LENGTH)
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
