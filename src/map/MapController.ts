import { Map as GlMap, setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { CITY_BOUNDS, type LngLat } from '../config/city.ts'
import { buildStyle } from './style.ts'

setWorkerUrl(workerUrl)

/** 첫 화면: 수정·중원 원도심을 가운데 둔 탑뷰 (docs/DESIGN.md 4.1) */
const HOME = { center: [127.15, 37.44] as LngLat, zoom: 12.6, pitch: 0, bearing: 0 }
const TILT = 58
const FONT = '"Pretendard Variable","Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif'

/**
 * 지도와 관련된 모든 명령을 모은 얇은 층. React 는 이 클래스의 메서드만 부른다.
 * 메서드 이름은 계약 03 의 `MapApi` 에 맞춘다. 사업 관련 메서드는 계약 04 가 더한다.
 */
export class MapController {
  readonly map: GlMap
  private padding = { top: 0, right: 0, bottom: 0, left: 0 }
  private readonly still = matchMedia('(prefers-reduced-motion: reduce)')

  constructor(container: HTMLElement, events: { onReady?(): void } = {}) {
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
    this.map.on('load', () => events.onReady?.())
    // 타일이 없어도(바탕 타일을 아직 만들지 않은 경우) 앱은 멈추지 않는다.
    this.map.on('error', (e) => console.warn('지도 오류:', e.error?.message ?? e))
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

  focus(_target: 'home') {
    this.move(HOME)
  }

  destroy() {
    this.map.remove()
  }
}
