import { PHASE_LABEL } from '../model/labels.ts'
import { PHASE_COLORS } from '../map/palette.ts'

const PHASES = ['plan', 'zone', 'body', 'approval', 'works', 'done', 'unknown'] as const

const CSS = `
div:has(> .legend) { pointer-events: none; }
.legend { pointer-events: auto; width: max-content; max-width: calc(100vw - 24px); border-radius: var(--radius); background: var(--surface); box-shadow: var(--shadow); color: var(--ink); font: var(--text-note); }
.legend-toggle { display: none; min-width: 64px; min-height: 44px; padding: 0 16px; border: 0; border-radius: var(--radius); background: none; color: var(--navy); font: 600 15px/1.4 var(--font-sans); cursor: pointer; }
.legend-body { padding: 12px 14px; }
.legend ul { margin: 0; padding: 0; list-style: none; }
.legend li { display: flex; align-items: center; gap: 8px; min-height: 24px; }
.legend-phases { display: grid; grid-template-columns: auto auto; column-gap: 16px; }
.legend-shapes { margin-top: 8px !important; padding-top: 8px !important; border-top: 1px solid var(--line); }
.legend svg { flex: none; }
@media (max-width: 959px) {
  .legend-toggle { display: block; }
  .legend-body { display: none; padding-top: 4px; }
  .legend[data-open="true"] .legend-body { display: block; }
}
`

const navy = 'var(--navy)'
const sample = 'var(--phase-zone)'
const SHAPES = [
  ['점선 윤곽: 단지 모양(법정 경계 아님)', <rect key="o" x="2" y="4" width="22" height="14" fill={sample} fillOpacity="0.35" stroke={navy} strokeWidth="1.5" strokeDasharray="4 2.5" />],
  ['동그라미: 대표 지번 자리(구역 중심 아님)', <circle key="p" cx="13" cy="11" r="7" fill={sample} stroke={navy} strokeWidth="1.5" />],
  ['빈 동그라미: 근처 지번으로 어림', <g key="n"><circle cx="13" cy="11" r="7" fill="#fff" stroke={navy} strokeWidth="1.5" /><circle cx="13" cy="11" r="4.5" fill="none" stroke={sample} strokeWidth="3" /></g>],
  ['동 이름표: 동까지만 알려진 사업', <rect key="d" x="2" y="4" width="22" height="14" rx="4" fill="#fff" stroke={navy} strokeWidth="1.5" />],
] as const

/** 범례. 좁은 화면에서는 단추로 접힌다. 펼침 상태는 부모가 준다. 자리는 부모가 정한다. */
export function Legend({ open, onToggle }: { open: boolean; onToggle(): void }) {
  return (
    <section className="legend" data-open={open} aria-label="지도 범례">
      <style href="map-legend" precedence="default">{CSS}</style>
      <button type="button" className="legend-toggle" aria-expanded={open} onClick={onToggle}>{open ? '범례 닫기' : '범례'}</button>
      <div className="legend-body">
        <ul className="legend-phases" aria-label="단계 색">
          {PHASES.map((phase) => (
            <li key={phase}>
              {phase === 'done' ? (
                <svg width="14" height="14" aria-hidden="true"><circle cx="7" cy="7" r="6.25" fill={PHASE_COLORS.done} stroke={navy} strokeWidth="1.5" /><path d="M4 7.2l2 2 3.8-4" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
              ) : (
                <svg width="14" height="14" aria-hidden="true"><rect x="0.75" y="0.75" width="12.5" height="12.5" rx="3" fill={PHASE_COLORS[phase]} stroke={navy} strokeWidth="1.5" /></svg>
              )}
              {PHASE_LABEL[phase]}
            </li>
          ))}
        </ul>
        <ul className="legend-shapes" aria-label="위치 표시">
          {SHAPES.map(([text, shape]) => (
            <li key={text}><svg width="26" height="22" aria-hidden="true">{shape}</svg>{text}</li>
          ))}
        </ul>
      </div>
    </section>
  )
}
