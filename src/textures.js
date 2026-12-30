import * as THREE from 'three'

/**
 * Procedural CanvasTexture PBR generators (zero external downloads).
 * Adds micro-detail normal/bump & roughness maps so terrain, wood, metal, and roads pop.
 */
export function createNoiseBumpTexture(size = 256, intensity = 38) {
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const ctx = c.getContext('2d')
  const img = ctx.createImageData(size, size)
  let s = 1337
  const rand = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967295
  }
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 128 + Math.floor((rand() - 0.5) * intensity * 2)
    img.data[i] = v
    img.data[i + 1] = v
    img.data[i + 2] = v
    img.data[i + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(16, 16)
  return tex
}

export function createRoadStripeTexture() {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 512
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#262b33'
  ctx.fillRect(0, 0, 256, 512)
  // Subtle gravel grain
  for (let i = 0; i < 3200; i++) {
    const g = 34 + Math.floor(Math.random() * 26)
    ctx.fillStyle = `rgb(${g},${g + 2},${g + 5})`
    ctx.fillRect(Math.random() * 256, Math.random() * 512, 2, 2)
  }
  // Dashed center line
  ctx.fillStyle = '#facc15'
  for (let y = 0; y < 512; y += 64) {
    ctx.fillRect(122, y + 10, 12, 34)
  }
  // Edge lines
  ctx.fillStyle = '#e2e8f0'
  ctx.fillRect(10, 0, 6, 512)
  ctx.fillRect(240, 0, 6, 512)
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export function createWaterFoamTexture(size = 256) {
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#0e6b9e'
  ctx.fillRect(0, 0, size, size)
  // Soft foam streaks
  ctx.strokeStyle = 'rgba(224, 247, 255, 0.35)'
  for (let i = 0; i < 90; i++) {
    ctx.lineWidth = 1 + Math.random() * 2.5
    ctx.beginPath()
    const y = Math.random() * size
    ctx.moveTo(0, y)
    ctx.bezierCurveTo(size * 0.33, y + (Math.random() - 0.5) * 20, size * 0.66, y + (Math.random() - 0.5) * 20, size, y)
    ctx.stroke()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(14, 14)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}
