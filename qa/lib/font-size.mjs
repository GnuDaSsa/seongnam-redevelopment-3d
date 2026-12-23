/**
 * docs/POLICY.md 6.1: 글자 크기 선언을 px 로 셈한다. 셈하지 못한 값은 통과시키지 않는다.
 * floor() 는 「어떤 화면에서도 이보다 작아지지 않는 px」이고, 모르면 null 이다.
 */
const MIN = 13
const INHERITED = /^(inherit|unset|initial|revert|revert-layer)$/
/** --text* 선언은 따로 검사하므로 그것을 가리키는 값은 다시 보지 않는다. */
const TEXT_VAR = /^var\(\s*--text[\w-]*\s*\)$/

/** 괄호·따옴표 밖의 구분자에서 자른다. */
export function splitTop(text, separator = /,/) {
  const parts = []
  let depth = 0
  let quote = ''
  let part = ''
  for (const char of text) {
    if (quote) { if (char === quote) quote = '' }
    else if (char === '"' || char === "'" || char === '`') quote = char
    else if (char === '(' || char === '[' || char === '{') depth++
    else if (char === ')' || char === ']' || char === '}') depth--
    else if (depth === 0 && separator.test(char)) { parts.push(part.trim()); part = ''; continue }
    part += char
  }
  parts.push(part.trim())
  return parts
}

function floor(value) {
  const length = /^(\d*\.?\d+)(px|rem)?$/.exec(value)
  if (length) return Number(length[1]) * (length[2] === 'rem' ? 16 : 1)
  const call = /^(min|max|clamp)\((.*)\)$/.exec(value)
  if (!call) return null
  const args = splitTop(call[2]).map(floor)
  if (call[1] === 'clamp') return args.length === 3 ? args[0] : null
  if (call[1] === 'min') return args.includes(null) ? null : Math.min(...args)
  const known = args.filter((n) => n !== null)
  return known.length ? Math.max(...known) : null
}

/** font-size 값 하나. 문제가 없으면 null, 있으면 까닭. */
export function sizeProblem(raw) {
  const value = raw.replace(/!important/, '').trim().toLowerCase()
  if (INHERITED.test(value) || TEXT_VAR.test(value)) return null
  const relative = /^(\d*\.?\d+)(em|%)$/.exec(value)
  if (relative) return Number(relative[1]) >= (relative[2] === '%' ? 100 : 1) ? null : `글자 크기 ${value}`
  const px = floor(value)
  if (px === null) return `셈하지 못한 글자 크기 「${value.slice(0, 40)}」`
  return px >= MIN ? null : `글자 크기 ${value} = ${+px.toFixed(2)}px`
}

/** font 줄임 속성: 크기는 굵기·모양 낱말 뒤의 첫 길이(또는 셈 함수)다. */
export function shorthandProblem(raw) {
  const value = raw.replace(/!important/, '').trim()
  if (INHERITED.test(value) || TEXT_VAR.test(value)) return null
  const size = splitTop(value, /\s/).map((t) => splitTop(t, /\//)[0]).find((t) => /^\d*\.?\d+([a-z]+|%)$|^(min|max|clamp|calc)\(/i.test(t))
  return size ? sizeProblem(size) : `크기를 읽지 못한 font 선언 「${value.slice(0, 40)}」`
}

/** 지도 모양의 'text-size': 숫자, 삼항, step·interpolate 의 출력값. */
export function mapSizeProblem(raw) {
  const value = raw.trim()
  if (/^\d*\.?\d+$/.test(value)) return sizeProblem(value)
  const either = /^[^?[]+\?\s*(\d*\.?\d+)\s*:\s*(\d*\.?\d+)$/.exec(value)
  if (either) return sizeProblem(either[1]) ?? sizeProblem(either[2])
  if (value.startsWith('[') && value.endsWith(']')) {
    const items = splitTop(value.slice(1, -1))
    const kind = items[0]?.replace(/['"`]/g, '')
    const from = kind === 'step' ? 2 : kind === 'interpolate' ? 4 : 0
    const outputs = from ? items.filter((_, i) => i >= from && (i - from) % 2 === 0) : []
    if (outputs.length) return outputs.map(mapSizeProblem).find((p) => p) ?? null
  }
  return `셈하지 못한 지도 글자 크기 「${value.slice(0, 40)}」`
}

/** 'text-size' 뒤의 JS 식 하나: 같은 깊이의 쉼표나 닫는 괄호 앞까지. */
function expression(rest) {
  let depth = 0
  for (let i = 0; i < rest.length; i++) {
    const c = rest[i]
    if (c === '(' || c === '[' || c === '{') depth++
    else if (c === ')' || c === ']' || c === '}') { if (depth-- === 0) return rest.slice(0, i) }
    else if (c === ',' && depth === 0) return rest.slice(0, i)
    else if (c === '\n' && depth === 0 && rest.slice(0, i).trim()) return rest.slice(0, i)
  }
  return rest
}

const DECLARATIONS = [
  [/(?<![\w-])font-size\s*:\s*([^;}"'`\n]+)/g, sizeProblem],
  [/(?<![\w-])fontSize\s*[:=]\s*[{'"`]*([^;,}'"`\n]+)/g, sizeProblem],
  [/(?<![\w-])font\s*:\s*['"`]?([^;}'"`\n]+)/g, shorthandProblem],
  [/\.font\s*=\s*['"`]([^;'"`\n]+)/g, shorthandProblem],
  [/(?<![\w-])--text[\w-]*\s*:\s*([^;}\n]+)/g, shorthandProblem],
]

/** 파일 하나의 글에서 걸리는 선언: [{ line, reason }] */
export function fontProblems(source) {
  const found = []
  const add = (index, reason) => reason && found.push({ line: source.slice(0, index).split('\n').length, reason })
  for (const [pattern, problem] of DECLARATIONS) for (const m of source.matchAll(pattern)) add(m.index, problem(m[1]))
  for (const m of source.matchAll(/['"`]text-size['"`]\s*[:,]/g)) add(m.index, mapSizeProblem(expression(source.slice(m.index + m[0].length))))
  return found
}
