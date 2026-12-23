/** 지도 색 (docs/DESIGN.md 9절 「지도 색」). 낮 화면 하나만 있다. */
export const PALETTE = {
  ground: '#e9edf3', wood: '#c3d6c8', park: '#cfe0d2', pitch: '#cfe0d2', grass: '#dbe7dc', water: '#a9c9e6',
  motorway: '#f0d48a', motorwayEdge: '#cfae5a', major: '#ffffff', majorEdge: '#bcc5d3', minor: '#ffffff', minorEdge: '#bcc5d3', foot: '#a4afc1', steps: '#6f7b8f', rail: '#9aa5b5',
  // 가까이서는 단계 색이 돋보이게 밝고 맑게, 멀리서는 땅과 구별되게 한 단계 진하게.
  roofLow: '#e4eaf5', roofMid: '#d8e1f1', roofHigh: '#ccd7ed', roofTop: '#bfcce8', shadow: '#4d5a70', shadowOpacity: 0.2,
  farLow: '#bcc7da', farMid: '#b1bdd3', farHigh: '#a5b2cb', farTop: '#97a6c2',
  text: '#2a3550', textSoft: '#55627a', halo: '#ffffff', veil: '#dfe5ee', veilOpacity: 0.72, gu: '#6f7b8f', city: '#17305c',
  hillShadow: '#5b6a86', hillLight: '#ffffff', light: '#ffffff', lightIntensity: 0.26,
} as const

/** 큰 단계 색 (DESIGN 4.2). src/styles/tokens.css 의 --phase-* 와 같은 값이다. */
export const PHASE_COLORS = {
  plan: '#7fa3d6',
  zone: '#3572bd',
  body: '#1f448f',
  approval: '#0d7a78',
  works: '#c9911a',
  done: '#66758a',
  unknown: '#aab3c0',
  halted: '#a3312a',
} as const
