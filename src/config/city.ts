export type LngLat = [number, number]

export const CITY_BOUNDS = [127.02, 37.33, 127.2, 37.482] as const
export const CITY_CENTER: LngLat = [127.1267, 37.4199]

export const inCityBounds = ([x, y]: LngLat) => x >= CITY_BOUNDS[0] && y >= CITY_BOUNDS[1] && x <= CITY_BOUNDS[2] && y <= CITY_BOUNDS[3]
