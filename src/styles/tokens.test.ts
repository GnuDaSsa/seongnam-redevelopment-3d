import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PALETTE, PHASE_COLORS } from '../map/palette.ts'

const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8')
const tokens = new Map([...css.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\b/gi)].map((m) => [m[1], m[2].toLowerCase()]))

const color = (name: string) => {
  const value = tokens.get(name)
  if (!value) throw new Error(`토큰 --${name} 없음`)
  return value
}
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => {
  const [lo, hi] = [luminance(color(a)), luminance(color(b))].sort((x, y) => x - y)
  return (hi + 0.05) / (lo + 0.05)
}

/** [글자, 바탕] — DESIGN 9절 */
const TEXT: [string, string][] = [
  ['ink', 'surface'], ['ink-2', 'surface'], ['ink-2', 'surface-2'],
  ['on-navy', 'navy'], ['navy', 'navy-soft'], ['on-navy-2', 'navy'], ['gold', 'navy'],
  ['gold-deep', 'surface'], ['ink-2', 'gold-soft'], ['warn', 'warn-soft'], ['stop', 'surface'],
  // DESIGN 4.2 「색 위 글자」
  ['navy', 'phase-plan'], ['on-navy', 'phase-zone'], ['on-navy', 'phase-body'], ['on-navy', 'phase-approval'],
  ['navy', 'phase-works'], ['on-navy', 'phase-done'], ['navy', 'phase-unknown'], ['on-navy', 'phase-halted'],
]
/** 땅색과의 대비가 3 에 못 미쳐 남색 테두리로 보완하는 단계 (DESIGN 4.2) */
const OUTLINED = ['phase-plan', 'phase-works', 'phase-unknown']
const PHASES = Object.keys(PHASE_COLORS).map((k) => `phase-${k}`)

describe('색 토큰 대비', () => {
  it.each(TEXT)('글자 --%s / --%s 는 4.5 이상', (ink, ground) => expect(contrast(ink, ground)).toBeGreaterThanOrEqual(4.5))

  it.each([['line-strong', 'surface'], ['focus', 'surface'], ['focus-on-navy', 'navy']])('글자가 아닌 --%s / --%s 는 3 이상', (a, b) => expect(contrast(a, b)).toBeGreaterThanOrEqual(3))

  it.each(PHASES.filter((p) => !OUTLINED.includes(p)))('--%s 는 지도 땅색과 3 이상', (phase) => expect(contrast(phase, 'map-ground')).toBeGreaterThanOrEqual(3))

  it.each(OUTLINED)('--%s 를 보완하는 남색 테두리는 지도 땅색과 3 이상', () => expect(contrast('navy', 'map-ground')).toBeGreaterThanOrEqual(3))

  it('지도 색표의 단계 색과 땅색이 토큰과 같다', () => {
    for (const [phase, value] of Object.entries(PHASE_COLORS)) expect(color(`phase-${phase}`)).toBe(value)
    expect(color('map-ground')).toBe(PALETTE.ground)
    expect(color('navy')).toBe(PALETTE.city)
  })
})
