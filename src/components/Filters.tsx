import { ChevronDown, ChevronUp, X } from 'lucide-react'
import { useRef, useState, type MouseEvent } from 'react'
import { PHASE_LABEL, TYPE_LABEL } from '../model/labels.ts'
import { PHASES } from '../model/stage.ts'
import type { ProjectType } from '../model/types.ts'
import type { Filters as Value, Gu, PhaseKey } from '../state/filters.ts'

type Group = 'types' | 'phases' | 'gus'

const GROUPS: { id: Group; title: string; options: { value: string; label: string }[] }[] = [
  { id: 'types', title: '유형', options: (Object.keys(TYPE_LABEL) as ProjectType[]).map((value) => ({ value, label: TYPE_LABEL[value] })) },
  { id: 'phases', title: '단계', options: ([...PHASES, 'unknown'] as PhaseKey[]).map((value) => ({ value, label: PHASE_LABEL[value] })) },
  { id: 'gus', title: '구', options: (['수정구', '중원구', '분당구'] as Gu[]).map((value) => ({ value, label: value })) },
]

/** closeOnPick: 낮은 화면에서는 고르면 펼침을 접어 목록이 보이게 한다. folded: 낮은 시트라 펼침이 보이지 않는다. */
export function Filters({ value, closeOnPick, folded, onChange, onOpen }: { value: Value; closeOnPick: boolean; folded: boolean; onChange(change: Partial<Value>): void; onOpen(): void }) {
  const [picked, setOpen] = useState<Group>()
  const open = folded ? undefined : picked
  const row = useRef<HTMLDivElement>(null)
  /** 누른 칩은 사라지므로 다음 칩, 앞 칩, 그 묶음의 단추 차례로 초점을 먼저 옮긴다. */
  const moveFocus = (e: MouseEvent<HTMLButtonElement>, group: Group | 'differs') => {
    const chip = e.currentTarget
    const next = chip.nextElementSibling ?? chip.previousElementSibling ?? row.current?.querySelector(`[data-group="${group}"]`)
    ;(next as HTMLElement | null)?.focus()
  }
  const toggle = (group: Group, option: string) => {
    const list = value[group] as string[]
    onChange({ [group]: list.includes(option) ? list.filter((v) => v !== option) : [...list, option] } as Partial<Value>)
    if (closeOnPick) setOpen(undefined)
  }
  const chosen = GROUPS.flatMap((g) => g.options.filter((o) => (value[g.id] as string[]).includes(o.value)).map((o) => ({ group: g.id, ...o })))
  return (
    <div className="filters">
      <div ref={row} className="filters__row">
        {GROUPS.map((g) => (
          <button key={g.id} type="button" data-group={g.id} className="button filters__toggle" aria-expanded={open === g.id} onClick={() => { setOpen(open === g.id ? undefined : g.id); if (open !== g.id) onOpen() }}>
            {g.title}{value[g.id].length > 0 && ` ${value[g.id].length}`}
            {open === g.id ? <ChevronUp size={18} strokeWidth={1.75} aria-hidden /> : <ChevronDown size={18} strokeWidth={1.75} aria-hidden />}
          </button>
        ))}
        <button type="button" data-group="differs" className="button filters__toggle" aria-pressed={value.differs} aria-label="자료마다 다름: 기관 자료끼리 값이 다른 사업만 보기" onClick={() => onChange({ differs: !value.differs })}>자료마다 다름</button>
      </div>
      {GROUPS.filter((g) => g.id === open).map((g) => (
        <fieldset key={g.id} className="filters__options">
          <legend className="sr-only">{g.title} 고르기</legend>
          {g.options.map((o) => (
            <button key={o.value} type="button" className="chip" aria-pressed={(value[g.id] as string[]).includes(o.value)} onClick={() => toggle(g.id, o.value)}>{o.label}</button>
          ))}
          {g.id === 'phases' && (
            <label className="check">
              <input type="checkbox" checked={value.includeCompleted} onChange={(e) => onChange({ includeCompleted: e.target.checked })} />
              완료한 사업 보기
            </label>
          )}
        </fieldset>
      ))}
      {(chosen.length > 0 || !value.includeCompleted || value.differs) && (
        <div className="filters__chosen">
          {chosen.map((c) => (
            <button key={c.value} type="button" className="chip chip--chosen" aria-label={`${c.label} 빼기`} onClick={(e) => { moveFocus(e, c.group); toggle(c.group, c.value) }}>{c.label}<X size={16} strokeWidth={1.75} aria-hidden /></button>
          ))}
          {value.differs && <button type="button" className="chip chip--chosen" aria-label="기관 자료끼리 값이 다른 사업만 조건 빼기" onClick={(e) => { moveFocus(e, 'differs'); onChange({ differs: false }) }}>기관 자료끼리 값이 다른 사업만<X size={16} strokeWidth={1.75} aria-hidden /></button>}
          {!value.includeCompleted && <button type="button" className="chip chip--chosen" aria-label="완료한 사업 다시 보기" onClick={(e) => { moveFocus(e, 'phases'); onChange({ includeCompleted: true }) }}>완료 제외<X size={16} strokeWidth={1.75} aria-hidden /></button>}
        </div>
      )}
    </div>
  )
}
