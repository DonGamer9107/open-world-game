// Versioned localStorage save system with safe validation & defaults
const SAVE_KEY = 'open_world_aetheris_v1'
const SCHEMA_VERSION = 1

export function createDefaultSave() {
  return {
    schemaVersion: SCHEMA_VERSION,
    playerX: 0,
    playerZ: 14,
    yaw: 0,
    health: 100,
    score: 0,
    bestScore: 0,
    collectedCrystals: [],
    ignitedBeacons: [],
    defeatedSentinels: [],
    timeOfDay: 0.28, // Golden morning
    quality: 'high',
    cameraMode: 'third',
    muted: false,
    volume: 0.65,
    victoryShown: false,
    weather: 'clear',
    bossDefeated: false,
    upgrades: { pulse: 0, boots: 0, shield: 0, turbo: 0 },
    savedAt: Date.now(),
  }
}

export function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    if (!raw) return createDefaultSave()
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return createDefaultSave()
    const base = createDefaultSave()
    return {
      schemaVersion: SCHEMA_VERSION,
      playerX: Number.isFinite(parsed.playerX) ? Math.max(-340, Math.min(340, parsed.playerX)) : base.playerX,
      playerZ: Number.isFinite(parsed.playerZ) ? Math.max(-340, Math.min(340, parsed.playerZ)) : base.playerZ,
      yaw: Number.isFinite(parsed.yaw) ? parsed.yaw : base.yaw,
      health: Number.isFinite(parsed.health) ? Math.max(10, Math.min(100, parsed.health)) : 100,
      score: Number.isFinite(parsed.score) ? Math.max(0, Math.floor(parsed.score)) : 0,
      bestScore: Number.isFinite(parsed.bestScore) ? Math.max(0, Math.floor(parsed.bestScore)) : 0,
      collectedCrystals: Array.isArray(parsed.collectedCrystals) ? parsed.collectedCrystals.filter((x) => typeof x === 'string') : [],
      ignitedBeacons: Array.isArray(parsed.ignitedBeacons) ? parsed.ignitedBeacons.filter((x) => typeof x === 'string') : [],
      defeatedSentinels: Array.isArray(parsed.defeatedSentinels) ? parsed.defeatedSentinels.filter((x) => typeof x === 'string') : [],
      timeOfDay: Number.isFinite(parsed.timeOfDay) ? ((parsed.timeOfDay % 1) + 1) % 1 : base.timeOfDay,
      quality: parsed.quality === 'low' || parsed.quality === 'medium' || parsed.quality === 'high' ? parsed.quality : 'high',
      cameraMode: parsed.cameraMode === 'first' ? 'first' : 'third',
      muted: Boolean(parsed.muted),
      volume: Number.isFinite(parsed.volume) ? Math.max(0, Math.min(1, parsed.volume)) : 0.65,
      victoryShown: Boolean(parsed.victoryShown),
      weather: parsed.weather === 'storm' || parsed.weather === 'golden' || parsed.weather === 'mist' ? parsed.weather : 'clear',
      bossDefeated: Boolean(parsed.bossDefeated),
      upgrades: {
        pulse: Number.isFinite(parsed.upgrades?.pulse) ? Math.max(0, Math.min(3, parsed.upgrades.pulse)) : 0,
        boots: Number.isFinite(parsed.upgrades?.boots) ? Math.max(0, Math.min(3, parsed.upgrades.boots)) : 0,
        shield: Number.isFinite(parsed.upgrades?.shield) ? Math.max(0, Math.min(3, parsed.upgrades.shield)) : 0,
        turbo: Number.isFinite(parsed.upgrades?.turbo) ? Math.max(0, Math.min(3, parsed.upgrades.turbo)) : 0,
      },
      savedAt: Number.isFinite(parsed.savedAt) ? parsed.savedAt : Date.now(),
    }
  } catch {
    return createDefaultSave()
  }
}

export function writeSave(data) {
  try {
    const payload = { ...data, schemaVersion: SCHEMA_VERSION, savedAt: Date.now() }
    localStorage.setItem(SAVE_KEY, JSON.stringify(payload))
    return true
  } catch {
    return false
  }
}

export function clearSave() {
  try {
    localStorage.removeItem(SAVE_KEY)
    return true
  } catch {
    return false
  }
}
