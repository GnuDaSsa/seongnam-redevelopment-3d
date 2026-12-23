import { useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import type { SheetSize } from '../state/ui.ts'

const SIZES: SheetSize[] = ['low', 'mid', 'high']
const NAME = { low: '낮게', mid: '중간', high: '크게' }

export type SheetHeights = Record<SheetSize, number>

/**
 * reserve: 머리띠와 지도 출처가 차지하는 높이(높게 펼쳐도 남긴다). rem: 지금 글자 크기.
 * 낮은 화면에서도 중간 높이에 카드 한 장이 보이게 아래 값을 둔다.
 */
export function sheetHeights(screen: number, reserve: number, rem: number): SheetHeights {
  const low = Math.round(7.5 * rem)
  const high = Math.round(Math.max(low, Math.min(screen * 0.92, screen - reserve)))
  return { low, mid: Math.round(Math.max(screen * 0.48, Math.min(21.25 * rem, screen * 0.62, high))), high }
}

export function BottomSheet({ size, heights, title, onSize, children }: { size: SheetSize; heights: SheetHeights; title: string; onSize(size: SheetSize): void; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null)
  const drag = useRef<{ y: number; height: number; moved: boolean } | null>(null)
  const dragged = useRef(false)
  const height = heights[size]

  const down = (e: PointerEvent) => {
    drag.current = { y: e.clientY, height, moved: false }
    dragged.current = false
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const move = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    const delta = d.y - e.clientY
    if (Math.abs(delta) > 6) d.moved = true
    if (!d.moved || !root.current) return
    root.current.style.transition = 'none'
    root.current.style.height = `${dragHeight(d, e.clientY)}px`
  }
  const dragHeight = (d: { y: number; height: number }, y: number) => Math.max(heights.low, Math.min(heights.high, d.height + d.y - y))
  const up = (e: PointerEvent) => {
    const d = drag.current
    drag.current = null
    if (!d?.moved || !root.current) return
    dragged.current = true
    // 화면의 높이는 움직이는 중일 수 있어, 손가락이 뗀 자리로 셈한다.
    const now = dragHeight(d, e.clientY)
    root.current.style.transition = ''
    const next = SIZES.reduce((a, b) => (Math.abs(heights[b] - now) < Math.abs(heights[a] - now) ? b : a))
    root.current.style.height = `${heights[next]}px`
    onSize(next)
  }
  const click = () => {
    if (!dragged.current) onSize(SIZES[(SIZES.indexOf(size) + 1) % SIZES.length])
    dragged.current = false
  }
  const key = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
    e.preventDefault()
    onSize(SIZES[Math.max(0, Math.min(2, SIZES.indexOf(size) + (e.key === 'ArrowUp' ? 1 : -1)))])
  }

  return (
    <div ref={root} className={`sheet sheet--${size}`} style={{ height }}>
      <button type="button" className="sheet__handle" aria-label={`${title}. 패널 높이 ${NAME[size]}. 위아래 화살표로 바꿉니다`} onClick={click} onKeyDown={key} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <span className="sheet__grip" aria-hidden />
        <span className="sheet__title">{title}</span>
      </button>
      {children}
    </div>
  )
}
