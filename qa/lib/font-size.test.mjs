import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fontProblems, mapSizeProblem, shorthandProblem, sizeProblem } from './font-size.mjs'

const problem = (value) => (value.startsWith('font:') ? shorthandProblem(value.slice(5)) : sizeProblem(value))

test('13px 보다 작아질 수 있는 값은 실패', () => {
  for (const value of ['0.75rem', 'min(0.75rem, 14px)', 'clamp(11px, 2vw, 16px)', 'font: 600 .8rem/1.2 x', '2vw', '0.9em',
    '12px', '80%', 'calc(1rem - 2px)', 'min(1rem, 2vw)', 'max(2vw, 12px)', 'max(2vw, 3vh)', 'clamp(2vw, 3vw, 16px)', 'small', 'var(--size)', 'font: caption']) {
    assert.ok(problem(value), value)
  }
})

test('하한이 13px 이상이면 통과', () => {
  for (const value of ['0.8125rem', 'min(0.8125rem, 17px)', 'max(13px, 2vw)', 'clamp(13px, 2vw, 16px)',
    '13px', '1em', '100%', 'inherit', 'var(--text-note)', 'font: inherit', 'font: var(--text-body)', 'font: 700 1.75rem/1.3 var(--font-sans)', 'font: italic 600 min(1rem, 18px)/1.4 x']) {
    assert.equal(problem(value), null, value)
  }
})

test('지도 글자 크기', () => {
  for (const value of ['13', 'tilted ? 15 : 13', "['step', ['zoom'], 13, 12, 14]", "['interpolate', ['linear'], ['zoom'], 11, 13, 16, 15]"]) assert.equal(mapSizeProblem(value), null, value)
  for (const value of ['12', 'tilted ? 15 : 12', "['step', ['zoom'], 13, 12, 11]", "['interpolate', ['linear'], ['zoom'], 11, 12, 16, 15]", 'size', "['get', 'size']"]) assert.ok(mapSizeProblem(value), value)
})

test('파일 글에서 선언을 찾아 줄 번호를 알린다', () => {
  const source = [
    '.a { font-size: 12px; }',
    '.b { font: 600 0.75rem/1.2 sans-serif; }',
    ':root { --text-tiny: 400 0.7rem/1.5 x; }',
    "const s = { fontSize: 11 }",
    "el.style.cssText = 'color:red;font:600 10px/1 x'",
    "layout: { 'text-size': 12, 'text-padding': 4 }",
    "map.setLayoutProperty('label', 'text-size', on ? 15 : 9)",
    '.ok { font: var(--text-note); font-weight: 600; font-family: x; }',
    'const rem = parseFloat(getComputedStyle(el).fontSize)',
  ].join('\n')
  assert.deepEqual(fontProblems(source).map((p) => p.line).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7])
})
