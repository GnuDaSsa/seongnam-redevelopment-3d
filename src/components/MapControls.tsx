import { Minus, Plus } from 'lucide-react'

const CSS = `
.map-controls { display: flex; flex-direction: column; align-items: flex-end; gap: 8px; }
/* 단추가 없는 빈 곳(부모 상자 포함)은 누르기를 지도로 넘긴다. */
.map-controls, div:has(> .map-controls) { pointer-events: none; }
.map-controls > div { pointer-events: auto; }
.map-controls > div { display: flex; overflow: hidden; border-radius: var(--radius); background: var(--surface); box-shadow: var(--shadow); }
.map-controls .map-zoom { flex-direction: column; }
.map-controls button { display: grid; place-items: center; min-width: 44px; min-height: 44px; padding: 0 12px; border: 0; background: var(--surface); color: var(--navy); font: 600 15px/1.4 var(--font-sans); white-space: nowrap; cursor: pointer; }
.map-controls button[aria-pressed="true"] { background: var(--navy); color: var(--on-navy); }
.map-controls button:focus-visible { outline-offset: -3px; }
.map-controls button[aria-pressed="true"]:focus-visible { outline-color: var(--focus-on-navy); }
.map-controls .map-zoom button + button { border-top: 1px solid var(--line); }
`

interface Props {
  view: 'top' | 'tilt'
  onView(view: 'top' | 'tilt'): void
  onZoom(delta: 1 | -1): void
}

/** 탑뷰·입체, 확대·축소. 자리는 부모가 정한다. */
export function MapControls({ view, onView, onZoom }: Props) {
  return (
    <div className="map-controls">
      <style href="map-controls" precedence="default">{CSS}</style>
      <div role="group" aria-label="보는 각도">
        <button type="button" aria-pressed={view === 'top'} aria-label="위에서 보기(탑뷰)" onClick={() => onView('top')}>탑뷰</button>
        <button type="button" aria-pressed={view === 'tilt'} aria-label="기울여 보기(입체)" onClick={() => onView('tilt')}>입체</button>
      </div>
      <div className="map-zoom" role="group" aria-label="확대와 축소">
        <button type="button" aria-label="지도 확대" onClick={() => onZoom(1)}><Plus size={20} strokeWidth={1.75} aria-hidden="true" /></button>
        <button type="button" aria-label="지도 축소" onClick={() => onZoom(-1)}><Minus size={20} strokeWidth={1.75} aria-hidden="true" /></button>
      </div>
    </div>
  )
}
