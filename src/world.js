import * as THREE from 'three'
import {
  BIOMES,
  HALF_WORLD,
  TERRAIN_SEGMENTS,
  WATER_LEVEL,
  WORLD_SIZE,
  getBiome,
  getBiomeColorRGB,
  getTerrainHeight,
  seededRandom,
} from './noise.js'
import { createNoiseBumpTexture, createWaterFoamTexture } from './textures.js'

export function buildWorld(scene) {
  const rand = seededRandom(20261230)

  // ===== TERRAIN MESH (Vertex Colors 0..1) =====
  const terrainGeo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, TERRAIN_SEGMENTS, TERRAIN_SEGMENTS)
  terrainGeo.rotateX(-Math.PI / 2)

  const pos = terrainGeo.attributes.position
  const colors = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const h = getTerrainHeight(x, z)
    pos.setY(i, h)
    const [r, g, b] = getBiomeColorRGB(x, z, h)
    colors[i * 3] = r
    colors[i * 3 + 1] = g
    colors[i * 3 + 2] = b
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  terrainGeo.computeVertexNormals()

  const terrainBump = createNoiseBumpTexture(256, 36)
  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    bumpMap: terrainBump,
    bumpScale: 0.35,
    roughness: 0.88,
    metalness: 0.05,
    flatShading: true,
  })
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat)
  terrainMesh.receiveShadow = true
  scene.add(terrainMesh)

  // ===== ANIMATED WATER PLANE WITH FOAM TEXTURE =====
  const waterGeo = new THREE.PlaneGeometry(WORLD_SIZE * 2.2, WORLD_SIZE * 2.2, 64, 64)
  waterGeo.rotateX(-Math.PI / 2)
  const waterTex = createWaterFoamTexture(256)
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: waterTex,
    roughness: 0.14,
    metalness: 0.38,
    transparent: true,
    opacity: 0.82,
  })
  const waterMesh = new THREE.Mesh(waterGeo, waterMat)
  waterMesh.position.y = WATER_LEVEL
  waterMesh.receiveShadow = true
  scene.add(waterMesh)

  // ===== STORM RAIN STREAKS =====
  const rainCount = 900
  const rainGeo = new THREE.BufferGeometry()
  const rainPos = new Float32Array(rainCount * 3)
  for (let i = 0; i < rainCount; i++) {
    rainPos[i * 3] = (rand() - 0.5) * 140
    rainPos[i * 3 + 1] = rand() * 70
    rainPos[i * 3 + 2] = (rand() - 0.5) * 140
  }
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3))
  const rainMat = new THREE.PointsMaterial({ color: 0xcbe8ff, size: 0.42, transparent: true, opacity: 0.0 })
  const rain = new THREE.Points(rainGeo, rainMat)
  scene.add(rain)

  // Keep base water vertices for gentle wave ripples
  const waterBasePos = Float32Array.from(waterGeo.attributes.position.array)

  // ===== INSTANCED TREES (PINE + OAK) =====
  const pinePositions = []
  const oakPositions = []
  const rockPositions = []
  const flowerPositions = []

  const solidColliders = [] // { x, z, r } for rocks/cottages/beacons

  for (let i = 0; i < 1600; i++) {
    const x = (rand() - 0.5) * WORLD_SIZE * 0.88
    const z = (rand() - 0.5) * WORLD_SIZE * 0.88
    const distOrigin = Math.hypot(x, z)
    if (distOrigin < 28) continue // Keep Haven Outpost clear

    const h = getTerrainHeight(x, z)
    if (h < WATER_LEVEL + 2.3) continue

    const biome = getBiome(x, z, h)
    const scale = 0.75 + rand() * 0.75
    const rot = rand() * Math.PI * 2

    if (biome.id === BIOMES.FOREST.id) {
      if (rand() < 0.72) pinePositions.push({ x, y: h, z, s: scale * 1.15, r: rot })
      else oakPositions.push({ x, y: h, z, s: scale, r: rot })
    } else if (biome.id === BIOMES.PLAINS.id) {
      if (rand() < 0.16) oakPositions.push({ x, y: h, z, s: scale * 0.95, r: rot })
      else if (rand() < 0.35) flowerPositions.push({ x, y: h, z, s: 0.6 + rand() * 0.6, r: rot })
    } else if (biome.id === BIOMES.HIGHLAND.id) {
      if (rand() < 0.25) pinePositions.push({ x, y: h, z, s: scale * 0.9, r: rot })
      if (rand() < 0.32) rockPositions.push({ x, y: h, z, s: 0.8 + rand() * 1.9, r: rot })
    } else if (biome.id === BIOMES.DESERT.id) {
      if (rand() < 0.28) rockPositions.push({ x, y: h, z, s: 1.0 + rand() * 2.2, r: rot })
    } else if (biome.id === BIOMES.SNOW.id) {
      if (rand() < 0.12) pinePositions.push({ x, y: h, z, s: scale * 0.85, r: rot })
    }
  }

  const dummy = new THREE.Object3D()

  // Pine trunks & foliage
  const pineTrunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 3.2, 6)
  pineTrunkGeo.translate(0, 1.6, 0)
  const pineTrunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.95 })
  const pineLeafGeo = new THREE.ConeGeometry(2.1, 6.2, 6)
  pineLeafGeo.translate(0, 5.4, 0)
  const pineLeafMat = new THREE.MeshStandardMaterial({ color: 0x1e5c3a, roughness: 0.85, flatShading: true })

  const pineTrunks = new THREE.InstancedMesh(pineTrunkGeo, pineTrunkMat, pinePositions.length)
  const pineLeaves = new THREE.InstancedMesh(pineLeafGeo, pineLeafMat, pinePositions.length)
  pineTrunks.castShadow = true
  pineLeaves.castShadow = true
  pineLeaves.receiveShadow = true
  pinePositions.forEach((p, idx) => {
    dummy.position.set(p.x, p.y - 0.15, p.z)
    dummy.rotation.set(0, p.r, 0)
    dummy.scale.set(p.s, p.s, p.s)
    dummy.updateMatrix()
    pineTrunks.setMatrixAt(idx, dummy.matrix)
    pineLeaves.setMatrixAt(idx, dummy.matrix)
    solidColliders.push({ x: p.x, z: p.z, r: 0.65 * p.s })
  })
  pineTrunks.instanceMatrix.needsUpdate = true
  pineLeaves.instanceMatrix.needsUpdate = true
  scene.add(pineTrunks, pineLeaves)

  // Oak trunks & canopies
  const oakTrunkGeo = new THREE.CylinderGeometry(0.32, 0.48, 3.0, 6)
  oakTrunkGeo.translate(0, 1.5, 0)
  const oakLeafGeo = new THREE.IcosahedronGeometry(2.35, 0)
  oakLeafGeo.translate(0, 4.4, 0)
  const oakLeafMat = new THREE.MeshStandardMaterial({ color: 0x3b8a3e, roughness: 0.82, flatShading: true })

  const oakTrunks = new THREE.InstancedMesh(oakTrunkGeo, pineTrunkMat, oakPositions.length)
  const oakLeaves = new THREE.InstancedMesh(oakLeafGeo, oakLeafMat, oakPositions.length)
  oakTrunks.castShadow = true
  oakLeaves.castShadow = true
  oakLeaves.receiveShadow = true
  oakPositions.forEach((p, idx) => {
    dummy.position.set(p.x, p.y - 0.15, p.z)
    dummy.rotation.set(0, p.r, 0)
    dummy.scale.set(p.s, p.s, p.s)
    dummy.updateMatrix()
    oakTrunks.setMatrixAt(idx, dummy.matrix)
    oakLeaves.setMatrixAt(idx, dummy.matrix)
    solidColliders.push({ x: p.x, z: p.z, r: 0.7 * p.s })
  })
  oakTrunks.instanceMatrix.needsUpdate = true
  oakLeaves.instanceMatrix.needsUpdate = true
  scene.add(oakTrunks, oakLeaves)

  // Rocks / Boulders
  const rockGeo = new THREE.DodecahedronGeometry(1.15, 0)
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x6f747a, roughness: 0.92, flatShading: true })
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockPositions.length)
  rocks.castShadow = true
  rocks.receiveShadow = true
  rockPositions.forEach((p, idx) => {
    dummy.position.set(p.x, p.y + 0.3 * p.s, p.z)
    dummy.rotation.set(p.r * 0.4, p.r, p.r * 0.2)
    dummy.scale.set(p.s * 1.15, p.s * 0.78, p.s)
    dummy.updateMatrix()
    rocks.setMatrixAt(idx, dummy.matrix)
    solidColliders.push({ x: p.x, z: p.z, r: 1.1 * p.s })
  })
  rocks.instanceMatrix.needsUpdate = true
  scene.add(rocks)

  // Wildflowers
  const flowerGeo = new THREE.OctahedronGeometry(0.28, 0)
  flowerGeo.translate(0, 0.35, 0)
  const flowerMat = new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0x664400, emissiveIntensity: 0.35, roughness: 0.6 })
  const flowers = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerPositions.length)
  flowerPositions.forEach((p, idx) => {
    dummy.position.set(p.x, p.y, p.z)
    dummy.rotation.set(0, p.r, 0)
    dummy.scale.set(p.s, p.s, p.s)
    dummy.updateMatrix()
    flowers.setMatrixAt(idx, dummy.matrix)
  })
  flowers.instanceMatrix.needsUpdate = true
  scene.add(flowers)

  // ===== HAVEN OUTPOST VILLAGE AT (0, 0) =====
  const villageGroup = new THREE.Group()
  const baseH = getTerrainHeight(0, 0)

  // Stone plaza circle
  const plaza = new THREE.Mesh(
    new THREE.CylinderGeometry(16, 17, 0.35, 24),
    new THREE.MeshStandardMaterial({ color: 0x8b8e93, roughness: 0.92, flatShading: true })
  )
  plaza.position.set(0, baseH - 0.05, 0)
  plaza.receiveShadow = true
  villageGroup.add(plaza)

  // Central Campfire
  const fireLogs = new THREE.Group()
  const logMat = new THREE.MeshStandardMaterial({ color: 0x4b2e19, roughness: 0.95 })
  for (let i = 0; i < 4; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 2.2, 6), logMat)
    log.rotation.z = Math.PI / 2
    log.rotation.y = (i * Math.PI) / 4
    log.position.y = baseH + 0.25
    fireLogs.add(log)
  }
  const flameMesh = new THREE.Mesh(
    new THREE.ConeGeometry(0.65, 1.8, 6),
    new THREE.MeshBasicMaterial({ color: 0xff8c24 })
  )
  flameMesh.position.set(0, baseH + 1.0, 0)
  const fireLight = new THREE.PointLight(0xff8c24, 3.2, 26, 1.5)
  fireLight.position.set(0, baseH + 2.0, 0)
  villageGroup.add(fireLogs, flameMesh, fireLight)

  // 4 Stylized Cottages
  const cottageDefs = [
    { x: -13, z: -11, rot: Math.PI * 0.24, roof: 0x9b3b2e },
    { x: 13, z: -11, rot: -Math.PI * 0.24, roof: 0x2b5f7a },
    { x: -14, z: 10, rot: Math.PI * 0.65, roof: 0x466d3f },
    { x: 14, z: 10, rot: -Math.PI * 0.65, roof: 0x7c4f2b },
  ]
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xdcccb0, roughness: 0.88 })
  const winMat = new THREE.MeshStandardMaterial({ color: 0xffdf80, emissive: 0xffaa33, emissiveIntensity: 1.4 })
  cottageDefs.forEach((c) => {
    const g = new THREE.Group()
    const body = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.6, 4.8), wallMat)
    body.position.y = 1.8
    body.castShadow = true
    body.receiveShadow = true
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(4.6, 2.7, 4),
      new THREE.MeshStandardMaterial({ color: c.roof, roughness: 0.82, flatShading: true })
    )
    roof.position.y = 4.95
    roof.rotation.y = Math.PI / 4
    roof.castShadow = true
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.0, 0.2), logMat)
    door.position.set(0, 1.0, 2.42)
    const win1 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.9, 0.16), winMat)
    win1.position.set(-1.5, 2.1, 2.42)
    const win2 = win1.clone()
    win2.position.x = 1.5
    g.add(body, roof, door, win1, win2)
    const cy = getTerrainHeight(c.x, c.z)
    g.position.set(c.x, cy, c.z)
    g.rotation.y = c.rot
    villageGroup.add(g)
    solidColliders.push({ x: c.x, z: c.z, r: 3.4 })
  })

  // Lantern posts marking paths outward
  const lanternLights = []
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2
    const lx = Math.sin(ang) * 18
    const lz = Math.cos(ang) * 18
    const ly = getTerrainHeight(lx, lz)
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 4.2, 6), logMat)
    post.position.set(lx, ly + 2.1, lz)
    post.castShadow = true
    const bulb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.36, 0),
      new THREE.MeshBasicMaterial({ color: 0xffe08a })
    )
    bulb.position.set(lx, ly + 4.35, lz)
    villageGroup.add(post, bulb)
    lanternLights.push(bulb)
  }
  scene.add(villageGroup)

  // ===== ANCIENT STONE ARCHES AT LANDMARKS =====
  const archMat = new THREE.MeshStandardMaterial({ color: 0x707880, roughness: 0.9, flatShading: true })
  const archCoords = [
    { x: 0, z: -55, rot: 0 },
    { x: 60, z: 0, rot: Math.PI / 2 },
    { x: -62, z: 8, rot: Math.PI / 2 },
    { x: 0, z: 58, rot: 0 },
  ]
  archCoords.forEach((a) => {
    const ah = getTerrainHeight(a.x, a.z)
    if (ah < WATER_LEVEL + 1) return
    const arch = new THREE.Group()
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(1.8, 9, 1.8), archMat)
    p1.position.set(-4.2, 4.5, 0)
    p1.castShadow = true
    const p2 = p1.clone()
    p2.position.x = 4.2
    const beam = new THREE.Mesh(new THREE.BoxGeometry(10.8, 1.8, 2.0), archMat)
    beam.position.set(0, 9.4, 0)
    beam.castShadow = true
    arch.add(p1, p2, beam)
    arch.position.set(a.x, ah - 0.5, a.z)
    arch.rotation.y = a.rot
    scene.add(arch)
  })

  // ===== SKY, SUN, MOON, STARS & CLOUDS =====
  const sunMesh = new THREE.Mesh(
    new THREE.SphereGeometry(14, 24, 24),
    new THREE.MeshBasicMaterial({ color: 0xfff1c1 })
  )
  scene.add(sunMesh)

  const moonMesh = new THREE.Mesh(
    new THREE.SphereGeometry(9, 20, 20),
    new THREE.MeshBasicMaterial({ color: 0xcfe2ff })
  )
  scene.add(moonMesh)

  // Starfield
  const starCount = 900
  const starGeo = new THREE.BufferGeometry()
  const starPos = new Float32Array(starCount * 3)
  for (let i = 0; i < starCount; i++) {
    const theta = Math.acos(2 * rand() - 1)
    const phi = rand() * Math.PI * 2
    const rad = 520 + rand() * 80
    starPos[i * 3] = rad * Math.sin(theta) * Math.cos(phi)
    starPos[i * 3 + 1] = Math.abs(rad * Math.cos(theta)) + 20
    starPos[i * 3 + 2] = rad * Math.sin(theta) * Math.sin(phi)
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3))
  const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.9, transparent: true, opacity: 0.0, sizeAttenuation: true })
  const stars = new THREE.Points(starGeo, starMat)
  scene.add(stars)

  // Drifting stylized clouds
  const cloudGroup = new THREE.Group()
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, transparent: true, opacity: 0.85, flatShading: true })
  const clouds = []
  for (let i = 0; i < 28; i++) {
    const cg = new THREE.Group()
    const puffs = 3 + Math.floor(rand() * 3)
    for (let p = 0; p < puffs; p++) {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(7 + rand() * 6, 0), cloudMat)
      m.position.set((p - puffs / 2) * 9, rand() * 2.5, (rand() - 0.5) * 6)
      m.scale.set(1.3, 0.55, 1.0)
      cg.add(m)
    }
    cg.position.set((rand() - 0.5) * 680, 92 + rand() * 38, (rand() - 0.5) * 680)
    cloudGroup.add(cg)
    clouds.push({ group: cg, speed: 1.8 + rand() * 2.4 })
  }
  scene.add(cloudGroup)

  // ===== LIGHTING RIG =====
  const hemiLight = new THREE.HemisphereLight(0x9bd2ff, 0x3b4a30, 0.85)
  scene.add(hemiLight)

  const sunLight = new THREE.DirectionalLight(0xfff4d6, 1.75)
  sunLight.castShadow = true
  sunLight.shadow.mapSize.set(2048, 2048)
  sunLight.shadow.camera.near = 10
  sunLight.shadow.camera.far = 360
  const d = 110
  sunLight.shadow.camera.left = -d
  sunLight.shadow.camera.right = d
  sunLight.shadow.camera.top = d
  sunLight.shadow.camera.bottom = -d
  sunLight.shadow.bias = -0.0005
  scene.add(sunLight)
  scene.add(sunLight.target)

  const fog = new THREE.FogExp2(0x8ec5ea, 0.0024)
  scene.fog = fog

  // Reusable colors for smooth day/night blending
  const cDawn = new THREE.Color(0xf6a47a)
  const cDay = new THREE.Color(0x7cc4f5)
  const cDusk = new THREE.Color(0xdc6d63)
  const cNight = new THREE.Color(0x0b152a)
  const tmpSky = new THREE.Color()

  let lightningFlash = 0

  function updateAtmosphere(timeOfDay, elapsed, playerPos, weather = 'clear') {
    const isStorm = weather === 'storm'
    const isGolden = weather === 'golden'
    const isMist = weather === 'mist'
    const effectiveTod = isGolden ? 0.73 : timeOfDay

    // Sun arc: 0 = midnight, 0.25 = sunrise, 0.5 = noon, 0.75 = sunset
    const angle = (effectiveTod - 0.25) * Math.PI * 2
    const sx = Math.cos(angle) * 320
    const sy = Math.sin(angle) * 320
    const sz = Math.sin(angle * 0.5) * 140
    sunMesh.position.set(sx, sy, sz)
    moonMesh.position.set(-sx, -sy, -sz)

    const sunHeight = Math.sin(angle)
    const dayFactor = Math.max(0, Math.min(1, (sunHeight + 0.15) / 0.55))

    if (isStorm) {
      tmpSky.setHex(0x132033)
      if (Math.random() < 0.004) lightningFlash = 1.0
      if (lightningFlash > 0) {
        lightningFlash = Math.max(0, lightningFlash - 0.08)
        tmpSky.lerp(new THREE.Color(0xdbeafe), lightningFlash * 0.55)
      }
    } else if (sunHeight >= 0) {
      if (sunHeight < 0.28) {
        const k = sunHeight / 0.28
        tmpSky.lerpColors(effectiveTod < 0.5 ? cDawn : cDusk, cDay, k)
      } else {
        tmpSky.copy(cDay)
      }
    } else {
      const k = Math.max(0, Math.min(1, -sunHeight / 0.35))
      tmpSky.lerpColors(effectiveTod < 0.5 ? cDawn : cDusk, cNight, k)
    }

    scene.background = tmpSky
    fog.color.copy(tmpSky)
    fog.density = isStorm ? 0.0048 : isMist ? 0.0062 : 0.002 + (1 - dayFactor) * 0.0012

    // Keep shadow camera centered near player
    sunLight.position.set(
      playerPos.x + (sunHeight >= -0.05 ? sx * 0.38 : -sx * 0.38),
      Math.max(40, Math.abs(sy) * 0.52),
      playerPos.z + (sunHeight >= -0.05 ? sz * 0.38 : -sz * 0.38)
    )
    sunLight.target.position.set(playerPos.x, playerPos.y, playerPos.z)
    sunLight.target.updateMatrixWorld()

    sunLight.intensity = isStorm
      ? 0.55 + lightningFlash * 2.4
      : sunHeight >= -0.05
        ? 0.5 + dayFactor * 1.45
        : 0.42
    sunLight.color.setHex(
      isStorm ? 0xbdd7ff : sunHeight < 0.25 && sunHeight >= -0.05 ? 0xffb878 : sunHeight < -0.05 ? 0x99bfff : 0xfff6dc
    )
    hemiLight.intensity = isStorm ? 0.36 : 0.28 + dayFactor * 0.65

    // Stars visible at night
    starMat.opacity = isStorm ? 0 : Math.max(0, Math.min(0.95, (-sunHeight - 0.02) * 3.0))

    // Campfire flicker
    flameMesh.scale.y = 0.85 + Math.sin(elapsed * 14) * 0.22 + Math.cos(elapsed * 9) * 0.1
    fireLight.intensity = 2.6 + Math.sin(elapsed * 11) * 0.65

    // Scroll water foam & stronger storm waves
    waterTex.offset.x = (elapsed * (isStorm ? 0.08 : 0.02)) % 1
    waterTex.offset.y = (elapsed * (isStorm ? 0.05 : 0.015)) % 1
    const waveAmp = isStorm ? 1.05 : 0.32
    const wp = waterGeo.attributes.position
    for (let i = 0; i < wp.count; i++) {
      const bx = waterBasePos[i * 3]
      const bz = waterBasePos[i * 3 + 2]
      wp.setY(i, Math.sin(bx * 0.03 + elapsed * (isStorm ? 2.4 : 1.2)) * waveAmp + Math.cos(bz * 0.025 + elapsed * 0.9) * waveAmp * 0.8)
    }
    wp.needsUpdate = true

    // Rain animation
    rainMat.opacity = isStorm ? 0.62 : 0.0
    if (isStorm) {
      rain.position.set(playerPos.x, playerPos.y, playerPos.z)
      const rp = rainGeo.attributes.position
      for (let i = 0; i < rainCount; i++) {
        let ry = rp.getY(i) - 1.35
        if (ry < -12) ry = 58
        rp.setY(i, ry)
      }
      rp.needsUpdate = true
    }

    // Drift clouds
    const cSpdMult = isStorm ? 2.6 : 1.0
    for (const c of clouds) {
      c.group.position.x += c.speed * 0.016 * cSpdMult
      if (c.group.position.x > HALF_WORLD) c.group.position.x = -HALF_WORLD
    }
  }

  function setQuality(q) {
    const showHigh = q === 'high'
    const showMed = q === 'high' || q === 'medium'
    sunLight.castShadow = showMed
    sunLight.shadow.mapSize.set(showHigh ? 2048 : 1024, showHigh ? 2048 : 1024)
    if (sunLight.shadow.map) {
      sunLight.shadow.map.dispose()
      sunLight.shadow.map = null
    }
    cloudGroup.visible = showMed
    flowers.visible = showHigh
  }

  return {
    solidColliders,
    updateAtmosphere,
    setQuality,
    sunLight,
    terrainMesh,
    waterMesh,
    HALF_WORLD,
  }
}
