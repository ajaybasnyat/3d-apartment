import { useEffect, useMemo, useRef, type Ref, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { NO_PICK } from './doorInteraction'
import { patchInterior } from './fillLight'

/** How the avatar is moving this frame: stride phase (radians) and pace (0 standing … 1 walking). */
export interface AvatarMotion {
  stride: number
  pace: number
}

/** The follow-mode avatar's height, to the top of her hair (m): 5 ft. */
export const AVATAR_HEIGHT = 1.524

/** She's 29 voxels tall; everything below is in voxels. She faces -z. */
const VOXELS_TALL = 29
const V = AVATAR_HEIGHT / VOXELS_TALL

/** A small flat palette, like an 8-bit sprite. */
const C = {
  skin: '#8a5a3c',
  hair: '#1a110c', // very dark brown, almost black
  top: '#d8d4cc',
  topShade: '#bdb8ae',
  jeans: '#45608a',
  jeansDark: '#384f73',
  shoes: '#f4f2ec',
  soles: '#c9c3b8',
  eye: '#1a1210',
  white: '#ffffff',
  blush: '#d9776c',
  mouth: '#5a2a22',
}

/** A block: [x0, x1, y0, y1, z0, z1, colour]. */
type Block = [number, number, number, number, number, number, string]

/** Merges blocks into one geometry with a colour per block. */
function blocks(list: Block[]): THREE.BufferGeometry {
  const parts = list.map(([x0, x1, y0, y1, z0, z1, color]) => {
    const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
    const c = new THREE.Color(color)
    const n = g.attributes.position.count
    const cols = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) c.toArray(cols, i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3))
    return g
  })
  const merged = mergeGeometries(parts)!
  parts.forEach((g) => g.dispose())
  return merged
}

/** A block on one side (s = -1 left, 1 right), x given as distances from the middle. */
function side(s: number, a: number, b: number, y0: number, y1: number, z0: number, z1: number, color: string): Block {
  return s < 0 ? [-b, -a, y0, y1, z0, z1, color] : [a, b, y0, y1, z0, z1, color]
}

// Pivots (voxels): hips, shoulders, neck, eyes.
const HIP_Y = 12
const SHOULDER_Y = 21
const NECK_Y = 22
const EYE_Y = 25.2

/**
 * An 8-bit style girl made of blocks, 5 ft tall with brown skin and slim proportions: a small square
 * head (about a quarter of her height) with near-black hair painted on, a straight fringe and even
 * shoulder-length ends; pixel eyes, blush and a little mouth; a plain t-shirt, jeans and white sneakers. Flat
 * colours, flat shading. Her limbs swing in a stiff toy-like stride, she sways a little, and blinks.
 */
export function Avatar({ ref, motion }: { ref: Ref<THREE.Group>; motion: RefObject<AvatarMotion> }) {
  const mat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true })
    patchInterior(m)
    return m
  }, [])
  useEffect(() => () => mat.dispose(), [mat])

  const shapes = useMemo(() => {
    const leg = (s: number) =>
      blocks([
        // Jeans from the hip down, then a sneaker with a pale sole, toe sticking forward.
        side(s, 0.5, 2.5, 2 - HIP_Y, 12 - HIP_Y, -1, 1, C.jeans),
        side(s, 0.5, 2.5, 1 - HIP_Y, 2 - HIP_Y, -2, 1, C.shoes),
        side(s, 0.5, 2.5, 0 - HIP_Y, 1 - HIP_Y, -2, 1, C.soles),
      ])
    const arm = (s: number) =>
      blocks([
        // Short sleeve, then a plain skin arm, like a sprite.
        side(s, 3, 4.4, 19 - SHOULDER_Y, 21 - SHOULDER_Y, -0.7, 0.7, C.top),
        side(s, 3, 4.4, 12.5 - SHOULDER_Y, 19 - SHOULDER_Y, -0.7, 0.7, C.skin),
      ])
    // The head: a 6 × 7 × 6 block of voxels with the hair painted on, like an 8-bit sprite (so the
    // hair adds no bulk). Drawn in its own frame, the neck at 0. Only the hair falling below the
    // head is an extra layer, flush with the back.
    const h = (y: number) => y - NECK_Y
        const head: Block[] = []
    for (let ix = -3; ix < 3; ix++)
      for (let iy = 22; iy < 29; iy++)
        for (let iz = -3; iz < 3; iz++) {
          const side = ix === -3 || ix === 2
          const front = iz === -3
          const surface = side || front || iz === 2 || iy === 22 || iy === 28
          if (!surface) continue
          const hair =
            iy === 28 || // top
            iz === 2 || // back
            (side && iy >= 23) || // sides, and the strands framing the face
            (front && iy >= 27) // a straight fringe
          const color = hair ? C.hair : C.skin
          head.push([ix, ix + 1, h(iy), h(iy + 1), iz, iz + 1, color])
        }
    // Hair falling past the jaw to the shoulders: one even layer behind and beside the neck,
    // flush with the back of the head, with a straight bottom edge.
    head.push(
      [-3, 3, h(20), h(22), 2.4, 3, C.hair],
      [-3, -2.4, h(21), h(22), -1, 2.4, C.hair],
      [2.4, 3, h(21), h(22), -1, 2.4, C.hair],
    )
    // Face (a 4-wide window between the framing strands): blush and a little smile, just proud of it.
    head.push(
      [-2, -1.3, h(23.6), h(24.1), -3.1, -3, C.blush],
      [1.3, 2, h(23.6), h(24.1), -3.1, -3, C.blush],
      [-0.5, 0.5, h(23), h(23.4), -3.1, -3, C.mouth],
    )
    // Eyes in their own frame (so they can blink), centred on EYE_Y: pixel eyes with a glint.
    const e = (y: number) => y - EYE_Y
    const eyes: Block[] = [
      [-1.9, -0.7, e(24.4), e(26), -3.12, -3, C.eye],
      [0.7, 1.9, e(24.4), e(26), -3.12, -3, C.eye],
      [-1.2, -0.7, e(25.4), e(25.9), -3.18, -3.12, C.white],
      [1.4, 1.9, e(25.4), e(25.9), -3.18, -3.12, C.white],
    ]
    return {
      legL: leg(-1),
      legR: leg(1),
      armL: arm(-1),
      armR: arm(1),
      body: blocks([
        // Jeans at the waist, then the t-shirt with a slightly darker hem row, and a short neck.
        [-2.75, 2.75, 12, 14, -1.5, 1.5, C.jeansDark],
        [-3, 3, 14, 15, -1.5, 1.5, C.topShade],
        [-3, 3, 15, 21, -1.5, 1.5, C.top],
        [-1, 1, 21, 22.2, -1, 1, C.skin],
      ]),
      head: blocks(head),
      eyes: blocks(eyes),
    }
  }, [])
  useEffect(() => () => Object.values(shapes).forEach((g) => g.dispose()), [shapes])

  const legL = useRef<THREE.Group>(null)
  const legR = useRef<THREE.Group>(null)
  const armL = useRef<THREE.Group>(null)
  const armR = useRef<THREE.Group>(null)
  const head = useRef<THREE.Group>(null)
  const body = useRef<THREE.Group>(null)
  const eyes = useRef<THREE.Group>(null)
  const blink = useRef({ next: 2 + Math.random() * 3, until: 0 })

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const { stride, pace } = motion.current ?? { stride: 0, pace: 0 }
    const swing = Math.sin(stride) * 0.6 * pace
    if (legL.current) legL.current.rotation.x = swing
    if (legR.current) legR.current.rotation.x = -swing
    if (armL.current) armL.current.rotation.x = -swing
    if (armR.current) armR.current.rotation.x = swing
    // A little toy-like waddle when walking, a gentle sway standing.
    if (body.current) body.current.rotation.z = Math.sin(stride) * 0.04 * pace
    if (head.current) head.current.rotation.z = Math.sin(t * 0.9) * 0.04 * (1 - pace)
    const b = blink.current
    if (t > b.next) {
      b.until = t + 0.12
      b.next = t + 2.5 + Math.random() * 3.5
    }
    if (eyes.current) eyes.current.scale.y = t < b.until ? 0.15 : 1
  })

  return (
    <group ref={ref} userData={{ [NO_PICK]: true }}>
      <group ref={body} scale={V}>
        <group ref={legL} position={[0, HIP_Y, 0]}>
          <mesh material={mat} geometry={shapes.legL} castShadow />
        </group>
        <group ref={legR} position={[0, HIP_Y, 0]}>
          <mesh material={mat} geometry={shapes.legR} castShadow />
        </group>
        <mesh material={mat} geometry={shapes.body} castShadow />
        <group ref={armL} position={[0, SHOULDER_Y, 0]}>
          <mesh material={mat} geometry={shapes.armL} castShadow />
        </group>
        <group ref={armR} position={[0, SHOULDER_Y, 0]}>
          <mesh material={mat} geometry={shapes.armR} castShadow />
        </group>
        <group ref={head} position={[0, NECK_Y, 0]}>
          <mesh material={mat} geometry={shapes.head} castShadow />
          <group ref={eyes} position={[0, EYE_Y - NECK_Y, 0]}>
            <mesh material={mat} geometry={shapes.eyes} />
          </group>
        </group>
      </group>
    </group>
  )
}

