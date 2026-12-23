import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: './',
  // 여러 쪽 앱으로 둔다. 없는 파일(건물 타일 등)은 index.html 로 대신하지 않고 404 로 답한다.
  appType: 'mpa',
  plugins: [react()],
  build: { chunkSizeWarningLimit: 1300, target: 'es2022' },
  optimizeDeps: { exclude: ['maplibre-gl'] },
  test: { environment: 'node', include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'] },
})
