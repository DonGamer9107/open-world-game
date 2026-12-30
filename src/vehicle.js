import * as THREE from 'three'
import { getTerrainHeight, WATER_LEVEL } from './noise.js'

/**
 * Drivable Clearcoat Aether Rover with:
 * - MeshPhysicalMaterial clearcoat paint (inspired by @riso_ecom GTA 6 short)
 * - Articulated wheels + headlights + emissive taillights
 * - Suspension rig (body lean on turn, pitch on accel/brake)
 * - Dust/spark trail particles
 */
export function createRover(scene, spawnX = 10, spawnZ = 22) {
  const root = new THREE.Group()
  const bodyPivot = new THREE.Group()
  root.add(bodyPivot)

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: 0x0ea5e9,
    metalness: 0.65,
    roughness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  })
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.4 })
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b172a,
    metalness: 0.2,
    roughness: 0.08,
    transmission: 0.35,
    transparent: true,
    opacity: 0.85,
  })
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.92, metalness: 0.05 })
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.85 })
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff8dc })
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e })

  // Lower chassis
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.72, 4.9), paintMat)
  chassis.position.y = 0.82
  chassis.castShadow = true
  chassis.receiveShadow = true
  bodyPivot.add(chassis)

  // Sculpted hood accent
  const hood = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.26, 1.8), paintMat)
  hood.position.set(0, 1.2, 1.1)
  hood.rotation.x = 0.08
  hood.castShadow = true
  bodyPivot.add(hood)

  // Cabin canopy
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.82, 2.35), glassMat)
  cabin.position.set(0, 1.54, -0.35)
  cabin.castShadow = true
  bodyPivot.add(cabin)

  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.14, 2.1), trimMat)
  roof.position.set(0, 1.98, -0.35)
  bodyPivot.add(roof)

  // Spoiler
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.45), trimMat)
  spoiler.position.set(0, 1.52, -2.3)
  spoiler.castShadow = true
  bodyPivot.add(spoiler)

  // Headlights & volumetric cones
  const hGeo = new THREE.BoxGeometry(0.55, 0.18, 0.14)
  const hL = new THREE.Mesh(hGeo, headMat)
  hL.position.set(-0.82, 0.9, 2.46)
  const hR = hL.clone()
  hR.position.x = 0.82
  bodyPivot.add(hL, hR)

  const beamGeo = new THREE.ConeGeometry(2.6, 14, 14, 1, true)
  beamGeo.rotateX(Math.PI / 2)
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfff3c4,
    transparent: true,
    opacity: 0.08,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const beamL = new THREE.Mesh(beamGeo, beamMat)
  beamL.position.set(-0.82, 0.82, 9.4)
  const beamR = beamL.clone()
  beamR.position.x = 0.82
  bodyPivot.add(beamL, beamR)

  // Taillights
  const tL = new THREE.Mesh(hGeo, tailMat)
  tL.position.set(-0.82, 0.92, -2.46)
  const tR = tL.clone()
  tR.position.x = 0.82
  bodyPivot.add(tL, tR)

  // Turbo exhaust glow
  const exhaustGlow = new THREE.Mesh(
    new THREE.ConeGeometry(0.32, 1.8, 8),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 })
  )
  exhaustGlow.rotation.x = -Math.PI / 2
  exhaustGlow.position.set(0, 0.65, -3.3)
  exhaustGlow.visible = false
  bodyPivot.add(exhaustGlow)

  // 4 Wheels
  const wheelGeo = new THREE.CylinderGeometry(0.56, 0.56, 0.44, 14)
  wheelGeo.rotateZ(Math.PI / 2)
  const rimGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.46, 10)
  rimGeo.rotateZ(Math.PI / 2)
  const wheelPositions = [
    [-1.4, 0.56, 1.55],
    [1.4, 0.56, 1.55],
    [-1.4, 0.56, -1.55],
    [1.4, 0.56, -1.55],
  ]
  const wheels = wheelPositions.map(([wx, wy, wz]) => {
    const wg = new THREE.Group()
    wg.position.set(wx, wy, wz)
    const tire = new THREE.Mesh(wheelGeo, tireMat)
    tire.castShadow = true
    const rim = new THREE.Mesh(rimGeo, rimMat)
    wg.add(tire, rim)
    root.add(wg)
    return wg
  })

  const startY = Math.max(WATER_LEVEL + 0.5, getTerrainHeight(spawnX, spawnZ))
  root.position.set(spawnX, startY, spawnZ)
  scene.add(root)

  const state = {
    x: spawnX,
    y: startY,
    z: spawnZ,
    yaw: Math.PI * 0.15,
    speed: 0,
    steer: 0,
    vy: 0,
    roll: 0,
    pitch: 0,
    occupied: false,
    boosting: false,
  }

  function updateVisuals(dt, isNight) {
    root.position.set(state.x, state.y, state.z)
    root.rotation.y = state.yaw
    bodyPivot.rotation.z = state.roll
    bodyPivot.rotation.x = state.pitch
    exhaustGlow.visible = state.boosting && state.occupied
    if (exhaustGlow.visible) {
      exhaustGlow.scale.setScalar(0.85 + Math.random() * 0.35)
    }
    beamL.visible = isNight || state.occupied
    beamR.visible = isNight || state.occupied
    beamMat.opacity = isNight ? 0.14 : 0.045

    // Spin wheels & steer front wheels
    wheels.forEach((w, idx) => {
      w.children[0].rotation.x += state.speed * dt * 1.4
      if (idx < 2) w.rotation.y = state.steer * 0.45
    })
  }

  return { root, state, paintMat, updateVisuals }
}
