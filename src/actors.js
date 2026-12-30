import * as THREE from 'three'
import { WATER_LEVEL, getTerrainHeight } from './noise.js'

/**
 * Autonomous AI Villagers at Haven Outpost (inspired by @riso_ecom's "4 AIs ran a town" short).
 * Each villager has a distinct role, energy/mood stat, patrol routine, and short quest/lore dialogue.
 */
export function createVillagers(scene) {
  const defs = [
    {
      id: 'v_scout',
      name: 'Lyra (Scout)',
      role: 'Explorer',
      color: 0x38bdf8,
      x: -7,
      z: 6,
      radius: 9,
      lines: [
        '4 Ancient Beacons sleep on the outer ridges. Ignite them with [E]!',
        'I saw the Abyssal Leviathan breach off the North-East coast!',
        'Energy is high — stay off the steep cliffs at night.',
      ],
    },
    {
      id: 'v_smith',
      name: 'Kael (Forge Master)',
      role: 'Upgrades',
      color: 0xf59e0b,
      x: 7,
      z: -6,
      radius: 5,
      isShop: true,
      lines: [
        'Bring me Aether Crystals or score and I will upgrade your gear!',
        'Press [U] anytime (or [E] near me) to open the Upgrade Forge.',
      ],
    },
    {
      id: 'v_mech',
      name: 'Soren (Mechanic)',
      role: 'Vehicles',
      color: 0x34d399,
      x: 10,
      z: 16,
      radius: 6,
      lines: [
        'The Aether Rover is fueled and clearcoat-polished. Hop in with [E]!',
        'Hold [Shift] inside the Rover for turbo exhaust boost!',
      ],
    },
    {
      id: 'v_arch',
      name: 'Mira (Archivist)',
      role: 'Lore',
      color: 0xa78bfa,
      x: -8,
      z: -7,
      radius: 7,
      lines: [
        'Aetheris splits into 6 biomes — even Alpine snow peaks hold crystals.',
        'Thunderstorms make the ocean surge and wake the Leviathan.',
      ],
    },
    {
      id: 'v_guard',
      name: 'Vex (Warden)',
      role: 'Defense',
      color: 0xf43f5e,
      x: 0,
      z: -14,
      radius: 10,
      lines: [
        'Sentinel drones patrol outside Haven. Blast them with [F]!',
        'Fly or drive through the glowing Sky Rings for combo points!',
      ],
    },
    {
      id: 'v_wand',
      name: 'Taro (Wanderer)',
      role: 'Trader',
      color: 0xfde047,
      x: 22,
      z: -2,
      radius: 14,
      lines: [
        'Slow-motion kicks in with [Z] if you want cinematic jumps!',
        'Try cycling weather with [Y] — the storm lighting is wild.',
      ],
    },
  ]

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe8c4a0, roughness: 0.7 })
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 })

  return defs.map((d, idx) => {
    const g = new THREE.Group()
    const coatMat = new THREE.MeshStandardMaterial({ color: d.color, roughness: 0.55 })
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.15, 0.5), coatMat)
    body.position.y = 1.45
    body.castShadow = true
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.56, 0.56), skinMat)
    head.position.y = 2.32
    head.castShadow = true
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.42, 6), darkMat)
    hat.position.y = 2.75
    const marker = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.22, 0),
      new THREE.MeshBasicMaterial({ color: d.isShop ? 0xfbbf24 : d.color })
    )
    marker.position.y = 3.35
    g.add(body, head, hat, marker)

    const y = getTerrainHeight(d.x, d.z)
    g.position.set(d.x, y, d.z)
    scene.add(g)

    return {
      ...d,
      homeX: d.x,
      homeZ: d.z,
      y,
      phase: idx * 1.15,
      energy: 65 + Math.floor(Math.random() * 35),
      lineIdx: 0,
      group: g,
      marker,
    }
  })
}

/**
 * Abyssal Leviathan — Kraken-inspired World Boss off the North-East coast
 * (inspired by @riso_ecom's "10 prompts that turn a box into a kraken fight" short).
 */
export function createLeviathanBoss(scene) {
  const bx = 0
  const bz = -205
  const root = new THREE.Group()
  root.position.set(bx, WATER_LEVEL - 1, bz)

  const skinMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f4c5c,
    roughness: 0.18,
    metalness: 0.25,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
  })
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffb703 })

  // Mantle head dome
  const mantle = new THREE.Mesh(new THREE.SphereGeometry(10.5, 20, 16), skinMat)
  mantle.scale.set(1, 1.35, 1)
  mantle.position.y = 9
  mantle.castShadow = true
  root.add(mantle)

  // Glowing boss eyes
  const eyeGeo = new THREE.SphereGeometry(1.4, 12, 12)
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat)
  eyeL.position.set(-4.2, 10, 8.8)
  const eyeR = eyeL.clone()
  eyeR.position.x = 4.2
  root.add(eyeL, eyeR)

  // 8 Animated writhing tentacles
  const tentacles = []
  const segGeo = new THREE.CylinderGeometry(1.2, 1.65, 5.5, 8)
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2
    const pivot = new THREE.Group()
    pivot.position.set(Math.cos(ang) * 11, 2, Math.sin(ang) * 11)
    pivot.rotation.y = -ang
    const segs = []
    let parent = pivot
    for (let s = 0; s < 3; s++) {
      const m = new THREE.Mesh(segGeo, skinMat)
      m.position.y = 2.6
      m.scale.setScalar(1 - s * 0.22)
      m.castShadow = true
      const nextPivot = new THREE.Group()
      nextPivot.position.y = 4.8
      parent.add(m)
      m.add(nextPivot)
      segs.push(nextPivot)
      parent = nextPivot
    }
    root.add(pivot)
    tentacles.push({ pivot, segs, phase: i * 0.85 })
  }

  scene.add(root)

  const state = {
    x: bx,
    z: bz,
    hp: 100,
    maxHp: 100,
    defeated: false,
    enraged: false,
    hitFlash: 0,
    attackTimer: 2.5,
  }

  function update(dt, elapsed, playerPos) {
    if (state.defeated) {
      root.position.y = Math.max(-28, root.position.y - dt * 6)
      return
    }
    const dist = Math.hypot(playerPos.x - state.x, playerPos.z - state.z)
    const active = dist < 130
    state.enraged = state.hp <= 45

    if (state.hitFlash > 0) {
      state.hitFlash -= dt
      skinMat.emissive.setHex(0xffffff)
      skinMat.emissiveIntensity = 0.65
    } else {
      skinMat.emissive.setHex(state.enraged ? 0x7f1d1d : 0x000000)
      skinMat.emissiveIntensity = state.enraged ? 0.5 : 0
    }
    eyeMat.color.setHex(state.enraged ? 0xff2e55 : 0xffb703)

    const bob = Math.sin(elapsed * (state.enraged ? 2.6 : 1.3)) * 2.2
    root.position.y = WATER_LEVEL - 1 + bob
    if (active) {
      const lookAng = Math.atan2(playerPos.x - state.x, playerPos.z - state.z)
      root.rotation.y += (lookAng - root.rotation.y) * Math.min(1, dt * 1.4)
    }

    const spd = state.enraged ? 3.8 : 2.1
    tentacles.forEach((t) => {
      t.pivot.rotation.z = Math.sin(elapsed * spd + t.phase) * 0.35 + (active ? 0.25 : 0)
      t.segs.forEach((seg, idx) => {
        seg.rotation.z = Math.sin(elapsed * spd * 1.2 + t.phase + idx * 0.9) * 0.32
      })
    })
  }

  return { root, state, update }
}

/**
 * 6 Glowing Sky Rings to drive or jump through for bonus score + speed boost!
 */
export function createSpeedRings(scene) {
  const coords = [
    { id: 'r_1', x: 0, z: -55 },
    { id: 'r_2', x: 60, z: 0 },
    { id: 'r_3', x: -62, z: 8 },
    { id: 'r_4', x: 0, z: 58 },
    { id: 'r_5', x: 45, z: -85 },
    { id: 'r_6', x: -45, z: -90 },
  ]
  const geo = new THREE.TorusGeometry(4.2, 0.34, 8, 24)
  return coords.map((c) => {
    const h = Math.max(WATER_LEVEL + 2.5, getTerrainHeight(c.x, c.z))
    const mat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.position.set(c.x, h + 4.2, c.z)
    mesh.rotation.y = Math.atan2(c.x, c.z)
    scene.add(mesh)
    return { ...c, y: h + 4.2, cooldown: 0, mesh }
  })
}
