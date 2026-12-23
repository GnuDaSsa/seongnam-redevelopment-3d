import { useRef, type KeyboardEvent, type ReactNode } from 'react'
import type { Tab } from '../state/ui.ts'

const TABS: { id: Tab; name: string }[] = [{ id: 'projects', name: '사업' }, { id: 'policies', name: '제도' }]

/** 사업 / 제도 탭과 늘 보이는 안내 한 문장. 데스크톱 패널과 휴대전화 시트가 함께 쓴다. */
export function Panel({ tab, view, onTab, children }: { tab: Tab; view: string; onTab(tab: Tab): void; children: ReactNode }) {
  const list = useRef<HTMLDivElement>(null)
  const key = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const next = tab === 'projects' ? 'policies' : 'projects'
    onTab(next)
    list.current?.querySelector<HTMLElement>(`#tab-${next}`)?.focus()
  }
  return (
    <>
      <div ref={list} className="tabs" role="tablist" aria-label="보기">
        {TABS.map((t) => (
          <button key={t.id} id={`tab-${t.id}`} type="button" role="tab" aria-selected={tab === t.id} aria-controls="panel-body" tabIndex={tab === t.id ? 0 : -1} onClick={() => onTab(t.id)} onKeyDown={key}>{t.name}</button>
        ))}
      </div>
      {/* 화면이 바뀌면 새로 그려 맨 위부터 보인다. */}
      <div key={view} className="panel__body" id="panel-body" role="tabpanel" aria-labelledby={`tab-${tab}`}>{children}</div>
      <p className="panel__foot"><strong>점선 윤곽은 법정 경계가 아닙니다.</strong> 공개 자료를 모은 참고용 지도이며 투자 판단 자료가 아닙니다.</p>
    </>
  )
}
