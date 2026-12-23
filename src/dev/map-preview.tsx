// 패널 없이 지도·범례·조작 단추만 띄우는 확인용 쪽. `?select=c-27001`, `?type=street-housing`
import { StrictMode, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import 'maplibre-gl/dist/maplibre-gl.css'
import { Legend } from '../components/Legend.tsx'
import { MapControls } from '../components/MapControls.tsx'
import { MapController } from '../map/MapController.ts'
import type { ProjectFile } from '../model/types.ts'
import '../styles/tokens.css'

const load = async (name: string) => {
  const response = await fetch(`${import.meta.env.BASE_URL}data/${name}`)
  if (!response.ok) throw new Error(`${name} ${response.status}`)
  return response.json()
}

function Preview() {
  const container = useRef<HTMLDivElement>(null)
  const map = useRef<MapController>(null)
  const [view, setView] = useState<'top' | 'tilt'>('top')
  const [open, setOpen] = useState(false)

  useEffect(() => {
    let alive = true
    const pick = (id: string | null, move = true) => {
      controller.select(id)
      if (id && move) controller.focus({ projectId: id })
    }
    const controller = new MapController(container.current!, {
      onSelectProject: (id) => pick(id, false),
      onSelectDong: (dong) => controller.focus({ dong }),
      onClear: () => pick(null),
    })
    map.current = controller
    // 화면 검사(계약 06)와 확인용 손잡이. 이 쪽은 배포 빌드에 들어가지 않는다.
    Object.assign(window, { mapController: controller })
    void Promise.all([load('projects.json'), load('project-shapes.geojson'), load('dongs.json')]).then(([file, shapes, dongs]) => {
      if (!alive) return
      controller.setData(file as ProjectFile, shapes, dongs)
      const query = new URLSearchParams(location.search)
      const type = query.get('type')
      if (type) controller.setVisible(new Set((file as ProjectFile).projects.filter((p) => p.type === type).map((p) => p.id)))
      pick(query.get('select'))
    })
    return () => {
      alive = false
      controller.destroy()
    }
  }, [])

  return (
    <main className="base-app">
      <div ref={container} className="base-map" aria-label="성남시 3D 지도" />
      <div style={{ position: 'absolute', left: 12, top: 12 }}><Legend open={open} onToggle={() => setOpen(!open)} /></div>
      <div style={{ position: 'absolute', right: 12, top: 12 }}>
        <MapControls view={view} onView={(v) => { setView(v); map.current?.setView(v) }} onZoom={(d) => map.current?.zoomBy(d)} />
      </div>
      <p className="base-credit">© OpenStreetMap 기여자(ODbL) · Overture Maps Foundation · East Asian Buildings(CC BY 4.0)</p>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(<StrictMode><Preview /></StrictMode>)
