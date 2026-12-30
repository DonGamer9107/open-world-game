import * as THREE from 'three'
import { WATER_LEVEL, getBiome, getTerrainHeight, seededRandom } from './noise.js'

/**
 * Creates the stylized Explorer avatar with articulated limbs and ground shadow disc.
 */
export function createPlayerAvatar(scene) {
  const root = new THREE.Group()

  const suitMat = new THREE.MeshStandardMaterial({ color: 0x22d3ee, roughness: 0.45, metalness: 0.2 })
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, metalness: 0.25 })
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe6c3a5, roughness: 0.7 })
  const visorMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.85, roughness: 0.15, metalness: 0.8 })
  const capeMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.8, side: THREE.DoubleSide })

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.15, 0.52), suitMat)
  torso.position.y = 1.55
  torso.castShadow = true
  root.add(torso)

  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.78, 0.34), darkMat)
  pack.position.set(0, 1.62, -0.38)
  pack.castShadow = true
  root.add(pack)

  const packCore = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18, 0),
    new THREE.MeshBasicMaterial({ color: 0x67e8f9 })
  )
  packCore.position.set(0, 1.62, -0.58)
  root.add(packCore)

  const cape = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 1.0), capeMat)
  cape.position.set(0, 1.4, -0.56)
  cape.rotation.x = 0.22
  root.add(cape)

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.62), skinMat)
  head.position.y = 2.45
  head.castShadow = true
  root.add(head)

  const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.32, 0.68), darkMat)
  helmet.position.y = 2.66
  helmet.castShadow = true
  root.add(helmet)

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.22, 0.12), visorMat)
  visor.position.set(0, 2.46, 0.31)
  root.add(visor)

  const armGeo = new THREE.BoxGeometry(0.28, 0.92, 0.28)
  const leftArm = new THREE.Mesh(armGeo, suitMat)
  leftArm.position.set(-0.66, 1.52, 0)
  leftArm.castShadow = true
  const rightArm = new THREE.Mesh(armGeo, suitMat)
  rightArm.position.set(0.66, 1.52, 0)
  rightArm.castShadow = true
  root.add(leftArm, rightArm)

  const legGeo = new THREE.BoxGeometry(0.32, 0.96, 0.32)
  const leftLeg = new THREE.Mesh(legGeo, darkMat)
  leftLeg.position.set(-0.24, 0.48, 0)
  leftLeg.castShadow = true
  const rightLeg = new THREE.Mesh(legGeo, darkMat)
  rightLeg.position.set(0.24, 0.48, 0)
  rightLeg.castShadow = true
  root.add(leftLeg, rightLeg)

  // Contact shadow disc
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.68, 16),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false })
  )
  shadowDisc.rotation.x = -Math.PI / 2
  shadowDisc.position.y = 0.06
  root.add(shadowDisc)

  scene.add(root)

  function animate(speedNorm, elapsed, grounded) {
    const swing = grounded ? Math.sin(elapsed * (7 + speedNorm * 6)) * 0.55 * speedNorm : 0.28
    leftLeg.rotation.x = swing
    rightLeg.rotation.x = -swing
    leftArm.rotation.x = -swing * 0.85
    rightArm.rotation.x = swing * 0.85
    cape.rotation.x = 0.18 + speedNorm * 0.45 + Math.sin(elapsed * 9) * 0.08
    packCore.rotation.y += 0.04
  }

  return { root, animate, shadowDisc }
}

/**
 * Generates 24 floating Aether Crystals across all land biomes.
 */
export function createCrystals(scene, collectedSet) {
  const rand = seededRandom(88421)
  const crystals = []
  const geo = new THREE.OctahedronGeometry(0.95, 0)
  const ringGeo = new THREE.TorusGeometry(1.35, 0.08, 6, 18)

  // Place 1 guaranteed welcome crystal right in front of Haven Outpost
  const specs = [{ id: 'c_haven', x: 0, z: -20 }]

  let tries = 0
  while (specs.length < 24 && tries < 900) {
    tries++
    const x = (rand() - 0.5) * 440
    const z = (rand() - 0.5) * 440
    if (Math.hypot(x, z) < 34) continue
    const h = getTerrainHeight(x, z)
    if (h < WATER_LEVEL + 2.4) continue
    if (specs.some((s) => Math.hypot(s.x - x, s.z - z) < 28)) continue
    specs.push({ id: `c_${specs.length}`, x, z })
  }

  specs.forEach((s, idx) => {
    const h = getTerrainHeight(s.x, s.z)
    const biome = getBiome(s.x, s.z, h)
    const mat = new THREE.MeshStandardMaterial({
      color: 0x38f2ff,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.4,
      roughness: 0.15,
      metalness: 0.6,
    })
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xa5f3fc, transparent: true, opacity: 0.7 })

    const group = new THREE.Group()
    const core = new THREE.Mesh(geo, mat)
    const ring = new THREE.Mesh(ringGeo, ringMat)
    ring.rotation.x = Math.PI / 2
    group.add(core, ring)

    const baseY = h + 2.2
    group.position.set(s.x, baseY, s.z)
    const collected = collectedSet.has(s.id)
    group.visible = !collected
    scene.add(group)

    crystals.push({
      id: s.id,
      x: s.x,
      z: s.z,
      baseY,
      biome: biome.name,
      phase: idx * 0.7,
      collected,
      group,
      core,
      ring,
    })
  })

  return crystals
}

/**
 * Creates 4 Ancient Beacon Towers to ignite with `E`.
 */
export function createBeacons(scene, ignitedSet, solidColliders) {
  const defs = [
    { id: 'b_north', name: 'Northwind Spire', x: 0, z: -115 },
    { id: 'b_east', name: 'Solaris Monolith', x: 118, z: 10 },
    { id: 'b_south', name: 'Tidewatch Pillar', x: -12, z: 118 },
    { id: 'b_west', name: 'Elderwood Beacon', x: -115, z: -18 },
  ]

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x525864, roughness: 0.85, flatShading: true })
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.9, flatShading: true })

  return defs.map((d) => {
    const h = Math.max(WATER_LEVEL + 2.2, getTerrainHeight(d.x, d.z))
    const group = new THREE.Group()
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 4.4, 2.2, 6), baseMat)
    plinth.position.y = 1.1
    plinth.castShadow = true
    plinth.receiveShadow = true
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.9, 10.5, 6), stoneMat)
    pillar.position.y = 6.2
    pillar.castShadow = true
    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.45, 0),
      new THREE.MeshStandardMaterial({
        color: 0xffd166,
        emissive: 0x664400,
        emissiveIntensity: 0.4,
        roughness: 0.2,
      })
    )
    orb.position.y = 12.6

    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 1.8, 160, 8, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    )
    beam.position.y = 90
    const ignited = ignitedSet.has(d.id)
    beam.visible = ignited
    if (ignited) {
      orb.material.emissive.setHex(0xfbbf24)
      orb.material.emissiveIntensity = 2.4
    }

    group.add(plinth, pillar, orb, beam)
    group.position.set(d.x, h - 0.5, d.z)
    scene.add(group)
    solidColliders.push({ x: d.x, z: d.z, r: 2.8 })

    return { ...d, y: h, ignited, group, orb, beam }
  })
}

/**
 * Creates 10 patrolling Sentinel Drones across the island.
 */
export function createSentinels(scene, defeatedSet) {
  const rand = seededRandom(55109)
  const sentinels = []
  const bodyGeo = new THREE.OctahedronGeometry(1.1, 0)
  const ringGeo = new THREE.TorusGeometry(1.55, 0.14, 6, 16)
  const eyeGeo = new THREE.SphereGeometry(0.32, 10, 10)

  let tries = 0
  while (sentinels.length < 10 && tries < 600) {
    tries++
    const x = (rand() - 0.5) * 340
    const z = (rand() - 0.5) * 340
    if (Math.hypot(x, z) < 46) continue
    const h = getTerrainHeight(x, z)
    if (h < WATER_LEVEL + 2.5) continue
    if (sentinels.some((s) => Math.hypot(s.homeX - x, s.homeZ - z) < 38)) continue

    const id = `s_${sentinels.length}`
    const defeated = defeatedSet.has(id)
    const group = new THREE.Group()
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.35, metalness: 0.75 })
    const ringMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xbe123c, emissiveIntensity: 0.85, roughness: 0.3 })
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfb7185 })

    const body = new THREE.Mesh(bodyGeo, bodyMat)
    body.castShadow = true
    const ring = new THREE.Mesh(ringGeo, ringMat)
    ring.rotation.x = Math.PI / 2
    const eye = new THREE.Mesh(eyeGeo, eyeMat)
    eye.position.set(0, 0, 1.05)

    group.add(body, ring, eye)
    group.position.set(x, h + 3.0, z)
    group.visible = !defeated
    scene.add(group)

    sentinels.push({
      id,
      homeX: x,
      homeZ: z,
      x,
      y: h + 3.0,
      z,
      vx: 0,
      vz: 0,
      hp: 2,
      maxHp: 2,
      defeated,
      attackCooldown: 0,
      hitFlash: 0,
      patrolPhase: rand() * Math.PI * 2,
      group,
      ring,
      eyeMat,
    })
  }

  return sentinels
}

/**
 * Expanding Aether Pulse wave VFX + particle burst pool.
 */
export function createVfxPool(scene) {
  const pulseMesh = new THREE.Mesh(
    new THREE.RingGeometry(0.8, 1.5, 28),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
  )
  pulseMesh.rotation.x = -Math.PI / 2
  pulseMesh.visible = false
  scene.add(pulseMesh)

  const pulseState = { active: false, age: 0, duration: 0.48, maxRadius: 11 }
  const bursts = []
  const burstGeo = new THREE.OctahedronGeometry(0.24, 0)

  function spawnPulse(x, y, z) {
    pulseMesh.position.set(x, y + 0.65, z)
    pulseMesh.scale.set(1, 1, 1)
    pulseMesh.visible = true
    pulseState.active = true
    pulseState.age = 0
  }

  function spawnBurst(x, y, z, colorHex = 0x38f2ff, count = 12) {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 })
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(burstGeo, mat.clone())
      m.position.set(x, y, z)
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.4
      const spd = 4 + Math.random() * 6
      scene.add(m)
      bursts.push({
        mesh: m,
        vx: Math.cos(ang) * spd,
        vy: 3.5 + Math.random() * 5,
        vz: Math.sin(ang) * spd,
        age: 0,
        life: 0.55 + Math.random() * 0.35,
      })
    }
  }

  function update(dt) {
    if (pulseState.active) {
      pulseState.age += dt
      const t = pulseState.age / pulseState.duration
      if (t >= 1) {
        pulseState.active = false
        pulseMesh.visible = false
      } else {
        const s = 1 + t * pulseState.maxRadius
        pulseMesh.scale.set(s, s, 1)
        pulseMesh.material.opacity = (1 - t) * 0.85
      }
    }

    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i]
      b.age += dt
      if (b.age >= b.life) {
        scene.remove(b.mesh)
        b.mesh.material.dispose()
        bursts.splice(i, 1)
        continue
      }
      b.vy -= 12 * dt
      b.mesh.position.x += b.vx * dt
      b.mesh.position.y += b.vy * dt
      b.mesh.position.z += b.vz * dt
      b.mesh.rotation.x += dt * 4
      b.mesh.material.opacity = 1 - b.age / b.life
    }
  }

  return { spawnPulse, spawnBurst, update }
}
