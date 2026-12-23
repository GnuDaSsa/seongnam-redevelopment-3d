import { X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, type KeyboardEvent } from 'react'
import { PHASE_LABEL } from '../model/labels.ts'
import type { Project } from '../model/types.ts'

export interface Box { left: number; top: number; right: number; bottom: number }

/** 겹친 점을 눌렀을 때 누른 자리 옆에서 하나를 고른다. */
export function ProjectChooser({ projects, at, area, onPick, onClose }: { projects: Project[]; at: { x: number; y: number }; area: Box; onPick(id: string): void; onClose(): void }) {
  const ref = useRef<HTMLDivElement>(null)
  // 패널·시트·머리띠를 뺀 지도 자리 안에 둔다.
  useLayoutEffect(() => {
    const box = ref.current!
    box.style.maxHeight = `${area.bottom - area.top}px`
    const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(value, high))
    const x = at.x + 16 + box.offsetWidth > area.right ? at.x - 16 - box.offsetWidth : at.x + 16
    box.style.left = `${clamp(x, area.left, area.right - box.offsetWidth)}px`
    box.style.top = `${clamp(at.y - 24, area.top, area.bottom - box.offsetHeight)}px`
  }, [at, area])
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('li button')?.focus()
  }, [projects])

  const key = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      onClose()
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const all = [...ref.current!.querySelectorAll<HTMLElement>('li button')]
      const at = all.indexOf(document.activeElement as HTMLElement)
      // 「닫기」(-1)에서는 아래가 첫 항목, 위가 마지막 항목
      const next = e.key === 'ArrowDown' ? at + 1 : at < 0 ? -1 : at - 1
      all[(next + all.length) % all.length]?.focus()
    } else if (e.key === 'Tab') {
      // 창의 처음이나 끝을 벗어나는 Tab 은 창을 닫고 지도로 돌아간다.
      const all = [...ref.current!.querySelectorAll<HTMLElement>('button')]
      if (document.activeElement !== all[e.shiftKey ? 0 : all.length - 1]) return
      e.preventDefault()
      onClose()
    }
  }

  return (
    <div ref={ref} className="chooser" role="dialog" aria-label="겹친 사업 고르기" tabIndex={-1}>
      <div className="chooser__head">
        <p>여기에 {projects.length}곳</p>
        <button type="button" className="icon-button" aria-label="닫기" onClick={onClose} onKeyDown={key}><X size={20} strokeWidth={1.75} aria-hidden /></button>
      </div>
      <ul>
        {projects.map((p) => (
          <li key={p.id}>
            <button type="button" onClick={() => onPick(p.id)} onKeyDown={key}>
              <span className="chooser__name">{p.name}</span>
              <span className="card__phase"><span className={`dot dot--${p.stage.phase ?? 'unknown'}`} aria-hidden />{PHASE_LABEL[p.stage.phase ?? 'unknown']}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
