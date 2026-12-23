import { describe, expect, it } from 'vitest'
import { PHASE_COLORS } from './palette.ts'

// 단계 색이 색각 이상에서도 갈리는지 본다. 모의: Machado et al. 2009(강도 1), 색차: CIEDE2000.
const VISION: Record<string, number[][] | null> = {
  정상: null,
  적색각: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  녹색각: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  청색각: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
}

function lab(hex: string, matrix: number[][] | null) {
  let rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  if (matrix) rgb = matrix.map((row) => Math.max(0, Math.min(1, row.reduce((n, m, i) => n + m * rgb[i], 0))))
  const [r, g, b] = rgb
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  const [x, y, z] = [(0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, 0.2126 * r + 0.7152 * g + 0.0722 * b, (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883].map(f)
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}

function ciede2000([l1, a1, b1]: number[], [l2, a2, b2]: number[]) {
  const rad = Math.PI / 180
  const c = (Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2
  const g = 0.5 * (1 - Math.sqrt(c ** 7 / (c ** 7 + 25 ** 7)))
  const [p1, p2] = [a1 * (1 + g), a2 * (1 + g)]
  const [c1, c2] = [Math.hypot(p1, b1), Math.hypot(p2, b2)]
  const [h1, h2] = [Math.atan2(b1, p1) / rad, Math.atan2(b2, p2) / rad].map((h) => (h + 360) % 360)
  let dh = c1 * c2 ? h2 - h1 : 0
  if (dh > 180) dh -= 360
  if (dh < -180) dh += 360
  let hm = h1 + h2
  if (c1 * c2) {
    if (Math.abs(h1 - h2) > 180) hm += hm < 360 ? 360 : -360
    hm /= 2
  }
  const l = (l1 + l2) / 2
  const cm = (c1 + c2) / 2
  const t = 1 - 0.17 * Math.cos((hm - 30) * rad) + 0.24 * Math.cos(2 * hm * rad) + 0.32 * Math.cos((3 * hm + 6) * rad) - 0.2 * Math.cos((4 * hm - 63) * rad)
  const sl = 1 + (0.015 * (l - 50) ** 2) / Math.sqrt(20 + (l - 50) ** 2)
  const sc = 1 + 0.045 * cm
  const sh = 1 + 0.015 * cm * t
  const rt = -2 * Math.sqrt(cm ** 7 / (cm ** 7 + 25 ** 7)) * Math.sin(60 * rad * Math.exp(-(((hm - 275) / 25) ** 2)))
  const [dl, dc, dH] = [(l2 - l1) / sl, (c2 - c1) / sc, (2 * Math.sqrt(c1 * c2) * Math.sin((dh / 2) * rad)) / sh]
  return Math.sqrt(dl * dl + dc * dc + dH * dH + rt * dc * dH)
}

const phases = Object.entries(PHASE_COLORS).filter(([key]) => key !== 'halted')
const pairs = phases.flatMap((a, i) => phases.slice(i + 1).map((b) => [a[0], b[0], a[1], b[1]] as const))

describe('단계 색 구별', () => {
  it.each(pairs)('%s ↔ %s 는 어느 시각에서도 CIEDE2000 10 이상', (_a, _b, x, y) => {
    for (const [name, matrix] of Object.entries(VISION))
      expect(ciede2000(lab(x, matrix), lab(y, matrix)), name).toBeGreaterThanOrEqual(10)
  })
})
