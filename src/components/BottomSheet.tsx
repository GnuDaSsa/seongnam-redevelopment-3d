import { useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import type { SheetSize } from '../state/ui.ts'

const SIZES: SheetSize[] = ['low', 'mid', 'high']
const NAME = { low: '낮게', mid: '중간', high: '크게' }

/** 화면 높이에서 시트가 차지하는 픽셀. 높게 펼쳐도 머리띠와 지도 출처는 남긴다. */
export function sheetHeight(size: SheetSize, screen: number): number {
  if (size === 'low') return 120
  return Math.round(size === 'mid' ? screen * 0.48 : Math.min(screen * 0.92, screen - 100))
}

export function BottomSheet({ size, height, title, onSize, children }: { size: SheetSize; height: number; title: string; onSize(size: SheetSize): void; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null)
  const drag = useRef<{ y: number; height: number; moved: boolean } | null>(null)
  const dragged = useRef(false)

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
  const dragHeight = (d: { y: number; height: number }, y: number) => Math.max(120, Math.min(sheetHeight('high', window.innerHeight), d.height + d.y - y))
  const up = (e: PointerEvent) => {
    const d = drag.current
    drag.current = null
    if (!d?.moved || !root.current) return
    dragged.current = true
    // 화면의 높이는 움직이는 중일 수 있어, 손가락이 뗀 자리로 셈한다.
    const now = dragHeight(d, e.clientY)
    root.current.style.transition = ''
    const next = SIZES.reduce((a, b) => (Math.abs(sheetHeight(b, window.innerHeight) - now) < Math.abs(sheetHeight(a, window.innerHeight) - now) ? b : a))
    root.current.style.height = `${sheetHeight(next, window.innerHeight)}px`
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
