import './styles.css'
import * as THREE from 'three'
import { createLeviathanBoss, createSpeedRings, createVillagers } from './actors.js'
import { AudioEngine } from './audio.js'
import { createBeacons, createCrystals, createPlayerAvatar, createSentinels, createVfxPool } from './entities.js'
import { HALF_WORLD, WATER_LEVEL, WORLD_SIZE, getBiome, getBiomeColorRGB, getTerrainHeight } from './noise.js'
import { clearSave, createDefaultSave, loadSave, writeSave } from './save.js'
import { createRover } from './vehicle.js'
import { buildWorld } from './world.js'

// ===== RENDERER SETUP =====
const canvas = document.getElementById('game-canvas')
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.12

const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.2, 950)

// ===== CORE SYSTEMS =====
const audio = new AudioEngine()
let save = loadSave()
audio.setVolume(save.volume)
audio.setMuted(save.muted)

const world = buildWorld(scene)
const avatar = createPlayerAvatar(scene)
const vfx = createVfxPool(scene)
const rover = createRover(scene, 10, 22)
const villagers = createVillagers(scene)
const boss = createLeviathanBoss(scene)
const speedRings = createSpeedRings(scene)

let collectedSet = new Set(save.collectedCrystals)
let ignitedSet = new Set(save.ignitedBeacons)
let defeatedSet = new Set(save.defeatedSentinels)
if (save.bossDefeated) {
  boss.state.defeated = true
  boss.state.hp = 0
  boss.root.position.y = -28
}

let crystals = createCrystals(scene, collectedSet)
let beacons = createBeacons(scene, ignitedSet, world.solidColliders)
let sentinels = createSentinels(scene, defeatedSet)

// ===== GAME STATE =====
let mode = 'title' // 'title' | 'playing' | 'paused' | 'forge' | 'ended'
let timeOfDay = save.timeOfDay
let weather = save.weather || 'clear'
let timeSpeed = 0.0045
let quality = save.quality
let cameraMode = save.cameraMode
let cameraDist = 11.5
let yaw = save.yaw
let pitch = 0.24
let slowMo = false
let dialogueTimer = 0
let upgrades = { pulse: 0, boots: 0, shield: 0, turbo: 0, ...(save.upgrades || {}) }

const player = {
  x: save.playerX,
  y: Math.max(WATER_LEVEL + 0.5, getTerrainHeight(save.playerX, save.playerZ)),
  z: save.playerZ,
  vy: 0,
  grounded: true,
  coyoteTimer: 0,
  jumpBuffer: 0,
  health: save.health,
  maxHealth: 100 + (upgrades.shield || 0) * 25,
  stamina: 100,
  score: save.score,
  bestScore: save.bestScore,
  combo: 0,
  comboTimer: 0,
  pulseCooldown: 0,
  hurtCooldown: 0,
  stepTimer: 0,
  facingYaw: save.yaw,
}

function applyQuality(q) {
  quality = q
  const dpr = window.devicePixelRatio || 1
  const cap = q === 'low' ? 1 : q === 'medium' ? 1.5 : 2
  renderer.setPixelRatio(Math.min(dpr, cap))
  world.setQuality(q)
  save.quality = q
  persist()
}
applyQuality(quality)

// ===== UI ELEMENTS =====
const el = (id) => document.getElementById(id)
const titleOverlay = el('title-overlay')
const pauseOverlay = el('pause-overlay')
const forgeOverlay = el('forge-overlay')
const endOverlay = el('end-overlay')
const hud = el('hud')
const touchControls = el('touch-controls')
const interactPrompt = el('interact-prompt')
const toastContainer = el('toast-container')
const selectQuality = el('select-quality')
const rangeVolume = el('range-volume')
const bossBar = el('boss-bar')
const bossFill = el('boss-fill')
const speedometer = el('speedometer')
const speedVal = el('speed-val')
const dialogueBox = el('dialogue-box')
selectQuality.value = quality
rangeVolume.value = String(save.volume)

function showToast(msg, tone = 'cyan') {
  const div = document.createElement('div')
  div.className = `toast ${tone}`
  div.textContent = msg
  toastContainer.appendChild(div)
  setTimeout(() => div.remove(), 2700)
}

function showDialogue(speaker, text) {
  el('dialogue-speaker').textContent = speaker
  el('dialogue-text').textContent = text
  dialogueBox.classList.remove('hidden')
  dialogueTimer = 4.6
}

function updateTitleMeta() {
  const hasProgress = collectedSet.size > 0 || ignitedSet.size > 0 || player.score > 0
  el('title-meta').textContent = hasProgress
    ? `Saved: ${collectedSet.size}/24 Crystals · ${ignitedSet.size}/4 Beacons · Best ${player.bestScore}`
    : `Fresh Island · Best Score ${player.bestScore}`
}
updateTitleMeta()

function persist() {
  save.playerX = player.x
  save.playerZ = player.z
  save.yaw = yaw
  save.health = player.health
  save.score = player.score
  if (player.score > player.bestScore) player.bestScore = player.score
  save.bestScore = player.bestScore
  save.collectedCrystals = Array.from(collectedSet)
  save.ignitedBeacons = Array.from(ignitedSet)
  save.defeatedSentinels = Array.from(defeatedSet)
  save.timeOfDay = timeOfDay
  save.weather = weather
  save.bossDefeated = boss.state.defeated
  save.upgrades = { ...upgrades }
  save.quality = quality
  save.cameraMode = cameraMode
  save.muted = audio.muted
  save.volume = audio.volume
  writeSave(save)
}

function setMode(next) {
  mode = next
  titleOverlay.classList.toggle('hidden', mode !== 'title')
  pauseOverlay.classList.toggle('hidden', mode !== 'paused')
  forgeOverlay.classList.toggle('hidden', mode !== 'forge')
  endOverlay.classList.toggle('hidden', mode !== 'ended')
  hud.classList.toggle('hidden', mode === 'title')
  touchControls.classList.toggle('hidden', mode !== 'playing')
  if (mode === 'forge') renderForge()
  if (mode !== 'playing') keys.clear()
}

// ===== FORGE UPGRADES =====
const UPGRADE_DEFS = [
  { key: 'pulse', title: 'Pulse Overcharge', desc: '+1 Damage & +3m blast radius per tier', baseCost: 150 },
  { key: 'boots', title: 'Thruster Boots', desc: '+15% move speed & stronger jump', baseCost: 120 },
  { key: 'shield', title: 'Shield Plating', desc: '+25 Max HP & full heal on purchase', baseCost: 140 },
  { key: 'turbo', title: 'Rover Turbo', desc: '+20% Rover top speed & boost punch', baseCost: 160 },
]

function renderForge() {
  el('forge-credits').textContent = `${player.score} pts`
  const list = el('forge-list')
  list.innerHTML = ''
  UPGRADE_DEFS.forEach((u) => {
    const lvl = upgrades[u.key] || 0
    const maxed = lvl >= 3
    const cost = u.baseCost * (lvl + 1)
    const row = document.createElement('div')
    row.className = 'upgrade-card'
    row.innerHTML = `
      <div class="upgrade-info">
        <b>${u.title} (Lv.${lvl}/3)</b>
        <div>${u.desc}</div>
      </div>
    `
    const btn = document.createElement('button')
    btn.textContent = maxed ? 'MAX' : `${cost} pts`
    btn.disabled = maxed || player.score < cost
    if (!btn.disabled) btn.className = 'primary'
    btn.addEventListener('click', () => {
      if (maxed || player.score < cost) return
      player.score -= cost
      upgrades[u.key] = lvl + 1
      if (u.key === 'shield') {
        player.maxHealth = 100 + upgrades.shield * 25
        player.health = player.maxHealth
      }
      audio.playBeaconIgnite()
      showToast(`${u.title} upgraded to Lv.${upgrades[u.key]}!`, 'gold')
      persist()
      renderForge()
    })
    row.appendChild(btn)
    list.appendChild(row)
  })
}

function resetWorldRun(keepBest = true) {
  const prevBest = keepBest ? player.bestScore : 0
  clearSave()
  save = createDefaultSave()
  save.bestScore = prevBest
  save.quality = quality
  save.volume = audio.volume
  save.muted = audio.muted

  collectedSet = new Set()
  ignitedSet = new Set()
  defeatedSet = new Set()
  upgrades = { pulse: 0, boots: 0, shield: 0, turbo: 0 }
  crystals.forEach((c) => {
    c.collected = false
    c.group.visible = true
  })
  beacons.forEach((b) => {
    b.ignited = false
    b.beam.visible = false
    b.orb.material.emissive.setHex(0x664400)
    b.orb.material.emissiveIntensity = 0.4
  })
  sentinels.forEach((s) => {
    s.defeated = false
    s.hp = s.maxHp
    s.x = s.homeX
    s.z = s.homeZ
    s.vx = 0
    s.vz = 0
    s.group.visible = true
  })
  boss.state.defeated = false
  boss.state.hp = boss.state.maxHp
  boss.root.position.y = WATER_LEVEL - 1

  rover.state.occupied = false
  rover.state.x = 10
  rover.state.z = 22
  rover.state.y = Math.max(WATER_LEVEL + 0.5, getTerrainHeight(10, 22))
  rover.state.speed = 0

  player.x = 0
  player.z = 14
  player.y = getTerrainHeight(0, 14)
  player.vy = 0
  player.maxHealth = 100
  player.health = 100
  player.stamina = 100
  player.score = 0
  player.combo = 0
  player.bestScore = prevBest
  yaw = 0
  pitch = 0.24
  timeOfDay = 0.28
  weather = 'clear'
  persist()
  updateTitleMeta()
}

// ===== PRE-BAKED RADAR MINIMAP =====
const minimapCanvas = el('minimap-canvas')
const mmCtx = minimapCanvas.getContext('2d')
const mmSize = minimapCanvas.width
const terrainMapCanvas = document.createElement('canvas')
terrainMapCanvas.width = mmSize
terrainMapCanvas.height = mmSize
const tCtx = terrainMapCanvas.getContext('2d')

;(function bakeTerrainMap() {
  const img = tCtx.createImageData(mmSize, mmSize)
  for (let py = 0; py < mmSize; py++) {
    for (let px = 0; px < mmSize; px++) {
      const wx = (px / mmSize - 0.5) * WORLD_SIZE
      const wz = (py / mmSize - 0.5) * WORLD_SIZE
      const h = getTerrainHeight(wx, wz)
      const [r, g, b] = getBiomeColorRGB(wx, wz, h)
      const idx = (py * mmSize + px) * 4
      img.data[idx] = Math.round(r * 235)
      img.data[idx + 1] = Math.round(g * 235)
      img.data[idx + 2] = Math.round(b * 235)
      img.data[idx + 3] = 255
    }
  }
  tCtx.putImageData(img, 0, 0)
})()

function renderMinimap() {
  mmCtx.clearRect(0, 0, mmSize, mmSize)
  mmCtx.drawImage(terrainMapCanvas, 0, 0)
  const toMap = (wx, wz) => ({
    x: (wx / WORLD_SIZE + 0.5) * mmSize,
    y: (wz / WORLD_SIZE + 0.5) * mmSize,
  })

  mmCtx.fillStyle = '#38f2ff'
  for (const c of crystals) {
    if (c.collected) continue
    const p = toMap(c.x, c.z)
    mmCtx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3)
  }

  mmCtx.fillStyle = '#fb7185'
  for (const s of sentinels) {
    if (s.defeated) continue
    const p = toMap(s.x, s.z)
    mmCtx.fillRect(p.x - 2, p.y - 2, 4, 4)
  }

  if (!boss.state.defeated) {
    const bp = toMap(boss.state.x, boss.state.z)
    mmCtx.fillStyle = '#ff2e55'
    mmCtx.beginPath()
    mmCtx.arc(bp.x, bp.y, 4.8, 0, Math.PI * 2)
    mmCtx.fill()
  }

  for (const b of beacons) {
    const p = toMap(b.x, b.z)
    mmCtx.fillStyle = b.ignited ? '#34d399' : '#fbbf24'
    mmCtx.beginPath()
    mmCtx.moveTo(p.x, p.y - 5)
    mmCtx.lineTo(p.x + 4.5, p.y + 4)
    mmCtx.lineTo(p.x - 4.5, p.y + 4)
    mmCtx.closePath()
    mmCtx.fill()
  }

  // Rover dot
  const rp = toMap(rover.state.x, rover.state.z)
  mmCtx.fillStyle = '#0ea5e9'
  mmCtx.fillRect(rp.x - 2.5, rp.y - 2.5, 5, 5)

  // Player arrow
  const px = rover.state.occupied ? rover.state.x : player.x
  const pz = rover.state.occupied ? rover.state.z : player.z
  const pp = toMap(px, pz)
  mmCtx.save()
  mmCtx.translate(pp.x, pp.y)
  mmCtx.rotate(rover.state.occupied ? -rover.state.yaw + Math.PI : -yaw)
  mmCtx.fillStyle = '#ffffff'
  mmCtx.beginPath()
  mmCtx.moveTo(0, -6)
  mmCtx.lineTo(4.5, 5)
  mmCtx.lineTo(0, 2.5)
  mmCtx.lineTo(-4.5, 5)
  mmCtx.closePath()
  mmCtx.fill()
  mmCtx.restore()
}

// ===== INPUT HANDLING =====
const keys = new Set()
let dragging = false
let lastMouseX = 0
let lastMouseY = 0

function isTyping(target) {
  return target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')
}

window.addEventListener('keydown', (e) => {
  if (isTyping(e.target)) return
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (mode === 'playing') setMode('paused')
    else if (mode === 'paused' || mode === 'forge') setMode('playing')
    return
  }
  if (e.code === 'KeyU' && (mode === 'playing' || mode === 'forge')) {
    setMode(mode === 'forge' ? 'playing' : 'forge')
    return
  }
  if (mode !== 'playing') return
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault()

  keys.add(e.code)
  audio.unlock()

  if (e.code === 'Space' && !rover.state.occupied) player.jumpBuffer = 0.14
  if (e.code === 'KeyV') {
    cameraMode = cameraMode === 'third' ? 'first' : 'third'
    showToast(`Camera: ${cameraMode === 'first' ? 'First-Person' : 'Third-Person'}`)
  }
  if (e.code === 'KeyT') cycleTimeOfDay()
  if (e.code === 'KeyY') cycleWeather()
  if (e.code === 'KeyZ') {
    slowMo = !slowMo
    showToast(slowMo ? 'Slow-Motion ON' : 'Slow-Motion OFF', 'gold')
  }
  if (e.code === 'KeyM') {
    audio.setMuted(!audio.muted)
    showToast(audio.muted ? 'Audio Muted' : 'Audio On')
  }
  if (e.code === 'KeyF') triggerPulseAttack()
  if (e.code === 'KeyE') handleInteract()
  if (e.code === 'KeyR') respawnHaven()
})

window.addEventListener('keyup', (e) => keys.delete(e.code))
window.addEventListener('blur', () => {
  keys.clear()
  dragging = false
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) keys.clear()
})

canvas.addEventListener('pointerdown', (e) => {
  if (mode !== 'playing') return
  audio.unlock()
  dragging = true
  lastMouseX = e.clientX
  lastMouseY = e.clientY
})
window.addEventListener('pointermove', (e) => {
  if (!dragging || mode !== 'playing') return
  const dx = e.clientX - lastMouseX
  const dy = e.clientY - lastMouseY
  lastMouseX = e.clientX
  lastMouseY = e.clientY
  yaw -= dx * 0.0052
  pitch = Math.max(-0.22, Math.min(0.95, pitch + dy * 0.0045))
})
window.addEventListener('pointerup', () => (dragging = false))
canvas.addEventListener(
  'wheel',
  (e) => {
    if (mode !== 'playing') return
    cameraDist = Math.max(5.5, Math.min(26, cameraDist + e.deltaY * 0.01))
  },
  { passive: true }
)

// Touch buttons
document.querySelectorAll('[data-key]').forEach((btn) => {
  const code = btn.getAttribute('data-key')
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault()
    audio.unlock()
    keys.add(code)
    if (code === 'Space' && !rover.state.occupied) player.jumpBuffer = 0.14
  })
  const release = () => keys.delete(code)
  btn.addEventListener('pointerup', release)
  btn.addEventListener('pointercancel', release)
  btn.addEventListener('pointerleave', release)
})
el('touch-pulse').addEventListener('pointerdown', (e) => {
  e.preventDefault()
  audio.unlock()
  triggerPulseAttack()
})
el('touch-interact').addEventListener('pointerdown', (e) => {
  e.preventDefault()
  audio.unlock()
  handleInteract()
})

// UI Buttons
el('btn-play').addEventListener('click', () => {
  audio.unlock()
  setMode('playing')
  showToast('Welcome to Aetheris! Try the Rover, Forge [U], or the Leviathan!', 'gold')
})
el('btn-new-game').addEventListener('click', () => {
  audio.unlock()
  resetWorldRun(true)
  setMode('playing')
  showToast('New expedition started at Haven Outpost!', 'cyan')
})
el('btn-resume').addEventListener('click', () => setMode('playing'))
el('btn-pause').addEventListener('click', () => setMode(mode === 'paused' ? 'playing' : 'paused'))
el('btn-forge').addEventListener('click', () => setMode(mode === 'forge' ? 'playing' : 'forge'))
el('btn-forge-close').addEventListener('click', () => setMode('playing'))
el('btn-weather').addEventListener('click', cycleWeather)
el('btn-cam').addEventListener('click', () => {
  cameraMode = cameraMode === 'third' ? 'first' : 'third'
  showToast(`Camera: ${cameraMode === 'first' ? 'First-Person' : 'Third-Person'}`)
})
el('btn-time').addEventListener('click', cycleTimeOfDay)
el('btn-cycle-time').addEventListener('click', cycleTimeOfDay)
el('btn-mute').addEventListener('click', () => {
  audio.unlock()
  audio.setMuted(!audio.muted)
  showToast(audio.muted ? 'Audio Muted' : 'Audio On')
})
el('btn-save').addEventListener('click', () => {
  persist()
  showToast('Progress saved locally!', 'gold')
})
el('btn-reset').addEventListener('click', () => {
  resetWorldRun(false)
  setMode('playing')
  showToast('All progress reset.', 'danger')
})
el('btn-respawn').addEventListener('click', () => {
  respawnHaven()
  setMode('playing')
})
el('btn-end-continue').addEventListener('click', () => setMode('playing'))
el('btn-end-restart').addEventListener('click', () => {
  resetWorldRun(true)
  setMode('playing')
})
selectQuality.addEventListener('change', (e) => applyQuality(e.target.value))
rangeVolume.addEventListener('input', (e) => audio.setVolume(parseFloat(e.target.value)))

function cycleTimeOfDay() {
  const stops = [
    { t: 0.27, label: 'Dawn' },
    { t: 0.5, label: 'High Noon' },
    { t: 0.74, label: 'Golden Hour' },
    { t: 0.02, label: 'Starlit Night' },
  ]
  const next = stops.find((s) => s.t > timeOfDay + 0.06) ?? stops[0]
  timeOfDay = next.t
  showToast(`Sky: ${next.label}`, 'gold')
}

function cycleWeather() {
  const order = ['clear', 'golden', 'mist', 'storm']
  const labels = { clear: 'Clear Sky', golden: 'Golden Sunset', mist: 'Coastal Mist', storm: 'Thunderstorm!' }
  weather = order[(order.indexOf(weather) + 1) % order.length]
  showToast(`Weather: ${labels[weather]}`, weather === 'storm' ? 'danger' : 'gold')
  persist()
}

function respawnHaven() {
  rover.state.occupied = false
  player.x = 0
  player.z = 14
  player.y = getTerrainHeight(0, 14)
  player.vy = 0
  player.health = player.maxHealth
  showToast('Returned to Haven Outpost', 'cyan')
}

// ===== INTERACT (E): ROVER, BEACON, VILLAGERS =====
function handleInteract() {
  if (rover.state.occupied) {
    rover.state.occupied = false
    player.x = rover.state.x + Math.cos(rover.state.yaw) * 3.0
    player.z = rover.state.z - Math.sin(rover.state.yaw) * 3.0
    player.y = Math.max(WATER_LEVEL + 0.3, getTerrainHeight(player.x, player.z))
    player.vy = 0
    showToast('Exited Aether Rover', 'cyan')
    return
  }

  // Enter Rover?
  if (Math.hypot(rover.state.x - player.x, rover.state.z - player.z) < 5.5) {
    rover.state.occupied = true
    showToast('Driving Aether Rover! [Shift] Turbo · [E] Exit', 'gold')
    return
  }

  // Ignite Beacon?
  for (const b of beacons) {
    if (!b.ignited && Math.hypot(b.x - player.x, b.z - player.z) < 8.5) {
      b.ignited = true
      b.beam.visible = true
      b.orb.material.emissive.setHex(0xfbbf24)
      b.orb.material.emissiveIntensity = 2.6
      ignitedSet.add(b.id)
      player.score += 250
      player.health = Math.min(player.maxHealth, player.health + 35)
      vfx.spawnBurst(b.x, b.y + 12, b.z, 0xfbbf24, 24)
      audio.playBeaconIgnite()
      showToast(`Ignited ${b.name}! +250`, 'gold')
      persist()
      if (ignitedSet.size === beacons.length && !save.victoryShown) {
        save.victoryShown = true
        persist()
        audio.playVictory()
        el('end-badge').textContent = 'Sky Restored'
        el('end-title').textContent = 'All Beacons Ignited!'
        el('end-desc').textContent = `Crystals: ${collectedSet.size}/24 · Sentinels: ${defeatedSet.size}/10 · Score: ${player.score}`
        setMode('ended')
      }
      return
    }
  }

  // Talk to Villager / Open Forge?
  for (const v of villagers) {
    if (Math.hypot(v.x - player.x, v.z - player.z) < 4.8) {
      if (v.isShop) {
        setMode('forge')
      } else {
        const line = v.lines[v.lineIdx % v.lines.length]
        v.lineIdx++
        showDialogue(`${v.name} · Energy ${v.energy}%`, line)
      }
      return
    }
  }
}

// ===== COMBAT / PULSE ATTACK (F) =====
function triggerPulseAttack() {
  if (player.pulseCooldown > 0) return
  player.pulseCooldown = 0.5
  const ax = rover.state.occupied ? rover.state.x : player.x
  const ay = rover.state.occupied ? rover.state.y : player.y
  const az = rover.state.occupied ? rover.state.z : player.z
  const radius = 12 + upgrades.pulse * 3
  const dmg = 1 + upgrades.pulse

  vfx.spawnPulse(ax, ay, az)
  audio.playPulse()

  for (const s of sentinels) {
    if (s.defeated) continue
    const dist = Math.hypot(s.x - ax, s.z - az)
    if (dist < radius) {
      s.hp -= dmg
      s.hitFlash = 0.25
      const nx = (s.x - ax) / Math.max(0.1, dist)
      const nz = (s.z - az) / Math.max(0.1, dist)
      s.vx = nx * 16
      s.vz = nz * 16
      if (s.hp <= 0) {
        s.defeated = true
        s.group.visible = false
        defeatedSet.add(s.id)
        player.score += 150
        vfx.spawnBurst(s.x, s.y, s.z, 0xfb7185, 16)
        audio.playEnemyDefeat()
        showToast('Sentinel Destroyed! +150', 'gold')
        persist()
      } else {
        audio.playEnemyHit()
        vfx.spawnBurst(s.x, s.y, s.z, 0xfbbf24, 8)
      }
    }
  }

  // Boss damage
  if (!boss.state.defeated && Math.hypot(boss.state.x - ax, boss.state.z - az) < 42 + upgrades.pulse * 6) {
    const bossDmg = 10 + upgrades.pulse * 6
    boss.state.hp = Math.max(0, boss.state.hp - bossDmg)
    boss.state.hitFlash = 0.25
    audio.playEnemyHit()
    vfx.spawnBurst(boss.state.x, 12, boss.state.z, 0x38bdf8, 16)
    if (boss.state.hp <= 0) {
      boss.state.defeated = true
      player.score += 1000
      audio.playVictory()
      vfx.spawnBurst(boss.state.x, 16, boss.state.z, 0xfbbf24, 34)
      showToast('ABYSSAL LEVIATHAN DEFEATED! +1000', 'gold')
      persist()
    }
  }
}

// ===== SIMULATION LOOP =====
const clock = new THREE.Clock()
let autosaveTimer = 0
let hudTimer = 0
const playerVec = new THREE.Vector3()

function updateSimulation(rawDt, elapsed) {
  const dt = rawDt * (slowMo ? 0.42 : 1.0)
  timeOfDay = (timeOfDay + dt * timeSpeed) % 1

  if (dialogueTimer > 0) {
    dialogueTimer -= rawDt
    if (dialogueTimer <= 0) dialogueBox.classList.add('hidden')
  }
  if (player.pulseCooldown > 0) player.pulseCooldown -= rawDt
  if (player.hurtCooldown > 0) player.hurtCooldown -= rawDt
  if (player.comboTimer > 0) {
    player.comboTimer -= dt
    if (player.comboTimer <= 0) player.combo = 0
  }

  const boostMult = 1 + upgrades.boots * 0.15
  const turboMult = 1 + upgrades.turbo * 0.2
  const bound = HALF_WORLD * 0.9

  let activeX = player.x
  let activeY = player.y
  let activeZ = player.z

  if (rover.state.occupied) {
    // ===== ROVER DRIVING PHYSICS WITH SUSPENSION RIG =====
    const rs = rover.state
    const throttle = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0)
    const steerInput = (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) - (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0)
    rs.boosting = (keys.has('ShiftLeft') || keys.has('ShiftRight')) && throttle > 0
    const maxSpd = (rs.boosting ? 46 : 30) * turboMult
    const accel = (rs.boosting ? 40 : 24) * turboMult

    if (throttle !== 0) {
      rs.speed += throttle * accel * dt
    } else {
      rs.speed *= Math.max(0, 1 - dt * 2.8)
    }
    if (keys.has('Space')) rs.speed *= Math.max(0, 1 - dt * 5.2)
    rs.speed = Math.max(-14, Math.min(maxSpd, rs.speed))

    rs.steer += (steerInput - rs.steer) * Math.min(1, dt * 8)
    const turnRate = 1.95 * (rs.speed >= 0 ? 1 : -1) * Math.min(1, Math.abs(rs.speed) / 6)
    rs.yaw += rs.steer * turnRate * dt

    rs.x += Math.sin(rs.yaw) * rs.speed * dt
    rs.z += Math.cos(rs.yaw) * rs.speed * dt
    rs.x = Math.max(-bound, Math.min(bound, rs.x))
    rs.z = Math.max(-bound, Math.min(bound, rs.z))

    const groundH = Math.max(WATER_LEVEL + 0.15, getTerrainHeight(rs.x, rs.z))
    rs.y += (groundH - rs.y) * Math.min(1, dt * 16)

    // Suspension lean & pitch
    const targetRoll = rs.steer * Math.min(1, Math.abs(rs.speed) / 18) * 0.12
    const targetPitch = -throttle * 0.055
    rs.roll += (targetRoll - rs.roll) * Math.min(1, dt * 8)
    rs.pitch += (targetPitch - rs.pitch) * Math.min(1, dt * 8)

    if (rs.boosting && Math.random() < 0.35) {
      vfx.spawnBurst(rs.x - Math.sin(rs.yaw) * 2.8, rs.y + 0.5, rs.z - Math.cos(rs.yaw) * 2.8, 0x38bdf8, 1)
    }

    player.x = rs.x
    player.y = rs.y
    player.z = rs.z
    activeX = rs.x
    activeY = rs.y
    activeZ = rs.z
    avatar.root.visible = false
    speedometer.classList.remove('hidden')
    speedVal.textContent = Math.round(Math.abs(rs.speed) * 3.1)
  } else {
    // ===== ON-FOOT EXPLORER MOVEMENT =====
    speedometer.classList.add('hidden')
    const fwd = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0)
    const right = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0)
    const moving = fwd !== 0 || right !== 0
    const sprinting = moving && (keys.has('ShiftLeft') || keys.has('ShiftRight')) && player.stamina > 2
    if (sprinting) player.stamina = Math.max(0, player.stamina - 22 * dt)
    else player.stamina = Math.min(100, player.stamina + 16 * dt)

    const speed = (sprinting ? 21 : 12.5) * boostMult
    let mx = 0
    let mz = 0
    if (moving) {
      const len = Math.hypot(fwd, right)
      const nf = fwd / len
      const nr = right / len
      mx = (-Math.sin(yaw) * nf + Math.cos(yaw) * nr) * speed
      mz = (-Math.cos(yaw) * nf - Math.sin(yaw) * nr) * speed
      const targetYaw = Math.atan2(mx, mz)
      let diff = targetYaw - player.facingYaw
      while (diff > Math.PI) diff -= Math.PI * 2
      while (diff < -Math.PI) diff += Math.PI * 2
      player.facingYaw += diff * Math.min(1, dt * 12)
    }

    player.x = Math.max(-bound, Math.min(bound, player.x + mx * dt))
    player.z = Math.max(-bound, Math.min(bound, player.z + mz * dt))

    const pr = 0.72
    for (let i = 0; i < world.solidColliders.length; i++) {
      const c = world.solidColliders[i]
      const dx = player.x - c.x
      const dz = player.z - c.z
      const distSq = dx * dx + dz * dz
      const minDist = c.r + pr
      if (distSq < minDist * minDist && distSq > 0.0001) {
        const dist = Math.sqrt(distSq)
        player.x += (dx / dist) * (minDist - dist)
        player.z += (dz / dist) * (minDist - dist)
      }
    }

    const groundH = Math.max(WATER_LEVEL - 0.6, getTerrainHeight(player.x, player.z))
    if (player.grounded) player.coyoteTimer = 0.14
    else player.coyoteTimer -= dt
    if (player.jumpBuffer > 0) player.jumpBuffer -= dt
    if (player.jumpBuffer > 0 && player.coyoteTimer > 0) {
      player.vy = 14.5 * (1 + upgrades.boots * 0.1)
      player.grounded = false
      player.coyoteTimer = 0
      player.jumpBuffer = 0
      audio.playJump()
    }
    const wasGrounded = player.grounded
    player.vy -= 32 * dt
    player.y += player.vy * dt
    if (player.y <= groundH) {
      if (!wasGrounded && player.vy < -6) audio.playLand()
      player.y = groundH
      player.vy = 0
      player.grounded = true
    } else {
      player.grounded = false
    }
    if (moving && player.grounded) {
      player.stepTimer -= dt
      if (player.stepTimer <= 0) {
        audio.playStep(sprinting)
        player.stepTimer = sprinting ? 0.28 : 0.42
      }
    }
    avatar.root.position.set(player.x, player.y, player.z)
    avatar.root.rotation.y = player.facingYaw
    avatar.root.visible = cameraMode === 'third'
    avatar.animate(moving ? (sprinting ? 1 : 0.65) : 0, elapsed, player.grounded)
    activeX = player.x
    activeY = player.y
    activeZ = player.z
  }

  const sunHeight = Math.sin((timeOfDay - 0.25) * Math.PI * 2)
  rover.updateVisuals(dt, sunHeight < 0 || weather === 'storm')

  // AI Villagers patrol
  for (const v of villagers) {
    v.phase += dt * 0.45
    v.x = v.homeX + Math.cos(v.phase) * v.radius * 0.55
    v.z = v.homeZ + Math.sin(v.phase * 0.85) * v.radius * 0.55
    v.y = getTerrainHeight(v.x, v.z)
    v.group.position.set(v.x, v.y, v.z)
    v.group.rotation.y = -v.phase
    v.marker.rotation.y = elapsed * 2.5
  }

  // Crystals magnetic pickup
  for (const c of crystals) {
    if (c.collected) continue
    c.core.rotation.y = elapsed * 1.9 + c.phase
    c.ring.rotation.z = elapsed * 1.4
    c.group.position.y = c.baseY + Math.sin(elapsed * 2.4 + c.phase) * 0.45
    const dist = Math.hypot(c.x - activeX, c.z - activeZ)
    if (dist < (rover.state.occupied ? 8.5 : 6.5)) {
      c.group.position.x += (activeX - c.group.position.x) * Math.min(1, 14 * dt)
      c.group.position.z += (activeZ - c.group.position.z) * Math.min(1, 14 * dt)
    }
    if (dist < (rover.state.occupied ? 3.8 : 2.3)) {
      c.collected = true
      c.group.visible = false
      collectedSet.add(c.id)
      player.combo += 1
      player.comboTimer = 5.0
      const pts = 100 + Math.min(100, (player.combo - 1) * 20)
      player.score += pts
      player.health = Math.min(player.maxHealth, player.health + 8)
      audio.playCrystal(player.combo)
      vfx.spawnBurst(c.x, c.baseY, c.z, 0x38f2ff, 14)
      showToast(`Aether Crystal ${collectedSet.size}/24 (+${pts})`, 'cyan')
      persist()
    }
  }

  // Speed Rings
  for (const r of speedRings) {
    r.mesh.rotation.z = elapsed * 1.2
    if (r.cooldown > 0) r.cooldown -= dt
    if (r.cooldown <= 0 && Math.hypot(activeX - r.x, activeZ - r.z) < 4.8 && Math.abs(activeY + 1.5 - r.y) < 5.5) {
      r.cooldown = 8
      player.score += 120
      if (rover.state.occupied) rover.state.speed += 18
      vfx.spawnBurst(r.x, r.y, r.z, 0x38bdf8, 16)
      audio.playCrystal(5)
      showToast('Sky Ring Boost! +120', 'cyan')
    }
  }

  // Beacons & Contextual Interact Prompt
  let promptMsg = ''
  if (rover.state.occupied) {
    promptMsg = '[E] Exit Rover · [F] Pulse Cannon'
  } else if (Math.hypot(rover.state.x - player.x, rover.state.z - player.z) < 5.5) {
    promptMsg = 'Press [E] to Drive Aether Rover'
  }
  for (const b of beacons) {
    b.orb.rotation.y = elapsed * (b.ignited ? 2.4 : 0.7)
    b.orb.position.y = 12.6 + Math.sin(elapsed * 2.2) * 0.35
    if (!b.ignited && !rover.state.occupied && Math.hypot(b.x - player.x, b.z - player.z) < 8.5) {
      promptMsg = `Press [E] to Ignite ${b.name}`
    }
  }
  if (!promptMsg && !rover.state.occupied) {
    for (const v of villagers) {
      if (Math.hypot(v.x - player.x, v.z - player.z) < 4.8) {
        promptMsg = v.isShop ? `Press [E] to Open ${v.name}` : `Press [E] to Talk to ${v.name}`
        break
      }
    }
  }
  interactPrompt.textContent = promptMsg
  interactPrompt.classList.toggle('hidden', !promptMsg)

  // Sentinels AI
  for (const s of sentinels) {
    if (s.defeated) continue
    s.ring.rotation.z = elapsed * 2.5
    if (s.hitFlash > 0) {
      s.hitFlash -= dt
      s.eyeMat.color.setHex(0xffffff)
    }
    if (s.attackCooldown > 0) s.attackCooldown -= dt
    const distToPlayer = Math.hypot(activeX - s.x, activeZ - s.z)
    if (distToPlayer < 26) {
      if (s.hitFlash <= 0) s.eyeMat.color.setHex(0xff2e55)
      const dx = (activeX - s.x) / Math.max(0.1, distToPlayer)
      const dz = (activeZ - s.z) / Math.max(0.1, distToPlayer)
      const chaseSpeed = distToPlayer < 8 ? 11.5 : 7.8
      s.vx += (dx * chaseSpeed - s.vx) * Math.min(1, dt * 4)
      s.vz += (dz * chaseSpeed - s.vz) * Math.min(1, dt * 4)
      s.group.lookAt(activeX, s.y, activeZ)
      if (distToPlayer < 2.6 && s.attackCooldown <= 0 && player.hurtCooldown <= 0) {
        s.attackCooldown = 1.25
        player.hurtCooldown = 0.85
        player.health = Math.max(0, player.health - (rover.state.occupied ? 8 : 15))
        audio.playPlayerHurt()
        vfx.spawnBurst(activeX, activeY + 1.5, activeZ, 0xf43f5e, 10)
        showToast('Hit by Sentinel! Press [F] to blast!', 'danger')
        if (player.health <= 0) {
          el('end-badge').textContent = 'Explorer Down'
          el('end-title').textContent = 'Defeated'
          el('end-desc').textContent = `Score: ${player.score} · Crystals: ${collectedSet.size}/24 · Beacons: ${ignitedSet.size}/4`
          setMode('ended')
          return
        }
      }
    } else {
      if (s.hitFlash <= 0) s.eyeMat.color.setHex(0xfb7185)
      s.patrolPhase += dt * 0.65
      const tx = s.homeX + Math.cos(s.patrolPhase) * 11
      const tz = s.homeZ + Math.sin(s.patrolPhase * 0.9) * 11
      s.vx += ((tx - s.x) * 1.1 - s.vx) * Math.min(1, dt * 3)
      s.vz += ((tz - s.z) * 1.1 - s.vz) * Math.min(1, dt * 3)
    }
    s.x += s.vx * dt
    s.z += s.vz * dt
    s.y = Math.max(WATER_LEVEL + 2.2, getTerrainHeight(s.x, s.z)) + 2.7 + Math.sin(elapsed * 3.1 + s.patrolPhase) * 0.35
    s.group.position.set(s.x, s.y, s.z)
  }

  // Boss update & UI
  boss.update(dt, elapsed, { x: activeX, y: activeY, z: activeZ })
  const bossDist = Math.hypot(activeX - boss.state.x, activeZ - boss.state.z)
  bossBar.classList.toggle('hidden', boss.state.defeated || bossDist > 125)
  if (!boss.state.defeated && bossDist <= 125) {
    bossFill.style.width = `${(boss.state.hp / boss.state.maxHp) * 100}%`
  }

  // Camera
  if (rover.state.occupied) {
    const chaseDist = 13.5 + Math.abs(rover.state.speed) * 0.08
    const cx = rover.state.x - Math.sin(rover.state.yaw) * chaseDist
    const cz = rover.state.z - Math.cos(rover.state.yaw) * chaseDist
    const cy = Math.max(getTerrainHeight(cx, cz) + 2.5, rover.state.y + 5.6)
    camera.position.lerp(new THREE.Vector3(cx, cy, cz), Math.min(1, dt * 8))
    camera.lookAt(rover.state.x, rover.state.y + 1.9, rover.state.z)
  } else if (cameraMode === 'first') {
    camera.position.set(player.x, player.y + 2.45, player.z)
    camera.lookAt(
      player.x - Math.sin(yaw) * Math.cos(pitch) * 10,
      player.y + 2.45 - Math.sin(pitch) * 10,
      player.z - Math.cos(yaw) * Math.cos(pitch) * 10
    )
  } else {
    const cx = player.x + Math.sin(yaw) * Math.cos(pitch) * cameraDist
    const cz = player.z + Math.cos(yaw) * Math.cos(pitch) * cameraDist
    const cy = Math.max(getTerrainHeight(cx, cz) + 2.0, player.y + 2.8 + Math.sin(pitch) * cameraDist)
    camera.position.lerp(new THREE.Vector3(cx, cy, cz), Math.min(1, dt * 12))
    camera.lookAt(player.x, player.y + 2.1, player.z)
  }

  vfx.update(dt)

  hudTimer += rawDt
  if (hudTimer >= 0.08) {
    hudTimer = 0
    el('hud-hp-val').textContent = `${Math.round(player.health)}/${player.maxHealth}`
    el('hud-hp-bar').style.width = `${(player.health / player.maxHealth) * 100}%`
    el('hud-stamina-val').textContent = Math.round(player.stamina)
    el('hud-stamina-bar').style.width = `${player.stamina}%`
    el('hud-crystals').textContent = `${collectedSet.size}/24`
    el('hud-beacons').textContent = `${ignitedSet.size}/4`
    el('hud-score').textContent = player.score
    el('hud-biome').textContent = getBiome(activeX, activeZ).name
    const nextBeacon = beacons.find((b) => !b.ignited)
    el('hud-objective').textContent = nextBeacon
      ? `Next: ${nextBeacon.name} (${Math.round(Math.hypot(nextBeacon.x - activeX, nextBeacon.z - activeZ))}m)`
      : boss.state.defeated
        ? 'World Restored — Free Roam!'
        : `Boss: Leviathan North Coast (${Math.round(bossDist)}m)`
    renderMinimap()
  }

  autosaveTimer += rawDt
  if (autosaveTimer >= 8) {
    autosaveTimer = 0
    persist()
  }
}

function animate() {
  requestAnimationFrame(animate)
  const rawDt = Math.min(0.05, clock.getDelta())
  const elapsed = clock.elapsedTime

  if (mode === 'playing') {
    updateSimulation(rawDt, elapsed)
  } else if (mode === 'title') {
    timeOfDay = (timeOfDay + rawDt * 0.008) % 1
    const ang = elapsed * 0.14
    camera.position.set(Math.sin(ang) * 48, 24 + Math.sin(elapsed * 0.3) * 3, Math.cos(ang) * 48)
    camera.lookAt(0, 8, 0)
    vfx.update(rawDt)
  }

  playerVec.set(player.x, player.y, player.z)
  world.updateAtmosphere(timeOfDay, elapsed, playerVec, weather)
  renderer.render(scene, camera)
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(window.innerWidth, window.innerHeight)
})

animate()
