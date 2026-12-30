// Deterministic seeded noise, heightmap, and biome classification
export const WORLD_SIZE = 720
export const HALF_WORLD = WORLD_SIZE / 2
export const WATER_LEVEL = 0
export const TERRAIN_SEGMENTS = 180

function hash2(ix, iz) {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + 1442695041
  n = (n ^ (n >>> 13)) >>> 0
  n = Math.imul(n, 1274126177) >>> 0
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295
}

function fade(t) {
  return t * t * t * (t * (t * 6 - 15) + 10)
}

function lerp(a, b, t) {
  return a + (b - a) * t
}

export function noise2D(x, z) {
  const ix = Math.floor(x)
  const iz = Math.floor(z)
  const fx = fade(x - ix)
  const fz = fade(z - iz)

  const a = hash2(ix, iz)
  const b = hash2(ix + 1, iz)
  const c = hash2(ix, iz + 1)
  const d = hash2(ix + 1, iz + 1)

  return lerp(lerp(a, b, fx), lerp(c, d, fx), fz) * 2 - 1
}

export function fbm(x, z, octaves = 5) {
  let val = 0
  let amp = 0.5
  let freq = 1
  let norm = 0
  for (let i = 0; i < octaves; i++) {
    val += noise2D(x * freq, z * freq) * amp
    norm += amp
    amp *= 0.5
    freq *= 2.02
  }
  return val / norm
}

export function seededRandom(seed) {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967295
  }
}

export function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

/**
 * Single source of truth for terrain elevation at any world (x, z).
 * Guarantees player, trees, ruins, crystals, beacons, and enemies ground accurately.
 */
export function getTerrainHeight(x, z) {
  const r = Math.hypot(x, z)

  // Island falloff so edges sink naturally into deep ocean
  const islandMask = 1 - smoothstep(HALF_WORLD * 0.62, HALF_WORLD * 0.96, r)

  const base = fbm(x * 0.0045 + 11.3, z * 0.0045 - 7.1, 5)
  const detail = fbm(x * 0.018 - 3.7, z * 0.018 + 21.4, 3) * 0.22
  const ridgeRaw = 1 - Math.abs(fbm(x * 0.007 + 40.2, z * 0.007 + 15.8, 4))
  const ridges = Math.pow(ridgeRaw, 2.2) * 0.65

  let h = (base * 22 + detail * 12 + ridges * 28 + 9.5) * islandMask - (1 - islandMask) * 14

  // Flatten starting Haven Outpost plateau near (0, 0)
  const havenBlend = 1 - smoothstep(18, 42, r)
  h = lerp(h, 6.2, havenBlend)

  return h
}

export function getMoisture(x, z) {
  return fbm(x * 0.004 - 52.1, z * 0.004 + 19.7, 3) * 0.5 + 0.5
}

export const BIOMES = {
  OCEAN: { id: 'ocean', name: 'Deep Ocean', color: [0.06, 0.19, 0.34] },
  BEACH: { id: 'beach', name: 'Sunlit Coast', color: [0.84, 0.76, 0.53] },
  PLAINS: { id: 'plains', name: 'Emerald Plains', color: [0.27, 0.58, 0.28] },
  FOREST: { id: 'forest', name: 'Whispering Forest', color: [0.14, 0.40, 0.22] },
  DESERT: { id: 'desert', name: 'Amber Canyon', color: [0.76, 0.55, 0.31] },
  HIGHLAND: { id: 'highland', name: 'Granite Highlands', color: [0.44, 0.45, 0.48] },
  SNOW: { id: 'snow', name: 'Alpine Peaks', color: [0.91, 0.94, 0.98] },
}

export function getBiome(x, z, h = getTerrainHeight(x, z)) {
  if (h < WATER_LEVEL - 0.5) return BIOMES.OCEAN
  if (h < WATER_LEVEL + 2.2) return BIOMES.BEACH
  if (h > 31) return BIOMES.SNOW
  if (h > 22) return BIOMES.HIGHLAND

  const m = getMoisture(x, z)
  if (m < 0.38 && h < 20) return BIOMES.DESERT
  if (m > 0.56) return BIOMES.FOREST
  return BIOMES.PLAINS
}

export function getBiomeColorRGB(x, z, h = getTerrainHeight(x, z)) {
  const b = getBiome(x, z, h)
  const tint = fbm(x * 0.04, z * 0.04, 2) * 0.06
  return [
    Math.max(0, Math.min(1, b.color[0] + tint)),
    Math.max(0, Math.min(1, b.color[1] + tint)),
    Math.max(0, Math.min(1, b.color[2] + tint * 0.5)),
  ]
}
