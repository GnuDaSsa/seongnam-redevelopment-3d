import { Info } from 'lucide-react'
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from 'react'
import { BottomSheet, sheetHeight } from './components/BottomSheet.tsx'
import { Legend } from './components/Legend.tsx'
import { MapControls } from './components/MapControls.tsx'
import { Panel } from './components/Panel.tsx'
import { PolicyTab } from './components/PolicyTab.tsx'
import { ProjectDetail } from './components/ProjectDetail.tsx'
import { ProjectList } from './components/ProjectList.tsx'
import { SourcesDialog } from './components/SourcesDialog.tsx'
import { loadData, type AppData } from './data/load.ts'
import type { MapApi, MapEvents } from './map/api.ts'
import { MapController } from './map/MapController.ts'
import { countText, filterProjects, inDong, sortProjects } from './state/filters.ts'
import { INITIAL_UI, reduce } from './state/ui.ts'
import './styles/app.css'

const MOBILE = '(max-width: 959.98px)'
const useMobile = () => useSyncExternalStore(
  (changed) => {
    const query = matchMedia(MOBILE)
    query.addEventListener('change', changed)
    return () => query.removeEventListener('change', changed)
  },
  () => matchMedia(MOBILE).matches,
)
const useScreenHeight = () => useSyncExternalStore(
  (changed) => {
    addEventListener('resize', changed)
    return () => removeEventListener('resize', changed)
  },
  () => window.innerHeight,
)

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
  const [legend, setLegend] = useState(false)
  const [ui, dispatch] = useReducer(reduce, INITIAL_UI)
  const [returnTo, setReturnTo] = useState<string | null>(null)
  /** 여백을 바꾸면 움직이던 지도가 멈춘다. 옮겨 갈 곳은 여백을 맞춘 뒤에 보낸다. */
  const goTo = useRef<Parameters<MapApi['focus']>[0] | null>(null)
  const mobile = useMobile()
  const screen = useScreenHeight()
  const sheet = sheetHeight(ui.sheet, screen)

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
      onSelectProject: (id) => dispatch({ do: 'select', id }),
      onSelectDong: (dong) => {
        goTo.current = { dong }
        dispatch({ do: 'dong', dong })
      },
      onClear: () => dispatch({ do: 'clear' }),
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
    // 시트를 크게 펼치면 지도가 거의 가려지므로 중간 높이의 여백을 그대로 둔다.
    const bottom = sheetHeight(ui.sheet === 'high' ? 'mid' : ui.sheet, screen)
    map.current?.setPadding(mobile ? { top: 44, right: 0, bottom, left: 0 } : { top: 0, right: 0, bottom: 0, left: 424 })
  }, [mobile, ui.sheet, screen])
  useEffect(() => {
    if (!goTo.current) return
    map.current?.focus(goTo.current)
    goTo.current = null
  })

  const select = (id: string) => {
    goTo.current = { projectId: id }
    dispatch({ do: 'select', id })
  }
  const back = () => {
    setReturnTo(ui.selectedId)
    dispatch({ do: 'select', id: null })
  }

  const changeView = (next: 'top' | 'tilt') => {
    setView(next)
    map.current?.setView(next)
  }
  const overlays = (
    <>
      <div className="app__legend"><Legend open={legend} onToggle={() => setLegend(!legend)} /></div>
      <div className="app__controls"><MapControls view={view} onView={changeView} onZoom={(delta) => map.current?.zoomBy(delta)} /></div>
    </>
  )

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
      focusId={ui.policyId}
      onType={(type) => dispatch({ do: 'procedure', type })}
      onShowStep={(type, step) => { goTo.current = 'home'; dispatch({ do: 'lens', lens: { type, step } }) }}
      onShowPolicy={(policyId) => { goTo.current = 'home'; dispatch({ do: 'lens', lens: { policyId } }) }}
    />
  ) : selected ? (
    <ProjectDetail
      project={selected}
      asOf={data.file.asOf}
      policies={data.policies}
      links={data.links}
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
      onFilters={(change) => dispatch({ do: 'filters', change })}
      onSort={(sort) => dispatch({ do: 'sort', sort })}
      onSelect={select}
      onClearDong={() => dispatch({ do: 'dong', dong: null })}
      onClearLens={() => dispatch({ do: 'lens', lens: null })}
      onOpenFilter={() => { if (ui.sheet === 'low') dispatch({ do: 'sheet', sheet: 'mid' }) }}
    />
  )
  const panel = <Panel tab={ui.tab} view={selected ? selected.id : ui.tab} onTab={(tab) => dispatch({ do: 'tab', tab })}>{content}</Panel>
  const sheetTitle = selected ? selected.name : ui.tab === 'policies' ? '제도 안내' : data ? countText(listed.length, projects.length) : TITLE

  return (
    <main className="app">
      <div ref={container} className="base-map" aria-label="성남시 3D 지도" />
      {mobile ? (
        <>
          <header className="topbar">
            <h1>{TITLE}</h1>
            <button type="button" className="icon-button" aria-label="자료 안내" onClick={() => setSources(true)}><Info size={22} strokeWidth={1.75} aria-hidden /></button>
          </header>
          {ui.sheet !== 'high' && overlays}
          <p className="credit" style={{ bottom: sheet + 4 }}>{CREDIT}</p>
          <BottomSheet size={ui.sheet} height={sheet} title={sheetTitle} onSize={(size) => dispatch({ do: 'sheet', sheet: size })}>{panel}</BottomSheet>
        </>
      ) : (
        <>
          <aside className="panel">
            <h1 className="panel__title">{TITLE}</h1>
            {panel}
          </aside>
          {overlays}
          <div className="credit">
            <span>{CREDIT}</span>
            <button type="button" className="button" onClick={() => setSources(true)}>자료 안내</button>
          </div>
        </>
      )}
      {sources && <SourcesDialog file={data?.file ?? null} sources={data?.sources ?? []} onClose={() => setSources(false)} />}
    </main>
  )
}
