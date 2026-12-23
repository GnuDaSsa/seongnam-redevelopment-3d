import type { FeatureCollection, Position } from 'geojson'
import { LngLatBounds, Map as GlMap, Popup, setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { CITY_BOUNDS, type LngLat } from '../config/city.ts'
import type { ProjectFile } from '../model/types.ts'
import type { DongBadge, MapApi, MapEvents } from './api.ts'
import { buildProjectSources, ProjectLayers } from './ProjectLayers.ts'
import { buildStyle } from './style.ts'

setWorkerUrl(workerUrl)

/** 첫 화면: 수정·중원 원도심을 가운데 둔 탑뷰 (docs/DESIGN.md 4.1) */
const HOME = { center: [127.15, 37.44] as LngLat, zoom: 12.6, pitch: 0, bearing: 0 }
const TILT = 58
/** 바탕 타일이 이만큼 거듭 실패하면 안내를 띄운다. */
const TILE_FAILURES = 4
const FONT = '"Pretendard Variable","Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif'

type Target = Parameters<MapApi['focus']>[0]

/**
 * 지도와 관련된 모든 명령을 모은 얇은 층. React 는 이 클래스의 메서드만 부른다.
 * 지도가 다 뜨기 전에 부른 명령은 담아 두었다가 뜬 뒤에 적용한다.
 */
export class MapController implements MapApi {
  readonly map: GlMap
  private padding = { top: 0, right: 0, bottom: 0, left: 0 }
  private readonly still = matchMedia('(prefers-reduced-motion: reduce)')

  private layers: ProjectLayers | null = null
  private data: { file: ProjectFile; shapes: FeatureCollection; dongs: DongBadge[] } | null = null
  private visible: ReadonlySet<string> | null = null
  private selected: string | null = null
  private pendingFocus: Target | null = null
  private readonly events: Partial<MapEvents>

  private tip: Popup | null = null
  private tileFailures = 0
  private readonly failedTiles: { x: number; y: number; z: number }[] = []
  private tileNotice: HTMLElement | null = null

  constructor(container: HTMLElement, events: Partial<MapEvents> = {}) {
    this.events = events
    this.map = new GlMap({
      container,
      style: buildStyle(),
      ...HOME,
      minZoom: 10.6,
      maxZoom: 19,
      maxPitch: 70,
      maxBounds: [[CITY_BOUNDS[0] - 0.14, CITY_BOUNDS[1] - 0.09], [CITY_BOUNDS[2] + 0.14, CITY_BOUNDS[3] + 0.09]],
      localIdeographFontFamily: FONT,
      attributionControl: false,
      refreshExpiredTiles: false,
      fadeDuration: 120,
    })
    // 화각을 넓혀, 위에서 내려다봐도 건물 옆면이 드러나 높이가 읽히게 한다.
    this.map.setVerticalFieldOfView(50)
    this.map.touchZoomRotate.enableRotation()
    this.map.on('load', () => {
      this.layers = new ProjectLayers(this.map)
      this.bindPointer()
      let tilted = false
      this.map.on('pitch', () => {
        if (tilted === this.map.getPitch() > 30) return
        tilted = !tilted
        this.layers?.setTilted(tilted)
      })
      this.map.on('moveend', () => this.layers?.placeBadges())
      this.render()
      events.onReady?.()
    })
    // 타일이 없어도(바탕 타일을 아직 만들지 않은 경우) 앱은 멈추지 않는다.
    this.map.on('error', (e) => {
      console.warn('지도 오류:', e.error?.message ?? e)
      const { sourceId, tile } = e as { sourceId?: string; tile?: { tileID: { canonical: { x: number; y: number; z: number } } } }
      if (sourceId !== 'city') return
      if (tile) this.failedTiles.push(tile.tileID.canonical)
      if (++this.tileFailures >= TILE_FAILURES) this.showTileNotice()
    })
    // 타일 하나라도 제대로 읽히면 다시 센다.
    this.map.on('data', (e) => {
      const tile = (e as { tile?: { state?: string } }).tile
      if ((e as { sourceId?: string }).sourceId === 'city' && tile?.state === 'loaded') this.tileFailures = 0
    })
  }

  private showTileNotice() {
    if (this.tileNotice) return
    const notice = document.createElement('div')
    notice.setAttribute('role', 'alert')
    // 패널·시트에 가리지 않는 지도 가운데에 둔다.
    const { top, right, bottom, left } = this.padding
    notice.style.cssText = `position:absolute;inset:${top}px ${right}px ${bottom}px ${left}px;z-index:2;display:grid;place-items:center;pointer-events:none`
    const box = document.createElement('div')
    box.style.cssText = 'display:grid;justify-items:center;gap:8px;padding:16px 20px;border-radius:var(--radius);background:var(--surface);box-shadow:var(--shadow);color:var(--ink);font:var(--text-body);pointer-events:auto'
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = '다시 시도'
    button.style.cssText = 'min-height:44px;padding:0 20px;border:0;border-radius:var(--radius);background:var(--navy);color:var(--on-navy);font:600 15px/1.4 var(--font-sans);cursor:pointer'
    button.addEventListener('click', () => this.retryTiles())
    box.append('지도를 읽지 못했습니다', button)
    notice.append(box)
    this.map.getContainer().append(notice)
    this.tileNotice = notice
  }

  private retryTiles() {
    this.tileNotice?.remove()
    this.tileNotice = null
    this.tileFailures = 0
    // 실패한 타일을 짚어 다시 받는다(원천을 통째로 새로 읽으면 실패한 타일은 건너뛴다).
    this.map.refreshTiles('city', this.failedTiles.splice(0))
  }

  private bindPointer() {
    this.map.on('click', (e) => {
      this.tip?.remove()
      const hit = this.layers?.hit(e.point)
      if (!hit) this.events.onClear?.()
      else if ('dong' in hit) this.events.onSelectDong?.(hit.dong)
      else if ('projectId' in hit) this.events.onSelectProject?.(hit.projectId)
      else if (this.events.onChooseProjects) this.events.onChooseProjects(hit.projectIds, { x: e.point.x, y: e.point.y })
      else this.events.onSelectProject?.(hit.projectIds[0])
    })
    this.map.on('mousemove', (e) => {
      if (this.map.isMoving()) return
      const hit = this.layers?.hit(e.point)
      this.map.getCanvas().style.cursor = hit ? 'pointer' : ''
      const ids = !hit || 'dong' in hit ? [] : 'projectId' in hit ? [hit.projectId] : hit.projectIds
      this.showTip(ids, e.lngLat)
    })
    this.map.on('mouseout', () => this.tip?.remove())
    this.map.on('movestart', () => this.tip?.remove())
  }

  /** 마우스를 올린 사업의 이름과 단계. 손가락으로 누를 때는 상세가 바로 열리므로 띄우지 않는다. */
  private showTip(ids: string[], at: { lng: number; lat: number }) {
    const items = this.layers?.describe(ids) ?? []
    if (!items.length || !matchMedia('(hover: hover)').matches) {
      this.tip?.remove()
      return
    }
    const content = document.createElement('div')
    content.style.cssText = 'color:var(--ink);font:var(--text-note)'
    for (const item of items) {
      const line = document.createElement('div')
      const name = document.createElement('strong')
      name.textContent = item.name
      line.append(name, ` · ${item.phaseName}`)
      content.append(line)
    }
    this.tip ??= new Popup({ closeButton: false, closeOnClick: false, offset: 16, maxWidth: '320px' })
    this.tip.setLngLat(at).setDOMContent(content).addTo(this.map)
    // 말풍선이 누르기와 끌기를 가로채지 않게 한다.
    const element = this.tip.getElement()
    element.style.pointerEvents = 'none'
    element.querySelector<HTMLElement>('.maplibregl-popup-content')!.style.pointerEvents = 'none'
  }

  private render() {
    if (!this.layers || !this.data) return
    const { file, shapes, dongs } = this.data
    this.layers.update(buildProjectSources(file, shapes, dongs, this.visible, this.selected), file)
    if (this.pendingFocus) {
      const target = this.pendingFocus
      this.pendingFocus = null
      this.focus(target)
    }
  }

  setData(file: ProjectFile, shapes: FeatureCollection, dongs: DongBadge[]) {
    this.data = { file, shapes, dongs }
    this.render()
  }

  setVisible(ids: ReadonlySet<string>) {
    this.visible = new Set(ids)
    this.render()
  }

  select(id: string | null) {
    this.selected = id
    this.render()
  }

  setPadding(padding: { top: number; right: number; bottom: number; left: number }) {
    this.padding = padding
    this.map.setPadding(padding)
  }

  private move(options: { center?: LngLat; zoom?: number; pitch?: number; bearing?: number; duration?: number }) {
    this.map.easeTo({ padding: this.padding, duration: 700, ...options, ...(this.still.matches ? { duration: 0 } : {}) })
  }

  setView(view: 'top' | 'tilt') {
    // 기울기만 바꾼다. 보던 곳과 확대는 그대로 둔다.
    this.move(view === 'top' ? { pitch: 0, bearing: 0 } : { pitch: TILT })
  }

  zoomBy(delta: 1 | -1) {
    this.move({ zoom: this.map.getZoom() + delta, duration: 250 })
  }

  focus(target: Target): void {
    if (target === 'home') {
      this.pendingFocus = null
      return this.move(HOME)
    }
    if (!this.layers || !this.data) {
      this.pendingFocus = target
      return
    }
    const { file, dongs } = this.data
    if ('projectIds' in target) {
      this.fit(target.projectIds)
      return
    }
    if ('dong' in target) {
      const badge = dongs.find((d) => d.dong === target.dong)
      if (badge) this.move({ center: badge.point, zoom: 14 })
      return
    }
    const location = file.projects.find((p) => p.id === target.projectId)?.location
    if (!location) return
    if (location.grade === 'dong') return this.focus({ dong: location.dong })
    if (location.grade === 'outline' && this.fit([target.projectId], 17)) return
    if (location.anchor) this.move({ center: location.anchor, zoom: 15.5 })
  }

  /** 사업들이 모두 보이게 맞춘다. 윤곽은 면 전체, 점은 그 자리, 동까지만 아는 사업은 동 표지 자리. */
  private fit(ids: readonly string[], maxZoom = 15.5) {
    if (!this.data) return false
    const { file, shapes, dongs } = this.data
    const wanted = new Set(ids)
    const bounds = new LngLatBounds()
    const extend = (c: Position | Position[] | Position[][] | Position[][][]) => {
      if (typeof c[0] === 'number') bounds.extend(c as [number, number])
      else (c as Position[]).forEach(extend)
    }
    for (const { id, location } of file.projects) {
      if (!wanted.has(id)) continue
      if (location.grade === 'dong') {
        const badge = dongs.find((d) => d.dong === location.dong && d.gu === location.gu)
        if (badge) bounds.extend(badge.point)
        continue
      }
      if (location.anchor) bounds.extend(location.anchor)
      const shapeIds = new Set(location.shapeIds)
      for (const f of shapes.features)
        if (shapeIds.has(String(f.id ?? f.properties?.id)) && 'coordinates' in f.geometry) extend(f.geometry.coordinates)
    }
    if (bounds.isEmpty()) return false
    // 패널·시트 여백은 지도에 이미 걸려 있으므로, 남은 자리에 맞춰 가장자리 여유만 더 준다.
    const { clientWidth, clientHeight } = this.map.getContainer()
    const { top, right, bottom, left } = this.padding
    const room = Math.min(clientWidth - left - right, clientHeight - top - bottom)
    const camera = this.map.cameraForBounds(bounds, { padding: Math.max(8, Math.min(56, room / 8)), maxZoom, bearing: this.map.getBearing() })
    if (!camera?.center) return false
    const center = camera.center as { lng: number; lat: number }
    // 기울여 보는 중이면 앞뒤가 잘리기 쉬워 조금 물러선다.
    this.move({ center: [center.lng, center.lat], zoom: camera.zoom! - (this.map.getPitch() > 30 ? 0.3 : 0) })
    return true
  }

  destroy() {
    this.map.remove()
  }
}
