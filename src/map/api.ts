import type { FeatureCollection } from 'geojson'
import type { ProjectFile } from '../model/types.ts'

export interface DongBadge { dong: string; gu: string; point: [number, number]; count: number }
export interface MapEvents {
  onReady(): void
  onSelectProject(id: string): void
  onSelectDong(dong: string): void
  /** 빈 곳을 눌렀을 때 */
  onClear(): void
}
export interface MapApi {
  setData(file: ProjectFile, shapes: FeatureCollection, dongs: DongBadge[]): void
  /** 필터를 통과한 사업 id. 나머지는 지도에서 사라지고 동 표지의 숫자도 줄어든다. */
  setVisible(ids: ReadonlySet<string>): void
  select(id: string | null): void
  focus(target: { projectId: string } | { dong: string } | 'home'): void
  setPadding(padding: { top: number; right: number; bottom: number; left: number }): void
  setView(view: 'top' | 'tilt'): void
  zoomBy(delta: 1 | -1): void
  destroy(): void
}
