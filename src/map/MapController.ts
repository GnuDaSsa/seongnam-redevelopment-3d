import type { FeatureCollection, Position } from 'geojson'
import { LngLatBounds, Map as GlMap, setWorkerUrl } from 'maplibre-gl'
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
    this.map.on('error', (e) => console.warn('지도 오류:', e.error?.message ?? e))
  }

  private bindPointer() {
    this.map.on('click', (e) => {
      const hit = this.layers?.hit(e.point)
      if (!hit) this.events.onClear?.()
      else if ('dong' in hit) this.events.onSelectDong?.(hit.dong)
      else this.events.onSelectProject?.(hit.projectId)
    })
    this.map.on('mousemove', (e) => {
      if (this.map.isMoving()) return
      this.map.getCanvas().style.cursor = this.layers?.hit(e.point) ? 'pointer' : ''
    })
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
    this.move(view === 'top' ? { pitch: 0, bearing: 0 } : { pitch: TILT, zoom: Math.max(this.map.getZoom(), 15.6) })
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
    const { file, shapes, dongs } = this.data
    if ('dong' in target) {
      const badge = dongs.find((d) => d.dong === target.dong)
      if (badge) this.move({ center: badge.point, zoom: 14 })
      return
    }
    const location = file.projects.find((p) => p.id === target.projectId)?.location
    if (!location) return
    if (location.grade === 'dong') return this.focus({ dong: location.dong })
    if (location.grade === 'outline') {
      const ids = new Set(location.shapeIds)
      const bounds = new LngLatBounds()
      const extend = (c: Position | Position[] | Position[][] | Position[][][]) => {
        if (typeof c[0] === 'number') bounds.extend(c as [number, number])
        else (c as Position[]).forEach(extend)
      }
      for (const f of shapes.features)
        if (ids.has(String(f.id ?? f.properties?.id)) && 'coordinates' in f.geometry) extend(f.geometry.coordinates)
      // 패널 여백은 지도에 이미 걸려 있으므로 가장자리 여유만 더 준다.
      const camera = bounds.isEmpty() ? undefined : this.map.cameraForBounds(bounds, { padding: 56, maxZoom: 17, bearing: this.map.getBearing() })
      if (camera?.center) {
        const center = camera.center as { lng: number; lat: number }
        // 기울여 보는 중이면 앞뒤가 잘리기 쉬워 조금 물러선다.
        return this.move({ center: [center.lng, center.lat], zoom: camera.zoom! - (this.map.getPitch() > 30 ? 0.3 : 0) })
      }
    }
    if (location.anchor) this.move({ center: location.anchor, zoom: 15.5 })
  }

  destroy() {
    this.map.remove()
  }
}
