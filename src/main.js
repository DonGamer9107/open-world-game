import './styles.css'
import * as THREE from 'three'
import { AudioEngine } from './audio.js'
import { createBeacons, createCrystals, createPlayerAvatar, createSentinels, createVfxPool } from './entities.js'
import { HALF_WORLD, WATER_LEVEL, WORLD_SIZE, getBiome, getBiomeColorRGB, getTerrainHeight } from './noise.js'
import { clearSave, createDefaultSave, loadSave, writeSave } from './save.js'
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

let collectedSet = new Set(save.collectedCrystals)
let ignitedSet = new Set(save.ignitedBeacons)
let defeatedSet = new Set(save.defeatedSentinels)

let crystals = createCrystals(scene, collectedSet)
let beacons = createBeacons(scene, ignitedSet, world.solidColliders)
let sentinels = createSentinels(scene, defeatedSet)

// ===== GAME STATE =====
let mode = 'title' // 'title' | 'playing' | 'paused' | 'ended'
let timeOfDay = save.timeOfDay
let timeSpeed = 0.0045 // Full day/night cycle ~3.7 minutes
let quality = save.quality
let cameraMode = save.cameraMode // 'third' | 'first'
let cameraDist = 11.5
let yaw = save.yaw
let pitch = 0.24

const player = {
  x: save.playerX,
  y: Math.max(WATER_LEVEL + 0.5, getTerrainHeight(save.playerX, save.playerZ)),
  z: save.playerZ,
  vy: 0,
  grounded: true,
  coyoteTimer: 0,
  jumpBuffer: 0,
  health: save.health,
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
const endOverlay = el('end-overlay')
const hud = el('hud')
const touchControls = el('touch-controls')
const interactPrompt = el('interact-prompt')
const toastContainer = el('toast-container')
const selectQuality = el('select-quality')
const rangeVolume = el('range-volume')
selectQuality.value = quality
rangeVolume.value = String(save.volume)

function showToast(msg, tone = 'cyan') {
  const div = document.createElement('div')
  div.className = `toast ${tone}`
  div.textContent = msg
  toastContainer.appendChild(div)
  setTimeout(() => {
    div.remove()
  }, 2600)
}

function updateTitleMeta() {
  const hasProgress = collectedSet.size > 0 || ignitedSet.size > 0 || player.score > 0
  el('title-meta').textContent = hasProgress
    ? `Saved Progress: ${collectedSet.size}/24 Crystals · ${ignitedSet.size}/4 Beacons · Best Score ${player.bestScore}`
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
  endOverlay.classList.toggle('hidden', mode !== 'ended')
  hud.classList.toggle('hidden', mode === 'title')
  touchControls.classList.toggle('hidden', mode !== 'playing')
  if (mode !== 'playing') keys.clear()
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

  player.x = 0
  player.z = 14
  player.y = getTerrainHeight(0, 14)
  player.vy = 0
  player.health = 100
  player.stamina = 100
  player.score = 0
  player.combo = 0
  player.bestScore = prevBest
  yaw = 0
  pitch = 0.24
  timeOfDay = 0.28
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

  // Crystals
  mmCtx.fillStyle = '#38f2ff'
  for (const c of crystals) {
    if (c.collected) continue
    const p = toMap(c.x, c.z)
    mmCtx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3)
  }

  // Sentinels
  mmCtx.fillStyle = '#fb7185'
  for (const s of sentinels) {
    if (s.defeated) continue
    const p = toMap(s.x, s.z)
    mmCtx.fillRect(p.x - 2, p.y - 2, 4, 4)
  }

  // Beacons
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

  // Player arrow
  const pp = toMap(player.x, player.z)
  mmCtx.save()
  mmCtx.translate(pp.x, pp.y)
  mmCtx.rotate(-yaw)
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
    else if (mode === 'paused') setMode('playing')
    return
  }
  if (mode !== 'playing') return
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault()

  keys.add(e.code)
  audio.unlock()

  if (e.code === 'Space') player.jumpBuffer = 0.14
  if (e.code === 'KeyV') {
    cameraMode = cameraMode === 'third' ? 'first' : 'third'
    showToast(`Camera: ${cameraMode === 'first' ? 'First-Person' : 'Third-Person'}`)
  }
  if (e.code === 'KeyT') cycleTimeOfDay()
  if (e.code === 'KeyM') {
    audio.setMuted(!audio.muted)
    showToast(audio.muted ? 'Audio Muted' : 'Audio On')
  }
  if (e.code === 'KeyF') triggerPulseAttack()
  if (e.code === 'KeyE') tryIgniteBeacon()
  if (e.code === 'KeyR') respawnHaven()
})

window.addEventListener('keyup', (e) => {
  keys.delete(e.code)
})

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
  pitch = Math.max(-0.28, Math.min(0.95, pitch + dy * 0.0045))
})

window.addEventListener('pointerup', () => {
  dragging = false
})

canvas.addEventListener(
  'wheel',
  (e) => {
    if (mode !== 'playing') return
    cameraDist = Math.max(5.5, Math.min(22, cameraDist + e.deltaY * 0.01))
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
    if (code === 'Space') player.jumpBuffer = 0.14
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
  tryIgniteBeacon()
})

// UI Buttons
el('btn-play').addEventListener('click', () => {
  audio.unlock()
  setMode('playing')
  showToast('Welcome to Aetheris! Collect crystals & ignite 4 beacons.', 'gold')
})
el('btn-new-game').addEventListener('click', () => {
  audio.unlock()
  resetWorldRun(true)
  setMode('playing')
  showToast('New expedition started at Haven Outpost!', 'cyan')
})
el('btn-resume').addEventListener('click', () => setMode('playing'))
el('btn-pause').addEventListener('click', () => setMode(mode === 'paused' ? 'playing' : 'paused'))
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

function respawnHaven() {
  player.x = 0
  player.z = 14
  player.y = getTerrainHeight(0, 14)
  player.vy = 0
  player.health = 100
  showToast('Returned to Haven Outpost', 'cyan')
}

// ===== GAMEPLAY ACTIONS =====
function triggerPulseAttack() {
  if (player.pulseCooldown > 0) return
  player.pulseCooldown = 0.55
  vfx.spawnPulse(player.x, player.y, player.z)
  audio.playPulse()

  let hits = 0
  for (const s of sentinels) {
    if (s.defeated) continue
    const dist = Math.hypot(s.x - player.x, s.z - player.z)
    if (dist < 11.5) {
      hits++
      s.hp -= 1
      s.hitFlash = 0.25
      const nx = (s.x - player.x) / Math.max(0.1, dist)
      const nz = (s.z - player.z) / Math.max(0.1, dist)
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
  if (hits === 0 && player.stamina >= 10) {
    player.stamina = Math.max(0, player.stamina - 8)
  }
}

function tryIgniteBeacon() {
  for (const b of beacons) {
    if (b.ignited) continue
    if (Math.hypot(b.x - player.x, b.z - player.z) < 8.5) {
      b.ignited = true
      b.beam.visible = true
      b.orb.material.emissive.setHex(0xfbbf24)
      b.orb.material.emissiveIntensity = 2.6
      ignitedSet.add(b.id)
      player.score += 250
      player.health = Math.min(100, player.health + 35)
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
        el('end-desc').textContent = `You conquered Aetheris with ${collectedSet.size}/24 crystals, ${defeatedSet.size}/10 sentinels defeated, and ${player.score} points!`
        setMode('ended')
      }
      return
    }
  }
}

// ===== SIMULATION LOOP =====
const clock = new THREE.Clock()
let autosaveTimer = 0
let hudTimer = 0
const playerVec = new THREE.Vector3()

function updateSimulation(dt, elapsed) {
  // Advance time of day smoothly
  timeOfDay = (timeOfDay + dt * timeSpeed) % 1

  // Cooldowns
  if (player.pulseCooldown > 0) player.pulseCooldown -= dt
  if (player.hurtCooldown > 0) player.hurtCooldown -= dt
  if (player.comboTimer > 0) {
    player.comboTimer -= dt
    if (player.comboTimer <= 0) player.combo = 0
  }

  // Movement vector relative to camera yaw
  const fwd = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0)
  const right = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0)
  const moving = fwd !== 0 || right !== 0
  const wantSprint = keys.has('ShiftLeft') || keys.has('ShiftRight')
  const sprinting = moving && wantSprint && player.stamina > 2

  if (sprinting) player.stamina = Math.max(0, player.stamina - 22 * dt)
  else player.stamina = Math.min(100, player.stamina + 16 * dt)

  const speed = sprinting ? 21 : 12.5
  let mx = 0
  let mz = 0
  if (moving) {
    const len = Math.hypot(fwd, right)
    const nf = fwd / len
    const nr = right / len
    const sinY = Math.sin(yaw)
    const cosY = Math.cos(yaw)
    mx = (-sinY * nf + cosY * nr) * speed
    mz = (-cosY * nf - sinY * nr) * speed
    const targetYaw = Math.atan2(mx, mz)
    let diff = targetYaw - player.facingYaw
    while (diff > Math.PI) diff -= Math.PI * 2
    while (diff < -Math.PI) diff += Math.PI * 2
    player.facingYaw += diff * Math.min(1, dt * 12)
  }

  player.x += mx * dt
  player.z += mz * dt

  // Soft island boundary
  const bound = HALF_WORLD * 0.9
  player.x = Math.max(-bound, Math.min(bound, player.x))
  player.z = Math.max(-bound, Math.min(bound, player.z))

  // Resolve simple circle collisions (trees, boulders, cottages, beacons)
  const pr = 0.72
  for (let i = 0; i < world.solidColliders.length; i++) {
    const c = world.solidColliders[i]
    const dx = player.x - c.x
    const dz = player.z - c.z
    const distSq = dx * dx + dz * dz
    const minDist = c.r + pr
    if (distSq < minDist * minDist && distSq > 0.0001) {
      const dist = Math.sqrt(distSq)
      const push = minDist - dist
      player.x += (dx / dist) * push
      player.z += (dz / dist) * push
    }
  }

  // Grounding, coyote time & jump buffer
  const groundH = Math.max(WATER_LEVEL - 0.8, getTerrainHeight(player.x, player.z))
  if (player.grounded) player.coyoteTimer = 0.14
  else player.coyoteTimer -= dt
  if (player.jumpBuffer > 0) player.jumpBuffer -= dt

  if (player.jumpBuffer > 0 && player.coyoteTimer > 0) {
    player.vy = 14.5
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

  // Footsteps
  if (moving && player.grounded) {
    player.stepTimer -= dt
    if (player.stepTimer <= 0) {
      audio.playStep(sprinting)
      player.stepTimer = sprinting ? 0.28 : 0.42
    }
  }

  // Update avatar transform & animation
  avatar.root.position.set(player.x, player.y, player.z)
  avatar.root.rotation.y = player.facingYaw
  avatar.root.visible = cameraMode === 'third'
  avatar.animate(moving ? (sprinting ? 1 : 0.65) : 0, elapsed, player.grounded)

  // Update crystals & magnetic collection
  for (const c of crystals) {
    if (c.collected) continue
    c.core.rotation.y = elapsed * 1.9 + c.phase
    c.ring.rotation.z = elapsed * 1.4
    c.group.position.y = c.baseY + Math.sin(elapsed * 2.4 + c.phase) * 0.45

    const dist = Math.hypot(c.x - player.x, c.z - player.z)
    if (dist < 6.5) {
      const pull = (1 - dist / 6.5) * 14 * dt
      c.group.position.x += (player.x - c.group.position.x) * Math.min(1, pull)
      c.group.position.z += (player.z - c.group.position.z) * Math.min(1, pull)
    }
    if (dist < 2.2) {
      c.collected = true
      c.group.visible = false
      collectedSet.add(c.id)
      player.combo += 1
      player.comboTimer = 5.0
      const pts = 100 + Math.min(100, (player.combo - 1) * 20)
      player.score += pts
      player.health = Math.min(100, player.health + 8)
      audio.playCrystal(player.combo)
      vfx.spawnBurst(c.x, c.baseY, c.z, 0x38f2ff, 14)
      showToast(`Aether Crystal ${collectedSet.size}/24 (+${pts})`, 'cyan')
      persist()
    }
  }

  // Update beacons & check interact prompt
  let nearBeacon = null
  for (const b of beacons) {
    b.orb.rotation.y = elapsed * (b.ignited ? 2.4 : 0.7)
    b.orb.position.y = 12.6 + Math.sin(elapsed * 2.2) * 0.35
    if (!b.ignited && Math.hypot(b.x - player.x, b.z - player.z) < 8.5) {
      nearBeacon = b
    }
  }
  if (nearBeacon) {
    interactPrompt.textContent = `Press [E] to Ignite ${nearBeacon.name}`
    interactPrompt.classList.remove('hidden')
  } else {
    interactPrompt.classList.add('hidden')
  }

  // Update sentinels AI
  for (const s of sentinels) {
    if (s.defeated) continue
    s.ring.rotation.z = elapsed * 2.5
    if (s.hitFlash > 0) {
      s.hitFlash -= dt
      s.eyeMat.color.setHex(0xffffff)
    }
    if (s.attackCooldown > 0) s.attackCooldown -= dt

    const distToPlayer = Math.hypot(player.x - s.x, player.z - s.z)
    if (distToPlayer < 26) {
      // Alert / chase
      if (s.hitFlash <= 0) s.eyeMat.color.setHex(0xff2e55)
      const dx = (player.x - s.x) / Math.max(0.1, distToPlayer)
      const dz = (player.z - s.z) / Math.max(0.1, distToPlayer)
      const chaseSpeed = distToPlayer < 8 ? 11.5 : 7.8
      s.vx += (dx * chaseSpeed - s.vx) * Math.min(1, dt * 4)
      s.vz += (dz * chaseSpeed - s.vz) * Math.min(1, dt * 4)
      s.group.lookAt(player.x, s.y, player.z)

      if (distToPlayer < 2.2 && s.attackCooldown <= 0 && player.hurtCooldown <= 0) {
        s.attackCooldown = 1.25
        player.hurtCooldown = 0.8
        player.health = Math.max(0, player.health - 15)
        audio.playPlayerHurt()
        vfx.spawnBurst(player.x, player.y + 1.5, player.z, 0xf43f5e, 10)
        showToast('Hit by Sentinel! -15 HP (Press F to blast)', 'danger')
        if (player.health <= 0) {
          el('end-badge').textContent = 'Explorer Down'
          el('end-title').textContent = 'Defeated'
          el('end-desc').textContent = `Score: ${player.score} · Crystals: ${collectedSet.size}/24 · Beacons: ${ignitedSet.size}/4`
          setMode('ended')
          return
        }
      }
    } else {
      // Calm patrol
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

  // Update camera
  if (cameraMode === 'first') {
    camera.position.set(player.x, player.y + 2.45, player.z)
    const lookX = player.x - Math.sin(yaw) * Math.cos(pitch) * 10
    const lookY = player.y + 2.45 - Math.sin(pitch) * 10
    const lookZ = player.z - Math.cos(yaw) * Math.cos(pitch) * 10
    camera.lookAt(lookX, lookY, lookZ)
  } else {
    const cx = player.x + Math.sin(yaw) * Math.cos(pitch) * cameraDist
    const cz = player.z + Math.cos(yaw) * Math.cos(pitch) * cameraDist
    const minCamY = getTerrainHeight(cx, cz) + 2.0
    const cy = Math.max(minCamY, player.y + 2.8 + Math.sin(pitch) * cameraDist)
    camera.position.lerp(new THREE.Vector3(cx, cy, cz), Math.min(1, dt * 12))
    camera.lookAt(player.x, player.y + 2.1, player.z)
  }

  vfx.update(dt)

  // Periodic HUD & autosave
  hudTimer += dt
  if (hudTimer >= 0.08) {
    hudTimer = 0
    el('hud-hp-val').textContent = Math.round(player.health)
    el('hud-hp-bar').style.width = `${player.health}%`
    el('hud-stamina-val').textContent = Math.round(player.stamina)
    el('hud-stamina-bar').style.width = `${player.stamina}%`
    el('hud-crystals').textContent = `${collectedSet.size}/24`
    el('hud-beacons').textContent = `${ignitedSet.size}/4`
    el('hud-score').textContent = player.score
    const biome = getBiome(player.x, player.z)
    el('hud-biome').textContent = biome.name

    const nextBeacon = beacons.find((b) => !b.ignited)
    el('hud-objective').textContent = nextBeacon
      ? `Next: ${nextBeacon.name} (${Math.round(Math.hypot(nextBeacon.x - player.x, nextBeacon.z - player.z))}m)`
      : 'All Beacons Ignited — Free Roam!'

    renderMinimap()
  }

  autosaveTimer += dt
  if (autosaveTimer >= 8) {
    autosaveTimer = 0
    persist()
  }
}

function animate() {
  requestAnimationFrame(animate)
  const dt = Math.min(0.05, clock.getDelta())
  const elapsed = clock.elapsedTime

  if (mode === 'playing') {
    updateSimulation(dt, elapsed)
  } else if (mode === 'title') {
    // Scenic rotating flyover around Haven Outpost on title screen
    timeOfDay = (timeOfDay + dt * 0.008) % 1
    const ang = elapsed * 0.14
    camera.position.set(Math.sin(ang) * 48, 24 + Math.sin(elapsed * 0.3) * 3, Math.cos(ang) * 48)
    camera.lookAt(0, 8, 0)
    vfx.update(dt)
  }

  playerVec.set(player.x, player.y, player.z)
  world.updateAtmosphere(timeOfDay, elapsed, playerVec)
  renderer.render(scene, camera)
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(window.innerWidth, window.innerHeight)
})

animate()
