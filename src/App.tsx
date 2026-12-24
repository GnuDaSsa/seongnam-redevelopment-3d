import { Info } from 'lucide-react'
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { BottomSheet, sheetHeights } from './components/BottomSheet.tsx'
import { Legend } from './components/Legend.tsx'
import { MapControls } from './components/MapControls.tsx'
import { Panel } from './components/Panel.tsx'
import { PolicyTab } from './components/PolicyTab.tsx'
import { ProjectChooser } from './components/ProjectChooser.tsx'
import { ProjectDetail } from './components/ProjectDetail.tsx'
import { ProjectList } from './components/ProjectList.tsx'
import { SourcesDialog } from './components/SourcesDialog.tsx'
import { useSize } from './components/useSize.ts'
import { loadData, type AppData } from './data/load.ts'
import type { MapApi, MapEvents } from './map/api.ts'
import { MapController } from './map/MapController.ts'
import { countText, filterProjects, inDong, narrowed, NO_FILTERS, sortProjects } from './state/filters.ts'
import { INITIAL_UI, reduce, type Ui } from './state/ui.ts'
import { fromHash, level, toHash } from './state/url.ts'
import './styles/app.css'

/** 왼쪽 패널을 쓰는 화면: 넓거나, 옆으로 눕힌 낮은 화면. 그 밖은 아래 시트 */
const SIDE = '(min-width: 960px), (min-width: 600px) and (max-height: 599px)'
const useSide = () => useSyncExternalStore(
  (changed) => {
    const query = matchMedia(SIDE)
    query.addEventListener('change', changed)
    return () => query.removeEventListener('change', changed)
  },
  () => matchMedia(SIDE).matches,
)
const useScreenHeight = () => useSyncExternalStore(
  (changed) => {
    addEventListener('resize', changed)
    return () => removeEventListener('resize', changed)
  },
  () => window.innerHeight,
)

const remPx = () => parseFloat(getComputedStyle(document.documentElement).fontSize)
/** 글자에 견주어 화면이 낮으면(기본 글자로 600px) 중간 시트에 카드가 안 들어가므로 크게 연다. */
const initialUi = (): Ui => ({ ...INITIAL_UI, ...fromHash(location.hash), sheet: innerHeight < 37.5 * remPx() ? 'high' : 'mid' })

// 범례를 접었는지는 이 기기에만 적어 둔다. 저장을 막은 브라우저에서는 넘어간다.
const roomy = () => innerWidth >= 960 && innerHeight >= 700
const storedLegend = () => {
  try { return localStorage.getItem('legend') !== '0' } catch { return true }
}

const TITLE = '성남 재개발·재건축 지도'
const CREDIT = '© OpenStreetMap 기여자(ODbL) · Overture Maps Foundation · East Asian Buildings(CC BY 4.0)'

export default function App() {
  const container = useRef<HTMLDivElement>(null)
  const map = useRef<MapApi | null>(null)
  const [ready, setReady] = useState(false)
  const [data, setData] = useState<AppData>()
  const [failed, setFailed] = useState(false)
  const [sources, setSources] = useState(false)
  const [view, setView] = useState<'top' | 'tilt'>('top')
  const [legend, setLegend] = useState(() => roomy() && storedLegend())
  const [ui, dispatch] = useReducer(reduce, undefined, initialUi)
  const [choice, setChoice] = useState<{ ids: string[]; at: { x: number; y: number } } | null>(null)
  const [returnTo, setReturnTo] = useState<string | null>(null)
  const landing = useRef(false)
  /** 여백을 바꾸면 움직이던 지도가 멈춘다. 옮겨 갈 곳은 여백을 맞춘 뒤에 보낸다. */
  const goTo = useRef<Parameters<MapApi['focus']>[0] | null>(null)
  const side = useSide()
  const mobile = !side
  const screen = useScreenHeight()
  const compact = screen < 600
  const [topbarRef, topbar] = useSize()
  const [creditRef, credit] = useSize()
  const [panelRef, panelSize] = useSize()
  const rem = remPx()
  const heights = sheetHeights(screen, Math.max(100, topbar.height + credit.height + 8), rem)
  const sheet = heights[ui.sheet]
  // 시트를 크게 펼치면 지도가 거의 가려지므로 중간 높이의 여백을 그대로 둔다.
  const covered = heights[ui.sheet === 'high' ? 'mid' : ui.sheet]
  const padTop = mobile ? topbar.height : 0
  const padBottom = mobile ? Math.min(covered, Math.max(0, screen - topbar.height - 120)) : 0
  const padLeft = mobile ? 0 : panelSize.width + 24

  const load = useCallback(() => {
    loadData().then(setData).catch(() => setFailed(true))
  }, [])
  useEffect(load, [load])
  const retry = () => {
    setFailed(false)
    load()
  }

  useEffect(() => {
    const events: MapEvents = {
      onReady: () => setReady(true),
      onSelectProject: (id) => {
        setChoice(null)
        dispatch({ do: 'select', id })
      },
      onChooseProjects: (ids, at) => setChoice({ ids, at }),
      onSelectDong: (dong) => {
        goTo.current = { dong }
        dispatch({ do: 'dong', dong })
      },
      onClear: () => {
        setChoice(null)
        dispatch({ do: 'clear' })
      },
    }
    const controller: MapApi = new MapController(container.current!, events)
    map.current = controller
    return () => {
      map.current = null
      setReady(false)
      controller.destroy()
    }
  }, [])

  const projects = useMemo(() => data?.file.projects ?? [], [data])
  const filtered = useMemo(() => filterProjects(projects, ui.filters, data?.links ?? []), [projects, ui.filters, data])
  const listed = useMemo(() => sortProjects(ui.dong ? inDong(filtered, ui.dong) : filtered, ui.sort), [filtered, ui.dong, ui.sort])
  const selected = projects.find((p) => p.id === ui.selectedId)

  // ── 지도와 맞추기 ──
  useEffect(() => {
    if (ready && data) map.current?.setData(data.file, data.shapes, data.dongs)
  }, [ready, data])
  useEffect(() => {
    if (ready && data) map.current?.setVisible(new Set(filtered.map((p) => p.id)))
  }, [ready, data, filtered])
  useEffect(() => {
    if (ready && data) map.current?.select(ui.selectedId)
  }, [ready, data, ui.selectedId])
  useEffect(() => {
    map.current?.setPadding({ top: padTop, right: 0, bottom: padBottom, left: padLeft })
  }, [padTop, padBottom, padLeft])
  useEffect(() => {
    if (!goTo.current) return
    map.current?.focus(goTo.current)
    goTo.current = null
  })

  // ── 걸러진 결과로 지도 옮기기 ──
  const fitted = useRef(JSON.stringify(NO_FILTERS))
  const [refit, setRefit] = useState(0)
  useEffect(() => {
    if (!ready || !data) return
    const key = JSON.stringify(ui.filters)
    if (key === fitted.current) return
    // 고른 사업이 있으면 그 사업이 우선이다.
    if (ui.selectedId) {
      fitted.current = key
      return
    }
    const timer = setTimeout(() => {
      fitted.current = key
      if (!narrowed(ui.filters)) map.current?.focus('home')
      else if (filtered.length) map.current?.focus({ projectIds: filtered.map((p) => p.id) })
    }, 300)
    return () => clearTimeout(timer)
  }, [ready, data, ui.filters, ui.selectedId, filtered, refit])

  // ── 주소와 뒤로 가기 ──
  const at = useRef(level(ui))
  const latest = useRef(ui)
  useEffect(() => { latest.current = ui })
  // 주소의 사업·동·제도 id 가 자료에 없으면 조용히 버린다.
  useEffect(() => {
    if (!data) return
    const view: Partial<Ui> = {}
    if (ui.selectedId && !data.file.projects.some((p) => p.id === ui.selectedId)) view.selectedId = null
    if (ui.dong && !data.dongs.some((d) => d.dong === ui.dong)) view.dong = null
    if (ui.policyId && !data.policies.some((p) => p.id === ui.policyId)) view.policyId = null
    const lens = ui.filters.lens
    if (lens && 'policyId' in lens && !data.policies.some((p) => p.id === lens.policyId)) view.filters = { ...ui.filters, lens: null }
    if (!Object.keys(view).length) return
    at.current = level({ ...ui, ...view })
    dispatch({ do: 'restore', view })
  }, [data, ui])
  useEffect(() => {
    // 받은 주소로 바로 상세를 연 경우에도 뒤로 가기가 목록으로 가게 한 걸음을 깔아 둔다.
    const shared = fromHash(location.hash)
    if (history.state || !(shared.selectedId || shared.dong)) return
    const full = location.href
    const parent = { ...shared, selectedId: null, dong: shared.selectedId ? shared.dong : null }
    history.replaceState({}, '', location.pathname + location.search + toHash(parent))
    history.pushState({ from: level(parent), hash: location.hash }, '', full)
  }, [])
  useEffect(() => {
    const url = location.pathname + location.search + toHash(ui)
    const key = level(ui)
    if (key === at.current) {
      if (location.hash !== toHash(ui)) history.replaceState(history.state, '', url)
      return
    }
    const from = at.current
    at.current = key
    // 바로 앞 화면과 똑같아지면 기록을 쌓지 않고 되감는다. 필터·정렬이 달라졌으면 되감으면 사라지므로 새로 쌓는다.
    const before = history.state as { from?: string; hash?: string } | null
    if (before?.from === key && before.hash === toHash(ui)) history.back()
    else history.pushState({ from, hash: location.hash }, '', url)
  }, [ui])
  useEffect(() => {
    const pop = () => {
      const before = latest.current
      const read = fromHash(location.hash)
      const view = { ...read, filters: { ...read.filters, query: before.filters.query } }
      at.current = level(view)
      setChoice(null)
      if (before.selectedId && !view.selectedId) setReturnTo(before.selectedId)
      if (view.selectedId && view.selectedId !== before.selectedId) goTo.current = { projectId: view.selectedId }
      dispatch({ do: 'restore', view })
    }
    addEventListener('popstate', pop)
    return () => removeEventListener('popstate', pop)
  }, [])
  // 주소로 연 첫 화면은 지도가 뜨면 그 자리로 간다.
  const arrived = useRef(false)
  useEffect(() => {
    if (!ready || !data || arrived.current) return
    arrived.current = true
    const { selectedId, dong } = latest.current
    if (selectedId) map.current?.focus({ projectId: selectedId })
    else if (dong) map.current?.focus({ dong })
  }, [ready, data])

  const chosen = useMemo(() => (choice ? choice.ids.flatMap((id) => projects.find((p) => p.id === id) ?? []) : []), [choice, projects])
  const chooserArea = useMemo(
    () => ({ left: padLeft || 8, top: (padTop || 0) + 8, right: innerWidth - 8, bottom: screen - (mobile ? sheet + credit.height + 8 : 8) }),
    [padLeft, padTop, screen, mobile, sheet, credit.height],
  )
  // 지도를 끌거나 굴리면 누른 자리가 어긋나므로 닫는다.
  useEffect(() => {
    const el = container.current!
    const close = () => setChoice(null)
    el.addEventListener('pointerdown', close)
    el.addEventListener('wheel', close, { passive: true })
    return () => {
      el.removeEventListener('pointerdown', close)
      el.removeEventListener('wheel', close)
    }
  }, [])
  // 화면이 바뀌면 고르는 창은 닫는다.
  const [shownFor, setShownFor] = useState(ui)
  if (shownFor !== ui) {
    setShownFor(ui)
    if (choice) setChoice(null)
  }

  const select = (id: string) => {
    goTo.current = { projectId: id }
    dispatch({ do: 'select', id })
  }
  const back = () => {
    setReturnTo(ui.selectedId)
    dispatch({ do: 'select', id: null })
  }

  /** 고르는 창을 닫으면 누르던 곳인 지도로 초점을 돌려준다. */
  const closeChooser = () => {
    setChoice(null)
    container.current?.querySelector('canvas')?.focus({ preventScroll: true })
  }
  const escape = useRef(() => {})
  useEffect(() => {
    escape.current = () => {
      if (document.querySelector('dialog[open]')) return
      if (choice) closeChooser()
      else if (ui.tab === 'projects' && ui.selectedId) back()
    }
  })
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') escape.current()
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])

  const toggleLegend = () => {
    setLegend(!legend)
    if (roomy()) {
      try { localStorage.setItem('legend', legend ? '0' : '1') } catch { /* 저장을 막은 브라우저 */ }
    }
  }
  // 높은 시트에는 지도 단추가 없다. 중간으로 낮추고, 단추가 그려진 뒤에 간다.
  const skipping = useRef(false)
  const focusControls = () => document.querySelector<HTMLElement>('.app__controls button')?.focus()
  const skipToMap = () => {
    if (mobile && ui.sheet === 'high') {
      skipping.current = true
      dispatch({ do: 'sheet', sheet: 'mid' })
    } else focusControls()
  }
  useEffect(() => {
    if (!skipping.current || ui.sheet === 'high') return
    skipping.current = false
    focusControls()
  }, [ui.sheet])

  const changeView = (next: 'top' | 'tilt') => {
    setView(next)
    map.current?.setView(next)
  }
  const legendBox = <div className="app__legend"><Legend open={legend} onToggle={toggleLegend} /></div>
  const controls = <div className="app__controls"><MapControls view={view} onView={changeView} onZoom={(delta) => map.current?.zoomBy(delta)} /></div>

  const content = !data ? (
    failed ? (
      <div className="notice" role="alert">
        <p>자료를 읽지 못했습니다.</p>
        <button type="button" className="button button--primary" onClick={retry}>다시 시도</button>
      </div>
    ) : <p>자료를 읽는 중입니다.</p>
  ) : ui.tab === 'policies' ? (
    <PolicyTab
      data={data}
      type={ui.procedure}
      track={ui.track}
      onTrack={(track) => dispatch({ do: 'track', track })}
      focusId={ui.policyId}
      onType={(type) => dispatch({ do: 'procedure', type })}
      // 같은 걸러 보기를 다시 눌러도 지도를 그리로 옮긴다.
      onShowStep={(type, step, track) => { landing.current = true; setReturnTo(null); fitted.current = ''; setRefit((n) => n + 1); dispatch({ do: 'lens', lens: { type, step, ...(track && { track }) } }) }}
      onShowPolicy={(policyId) => { landing.current = true; setReturnTo(null); fitted.current = ''; setRefit((n) => n + 1); dispatch({ do: 'lens', lens: { policyId } }) }}
    />
  ) : selected ? (
    <ProjectDetail
      project={selected}
      asOf={data.file.asOf}
      policies={data.policies}
      links={data.links}
      texts={data.texts}
      onMore={mobile && ui.sheet !== 'high' ? () => dispatch({ do: 'sheet', sheet: 'high' }) : undefined}
      onBack={back}
      onPolicy={(id) => dispatch({ do: 'policy', id })}
    />
  ) : (
    <ProjectList
      projects={listed}
      total={projects.length}
      filters={ui.filters}
      sort={ui.sort}
      dong={ui.dong}
      policies={data.policies}
      returnTo={returnTo}
      compact={compact}
      tight={mobile && ui.sheet === 'mid'}
      folded={mobile && ui.sheet === 'low'}
      landingRef={landing}
      onReset={() => dispatch({ do: 'filters', change: NO_FILTERS })}
      onFilters={(change) => dispatch({ do: 'filters', change })}
      onSort={(sort) => dispatch({ do: 'sort', sort })}
      onSelect={select}
      onClearDong={() => dispatch({ do: 'dong', dong: null })}
      onClearLens={() => dispatch({ do: 'lens', lens: null })}
      onOpenFilter={() => { if (ui.sheet === 'low') dispatch({ do: 'sheet', sheet: 'mid' }) }}
    />
  )
  const panel = <Panel tab={ui.tab} view={ui.tab === 'projects' && selected ? selected.id : ui.tab} onTab={(tab) => dispatch({ do: 'tab', tab })}>{content}</Panel>
  // 고른 사업은 제도 탭에서도 남는다. 보이는 화면을 고를 때는 탭을 먼저 본다.
  const sheetTitle = ui.tab === 'policies' ? '제도 안내' : selected ? selected.name : data ? countText(listed.length, projects.length) : TITLE

  return (
    <main className={mobile ? 'app app--sheet' : 'app app--side'} style={{ '--sheet': `${sheet}px`, '--topbar-h': `${topbar.height}px`, '--credit-h': `${credit.height}px` } as CSSProperties}>
      <button type="button" className="skip" onClick={skipToMap}>지도 단추로 건너뛰기</button>
      <div ref={container} className="base-map" aria-label="성남시 3D 지도" />
      {mobile ? (
        <>
          <header ref={topbarRef} className="topbar">
            <h1>{TITLE}</h1>
            <button type="button" className="icon-button" aria-label="자료 안내" onClick={() => setSources(true)}><Info size={22} strokeWidth={1.75} aria-hidden /></button>
          </header>
          {ui.sheet !== 'high' && <>{legendBox}{controls}</>}
          <p ref={creditRef} className="credit" style={{ bottom: sheet + 4 }}>{CREDIT}</p>
          <BottomSheet size={ui.sheet} heights={heights} title={sheetTitle} onSize={(size) => dispatch({ do: 'sheet', sheet: size })}>{panel}</BottomSheet>
        </>
      ) : (
        <>
          <aside ref={panelRef} className="panel">
            <h1 className="panel__title">{TITLE}</h1>
            {panel}
          </aside>
          {controls}
          {/* 범례와 출처를 한 줄에 흘려 서로 덮지 않게 한다. */}
          <div className="dock">
            {legendBox}
            <div ref={creditRef} className="credit">
              <span>{CREDIT}</span>
              <button type="button" className="button" onClick={() => setSources(true)}>자료 안내</button>
            </div>
          </div>
        </>
      )}
      {choice && chosen.length > 0 && (
        <ProjectChooser
          projects={chosen}
          at={choice.at}
          area={chooserArea}
          onPick={(id) => { setChoice(null); dispatch({ do: 'select', id }) }}
          onClose={closeChooser}
        />
      )}
      {sources && <SourcesDialog file={data?.file ?? null} sources={data?.sources ?? []} onClose={() => setSources(false)} />}
    </main>
  )
}
