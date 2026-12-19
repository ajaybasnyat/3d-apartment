import { useEffect, useState } from 'react'
import * as THREE from 'three'
import { Kit } from '../scene/fixtureModels'
import { IN, type Finish, type FurnitureStyle, type FurnitureType } from './catalog'
import { FINISH, FIXED_DEF } from './Furniture'

/**
 * Catalog previews: each style drawn from its real model, in its own colours, by a small
 * offscreen renderer. Images are cached, and made one per frame so opening a long list
 * doesn't stall the page.
 */
const W = 240
const H = 180

const cache = new Map<string, string>()
const waiting = new Map<string, { type: FurnitureType; style: FurnitureStyle; done: ((url: string) => void)[] }>()
let scheduled = false
let ctx: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera } | null = null

const keyOf = (type: FurnitureType, style: FurnitureStyle) => `${type.id}/${style.id}/${style.colors.join()}/${style.size.join()}`

/** A preview of a style; undefined until it has been drawn (the component redraws then). */
export function useThumbnail(type: FurnitureType, style: FurnitureStyle): string | undefined {
  const key = keyOf(type, style)
  const [url, setUrl] = useState(() => cache.get(key))
  useEffect(() => {
    const hit = cache.get(key)
    if (hit) return setUrl(hit)
    let live = true
    request(type, style, key, (u) => live && setUrl(u))
    return () => {
      live = false
    }
  }, [key, type, style])
  return url
}

function request(type: FurnitureType, style: FurnitureStyle, key: string, done: (url: string) => void) {
  const entry = waiting.get(key)
  if (entry) entry.done.push(done)
  else waiting.set(key, { type, style, done: [done] })
  if (!scheduled) {
    scheduled = true
    requestAnimationFrame(drain)
  }
}

function drain() {
  scheduled = false
  const next = waiting.entries().next()
  if (next.done) return
  const [key, { type, style, done }] = next.value
  waiting.delete(key)
  let url = ''
  try {
    url = draw(type, style)
  } catch (e) {
    console.warn('Furniture preview failed', e)
  }
  cache.set(key, url)
  done.forEach((d) => d(url))
  if (waiting.size) {
    scheduled = true
    requestAnimationFrame(drain)
  }
}

function setup() {
  const canvas = document.createElement('canvas')
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true })
  renderer.setPixelRatio(1)
  renderer.setSize(W, H, false)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  const scene = new THREE.Scene()
  scene.add(new THREE.HemisphereLight('#ffffff', '#cdbfae', 1.5))
  const key = new THREE.DirectionalLight('#fff6ea', 2.2)
  key.position.set(2, 4, 3)
  scene.add(key)
  const rim = new THREE.DirectionalLight('#dfe8ff', 0.6)
  rim.position.set(-3, 2, -2)
  scene.add(rim)
  const camera = new THREE.PerspectiveCamera(28, W / H, 0.01, 100)
  return { renderer, scene, camera }
}

function draw(type: FurnitureType, style: FurnitureStyle): string {
  ctx ??= setup()
  const { renderer, scene, camera } = ctx
  const [w, d, h] = style.size.map((v) => Math.max(0.5, v) * IN)
  const k = new Kit()
  type.build(k, w, d, h, style.p)
  const parts = k.build()

  const [main, accent] = style.colors
  const finish = style.finish ?? type.finish
  const make = (color: THREE.ColorRepresentation, f: Finish) => new THREE.MeshStandardMaterial({ color, ...FINISH[f] })
  const mats: Record<string, THREE.MeshStandardMaterial> = {
    main: make(main, finish[0]),
    mainShade: make(new THREE.Color(main).multiplyScalar(0.72), finish[0]),
    accent: make(accent, finish[1]),
  }
  const group = new THREE.Group()
  for (const p of parts) {
    let m = mats[p.material]
    if (!m) {
      const [color, roughness, metalness] = FIXED_DEF[p.material] ?? ['#fff6e0', 0.4, 0]
      m = mats[p.material] = new THREE.MeshStandardMaterial({ color, roughness, metalness })
    }
    group.add(new THREE.Mesh(p.geometry, m))
  }
  scene.add(group)

  // Framed from the front-right and above (rugs from higher up), filling the picture.
  const box = new THREE.Box3().setFromObject(group)
  const sphere = box.getBoundingSphere(new THREE.Sphere())
  const dir = (type.flat ? new THREE.Vector3(0.35, 1.4, 0.9) : new THREE.Vector3(0.75, 0.55, 1)).normalize()
  const fit = sphere.radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2))
  camera.position.copy(sphere.center).addScaledVector(dir, fit * 0.92)
  camera.near = fit / 50
  camera.far = fit * 4
  camera.updateProjectionMatrix()
  camera.lookAt(sphere.center)

  renderer.setClearColor(0x000000, 0)
  renderer.clear()
  renderer.render(scene, camera)
  const url = renderer.domElement.toDataURL('image/png')

  scene.remove(group)
  parts.forEach((p) => p.geometry.dispose())
  Object.values(mats).forEach((m) => m.dispose())
  return url
}
