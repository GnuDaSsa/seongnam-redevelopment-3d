import { useEffect, useRef } from 'react'
import { MapController } from './map/MapController.ts'

export default function App() {
  const container = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const controller = new MapController(container.current!)
    return () => controller.destroy()
  }, [])

  return (
    <main className="base-app">
      <div ref={container} className="base-map" aria-label="성남시 3D 지도" />
      <p className="base-credit">© OpenStreetMap 기여자(ODbL) · Overture Maps Foundation · East Asian Buildings(CC BY 4.0)</p>
    </main>
  )
}
