import * as THREE from 'three'

// ===== OPEN WORLD SETUP =====
var scene = new THREE.Scene()
var camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 2000)
camera.position.set(0, 20, 30)

// Renderer
var renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.setPixelRatio(window.devicePixelRatio)
renderer.shadowMap.enabled = true
document.body.appendChild(renderer.domElement)

// Orbit Controls (for initial positioning)
var controls = new THREE.OrbitControls(camera, renderer.domElement)
controls.enableDamping = true
controls.dampingFactor = 0.05

// Light
var ambientLight = new THREE.AmbientLight(0x404040, 0.8)
scene.add(ambientLight)
var dirLight = new THREE.DirectionalLight(0xffffff, 0.6)
dirLight.position.set(50, 100, 50)
dirLight.castShadow = true
scene.add(dirLight)

// ===== PROCEDURAL TERRAIN GENERATOR =====
function generateTerrain(size, detail) {
  var terrain = new THREE.Group()
  
  var vertexCount = size + 1
  var vertices = []
  var indices = []
  var colors = []
  var terrainHeight = 10
  
  // Generate heightmap
  for (var z = 0; z <= size; z++) {
    for (var x = 0; x <= size; x++) {
      var i = z * (size + 1) + x
      
      // Procedural noise-like height
      var height = (Math.sin(x * 0.01) * Math.cos(z * 0.01) + 
                    Math.sin((x + z) * 0.02)) * terrainHeight
      
      vertices.push(x - size / 2, height, z - size / 2)
      
      // Color based on height (biome system)
      if (height > 7) {
        colors.push(0x228b22, 0x228b22, 0x228b22) // Forest green
      } else if (height > 3) {
        colors.push(0x3cb371, 0x3cb371, 0x3cb371) // Grass green
      } else if (height > 0) {
        colors.push(0xcd853f, 0xcd853f, 0xcd853f) // Desert brown
      } else {
        colors.push(0x1a1a2e, 0x1a1a2e, 0x1a1a2e) // Ocean deep
      }
    }
  }
  
  // Generate indices
  for (var z = 0; z < size; z++) {
    for (var x = 0; x < size; x++) {
      var i = z * (size + 1) + x
      var v1 = i
      var v2 = i + 1
      var v3 = i + (size + 1)
      var v4 = v3 + 1
      
      // Two triangles per cell
      indices.push(v1, v2, v3)
      indices.push(v2, v4, v3)
    }
  }
  
  var geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  geometry.setIndex(indices)
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  
  var material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.8,
    metalness: 0.0
  })
  
  var terrainMesh = new THREE.Mesh(geometry, material)
  terrainMesh.receiveShadow = true
  terrainMesh.castShadow = false
  
  terrain.add(terrainMesh)
  
  // Add some detail meshes (trees, rocks)
  for (var i = 0; i < detail; i++) {
    var treeSize = 1 + Math.random() * 2
    var tree = new THREE.Group()
    
    // Trunk
    var trunkGeo = new THREE.CylinderGeometry(0.1, 0.3, treeSize * 2, 8)
    var trunkMat = new THREE.MeshStandardMaterial({ color: 0x8b4513 })
    var trunk = new THREE.Mesh(trunkGeo, trunkMat)
    trunk.position.y = treeSize
    tree.add(trunk)
    
    // Leaves
    var leafGeo = new THREE.SphereGeometry(treeSize, 12, 12)
    var leafMat = new THREE.MeshStandardMaterial({ color: 0x228b22 })
    var leaves = new THREE.Mesh(leafGeo, leafMat)
    leaves.position.y = treeSize * 2.5
    tree.add(leaves)
    
    // Random position on terrain
    var rx = (Math.random() - 0.5) * size
    var rz = (Math.random() - 0.5) * size
    var ry = (Math.random() * terrainHeight) + 1
    
    // Check height at this position
    var height = 5 // simplified
    
    tree.position.set(rx, ry, rz)
    tree.userData = { type: 'tree', height: height }
    tree.castShadow = true
    terrain.add(tree)
  }
  
  return terrain
}

var terrain = generateTerrain(200, 500)
scene.add(terrain)

// ===== SKY & DAY/NIGHT CYCLE =====
var skyGroup = new THREE.Group()
scene.add(skyGroup)

// Sun
var sun = new THREE.Object3D()
sun.position.set(0, 100, 0)
sun.userData = { angle: 0 }
skyGroup.add(sun)

var sunGeometry = new THREE.SphereGeometry(5, 32, 32)
var sunMaterial = new THREE.MeshBasicMaterial({ color: 0xffa500 })
var sunMesh = new THREE.Mesh(sunGeometry, sunMaterial)
sun.add(sunMesh)

// Moon
var moon = new THREE.Object3D()
 moon.position.set(0, -50, 0)
 moon.userData = { angle: Math.PI * 2 }
skyGroup.add(moon)

var moonGeometry = new THREE.SphereGeometry(2, 16, 16)
var moonMaterial = new THREE.MeshBasicMaterial({ color: 0xbbbbbb })
var moonMesh = new THREE.Mesh(moonGeometry, moonMaterial)
moon.add(moonMesh)

// Sky gradient
var skyGeo = new THREE.SphereGeometry(200, 32, 32)
skyGeo.scale.set(-1, 1, 1) // invert inside
var skyMaterial = new THREE.MeshBasicMaterial()
var skyMesh = new THREE.Mesh(skyGeo, skyMaterial)
skyMesh.position.y = -100
skyGroup.add(skyMesh)

// ===== PLAYER CONTROLS =====
var player = {
  speed: 0.5,
  sprintSpeed: 2.0,
  canJump: true,
  verticalVelocity: 0,
  onGround: false
}

// Keyboard state
var keys = {
  w: false, a: false, s: false, d: false,
  shift: false, space: false
}

window.addEventListener('keydown', function(e) {
  switch(e.code) {
    case 'KeyW': keys.w = true; break
    case 'KeyA': keys.a = true; break
    case 'KeyS': keys.s = true; break
    case 'KeyD': keys.d = true; break
    case 'ShiftLeft': keys.shift = true; break
    case 'Space': keys.space = true; break
  }
})

window.addEventListener('keyup', function(e) {
  switch(e.code) {
    case 'KeyW': keys.w = false; break
    case 'KeyA': keys.a = false; break
    case 'KeyS': keys.s = false; break
    case 'KeyD': keys.d = false; break
    case 'ShiftLeft': keys.shift = false; break
    case 'Space': keys.space = false; break
  }
}

// ===== MINIMAP =====
var minimapCamera = new THREE.OrthographicCamera(-100, 100, 100, -100, 0.1, 1000)
minimapCamera.position.set(0, 50, 0)
var minimapRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
minimapRenderer.setSize(180, 180)
document.getElementById('minimap-canvas').parent.appendChild(minimapRenderer.domElement)

// ===== GAME LOOP =====
var clock = new THREE.Clock()

function animate() {
  requestAnimationFrame(animate)
  
  var delta = clock.getDelta()
  var time = clock.getElapsedTime()
  
  // ===== DAY/NIGHT CYCLE =====
  sun.userData.angle += 0.01
  moon.userData.angle -= 0.02
  sun.position.x = Math.sin(sun.userData.angle) * 100
  sun.position.z = Math.cos(sun.userData.angle) * 100
  moon.position.x = Math.sin(moon.userData.angle) * 80
  moon.position.z = Math.cos(moon.userData.angle) * 80
  
  // Update sky color based on time (day/night)
  var t = (sun.userData.angle / (Math.PI * 2))
  // Day: light blue, Night: deep blue/purple
  var skyR = 0.1 + t * 0.4
  var skyG = 0.2 + t * 0.4
  var skyB = 0.4 + t * 0.4
  skyMesh.material.color.set(skyR, skyG, skyB)
  
  // Sun intensity based on time of day
  var sunIntensity = 0.5 + Math.sin(sun.userData.angle) * 0.5
  dirLight.intensity = sunIntensity
  
  // ===== PLAYER MOVEMENT =====
  var moveSpeed = keys.shift ? player.sprintSpeed : player.speed
  var moveX = 0, moveZ = 0
  
  if (keys.w) { moveZ -= moveSpeed }
  if (keys.s) { moveZ += moveSpeed }
  if (keys.a) { moveX -= moveSpeed }
  if (keys.d) { moveX += moveSpeed }
  
  // Apply movement with collision check (simplified)
  camera.position.x += moveX
  camera.position.z += moveZ
  
  // Ground check (simple - if y < terrain height, reset)
  if (camera.position.y < 5) {
    camera.position.y = 5
    player.verticalVelocity = 0
    player.canJump = true
    player.onGround = true
  }
  
  // Jump
  if (keys.space && player.canJump && player.onGround) {
    player.verticalVelocity = 8
    player.canJump = false
    player.onGround = false
  }
  
  // Apply gravity
  player.verticalVelocity -= 0.1 // gravity
  camera.position.y += player.verticalVelocity
  
  // Check ground after gravity
  if (camera.position.y < 5 && !player.onGround) {
    camera.position.y = 5
    player.verticalVelocity = 0
    player.canJump = true
    player.onGround = true
  }
  
  // Update controls
  controls.update()
  
  // Minimap render
  minimapCamera.position.set(camera.position.x, 50, camera.position.z)
  minimapRenderer.render(scene, minimapCamera)
  
  renderer.render(scene, camera)
}

animate()