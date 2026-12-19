import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { ResolvedModel } from '../model/types'
import type { Look } from './timeOfDay'


type Surroundings = NonNullable<ResolvedModel['surroundings']>

/**
 * What you see out of the windows, modelled in the same illustrated, flat-shaded style as the
 * apartment. The layout is measured off the leasing site map (unit 477 on the 4th floor of a
 * 5-storey block, a U-shaped courtyard between 6-storey wings, a drive with a planted oval
 * island, then a two-storey parking deck); materials and planting follow the architect's
 * rendering of the courtyard; past the parking deck (a pine line, a bank down to the road, woods
 * across it, Embassy Row NE to the north) comes from a Google Maps aerial (data/site-aerial.png).
 *
 * Authored in a local frame centred on the outside face of the window wall:
 * x runs along the wall (+x is on your left as you look out), y is up with the apartment's
 * floor at 0, and z points straight out of the windows. Units are meters.
 */
export function Exterior({ s, look }: { s: Surroundings; look: Look }) {
  const { scenery, sky, clouds } = useMemo(() => buildExterior(s), [s])
  useEffect(
    () => () => {
      scenery.dispose()
      sky.dispose()
      clouds.dispose()
    },
    [scenery, sky, clouds],
  )

  // The scenery takes soft light from the sky above and the ground below (its own, so the
  // interior's daylight can come only through the windows), and casts and catches shadows.
  const outdoor = useMemo(() => {
    const uniforms = { uSkyAmb: { value: new THREE.Color() }, uGroundAmb: { value: new THREE.Color() } }
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.92 })
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms)
      sh.fragmentShader =
        'uniform vec3 uSkyAmb;\nuniform vec3 uGroundAmb;\n' +
        sh.fragmentShader.replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
  {
    vec3 wn = inverseTransformDirection(normal, viewMatrix);
    reflectedLight.indirectDiffuse += mix(uGroundAmb, uSkyAmb, wn.y * 0.5 + 0.5) * BRDF_Lambert(material.diffuseColor);
  }`,
        )
    }
    mat.customProgramCacheKey = () => 'outdoor'
    return { mat, uniforms }
  }, [])
  useEffect(() => () => outdoor.mat.dispose(), [outdoor])

  // Sky gradient for this time of day, painted onto the dome's vertices.
  useEffect(() => {
    outdoor.uniforms.uSkyAmb.value.set(look.skyLight).multiplyScalar(OUTDOOR_AMBIENT * look.outdoor)
    outdoor.uniforms.uGroundAmb.value.set(look.groundLight).multiplyScalar(OUTDOOR_AMBIENT * look.outdoor)
    const pos = sky.attributes.position
    const col = sky.attributes.color as THREE.BufferAttribute
    const h = new THREE.Color(look.horizon)
    const z = new THREE.Color(look.zenith)
    const c = new THREE.Color()
    for (let i = 0; i < pos.count; i++) {
      const t = Math.max(0, pos.getY(i) / SKY_RADIUS)
      c.copy(h).lerp(z, Math.pow(t, 0.6))
      col.setXYZ(i, c.r, c.g, c.b)
    }
    col.needsUpdate = true
  }, [look, sky, outdoor])

  const [cx, cz] = s.centre
  const angle = Math.atan2(s.outward[0], s.outward[1])
  return (
    <>
      <group position={[cx, 0, cz]} rotation={[0, angle, 0]}>
        <mesh geometry={scenery} material={outdoor.mat} castShadow receiveShadow />
        <mesh geometry={clouds}>
          <meshBasicMaterial color={look.clouds} />
        </mesh>
      </group>
      <mesh geometry={sky} position={[cx, 0, cz]}>
        <meshBasicMaterial vertexColors side={THREE.BackSide} fog={false} depthWrite={false} />
      </mesh>
    </>
  )
}

/** Sky and ground light on the scenery at full strength (scaled by the time of day). */
const OUTDOOR_AMBIENT = 1.45
const SKY_RADIUS = 800

// ——— site plan calibration ———
// Coordinates below are read straight off the leasing site map (unit selector screenshot):
// px = map pixels. Unit 477 is 48 px wide for 19 ft, so 1 px ≈ 0.4 ft. Its window wall is at
// map x = 90 and its centre at map y = 269; map +y is south, which is on your right looking out.
const PX = 0.4 * 0.3048
/** Along the window wall (+ = left / north). */
const X = (py: number) => (269 - py) * PX
/** Straight out of the windows (east). */
const Z = (px: number) => (px - 90) * PX
// The Google aerial (data/site-aerial.png) is registered to the site map by the parking deck:
// its east edge is at aerial x 878 (site Z(790)) and it runs aerial y 103–472 (site X(37)–X(610)).
const AERIAL_SCALE = 1.55 // site-map px per aerial px
/** East of the deck: aerial x → our z. */
const A = (ax: number) => Z(790 + (ax - 878) * AERIAL_SCALE)
/** Within the deck's span: aerial x → our z (deck west edge at aerial x 652). */
const AZ = (ax: number) => Z(383 + (ax - 652) * ((790 - 383) / (878 - 652)))
/** Aerial y (south +) → our x. */
const AY = (ay: number) => X(37 + (ay - 103) * AERIAL_SCALE)

// ——— palette (from the architect's rendering) ———
const C = {
  grass: '#a3b574',
  beds: '#7f9a5c',
  pavers: '#dad4c8',
  paversDark: '#b9b2a5',
  wood: '#a4876a',
  timber: '#5a4636',
  asphalt: '#8a8c90',
  asphaltDark: '#5d5f63',
  stripe: '#f2f0ea',
  concrete: '#d2cfc8',
  concreteLight: '#dfdcd5',
  concreteShade: '#a9a6a0',
  brick: '#b8ab97',
  panel: '#ecebe6',
  trim: '#55595e',
  glass: '#3f4c56',
  balconyGlass: '#9db2b5',
  railing: '#26282b',
  trunk: '#6b5442',
  birch: '#e8e4dc',
  lounger: '#f1efe9',
  lavender: '#8f7db8',
  hedge: '#5f7a48',
  walk: '#e4e0d8',
  coping: '#ece8df',
  paverMid: '#b0ada7',
  gabionWall: '#8f897f',
  grassOrn: '#cfc58e',
  yellow: '#dcc248',
  redShrub: '#9a4a3a',
  chair: '#3a3c40',
  umbrella: '#e9e2d3',
  stringLight: '#ffe7a0',
  lineYellow: '#e2c25a',
  bank: '#b98a62',
  pole: '#6a5646',
  wire: '#2e2e2e',
}
const LEAVES = [
  '#5f7d4a', '#5f7d4a', '#4f6d3f', '#6e8a4f', '#4f6d3f', '#6e8a4f', // mostly green…
  '#d48a3c', '#c4643a', '#dcb04c', '#a94a37', // …with autumn colour
]
const GREENS = ['#5f7d4a', '#4f6d3f', '#6e8a4f', '#58764a']
const AUTUMN = ['#c97a3a', '#d9a441', '#b9542f', '#c98f3e', '#6e8a4f', '#5f7d4a', '#a8442f', '#dcb04c']
const PINE = ['#3f5c3a', '#456340', '#36522f', '#4d6a44']
const STRAW = ['#a8784e', '#b98a62', '#9a6c46']
const STONES = ['#c9c1b2', '#b5ad9f', '#d8d1c3', '#a39b8d', '#bfb7a8']
const BIRCH_LEAVES = ['#c9bd5c', '#b5b860', '#d8b54e', '#a7b565']
const CARS = ['#ecebe6', '#2b2d31', '#9ea2a7', '#7d2328', '#30496a', '#cbc6ba', '#4d5d4a', '#bfc3c7']

/** Building faces, for placing windows and balconies in face-local (u along, n outwards) terms. */
type Face = { normal: '+x' | '-x' | '+z'; at: number }

function buildExterior(s: Surroundings) {
  const rand = mulberry32(20261128)
  const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)]
  const parts: THREE.BufferGeometry[] = []

  const add = (
    geo: THREE.BufferGeometry,
    color: string,
    x: number,
    y: number,
    z: number,
    rotY = 0,
    scale?: [number, number, number],
  ) => {
    const g = geo.index ? geo.toNonIndexed() : geo
    if (g !== geo) geo.dispose()
    g.deleteAttribute('uv')
    g.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY),
        new THREE.Vector3(...(scale ?? [1, 1, 1])),
      ),
    )
    const c = new THREE.Color(color)
    const n = g.attributes.position.count
    const col = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    parts.push(g)
  }
  /** Axis-aligned box spanning [x0,x1] × [y0,y1] × [z0,z1] (any order). */
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: string): void => {
    const [ax, bx] = x0 < x1 ? [x0, x1] : [x1, x0]
    const [az, bz] = z0 < z1 ? [z0, z1] : [z1, z0]
    // Long thin strips (road lines, kerbs, wires) go in short lengths: a single sliver hundreds
    // of meters long and centimeters thin gets clipped badly near the camera, and the GPU
    // smears it into a dotted line across the room.
    const thin = Math.min(y1 - y0, Math.min(bx - ax, bz - az)) < 1
    const LEN = 20
    if (thin && bx - ax > LEN * 1.5) {
      const n = Math.ceil((bx - ax) / LEN)
      for (let i = 0; i < n; i++) box(ax + ((bx - ax) * i) / n, ax + ((bx - ax) * (i + 1)) / n, y0, y1, az, bz, color)
      return
    }
    if (thin && bz - az > LEN * 1.5) {
      const n = Math.ceil((bz - az) / LEN)
      for (let i = 0; i < n; i++) box(ax, bx, y0, y1, az + ((bz - az) * i) / n, az + ((bz - az) * (i + 1)) / n, color)
      return
    }
    add(new THREE.BoxGeometry(bx - ax, y1 - y0, bz - az), color, (ax + bx) / 2, (y0 + y1) / 2, (az + bz) / 2)
  }
  /** Box on a building face: u along the face, n out from it. */
  const fbox = (f: Face, u0: number, u1: number, y0: number, y1: number, n0: number, n1: number, color: string) => {
    if (f.normal === '+z') box(u0, u1, y0, y1, f.at + n0, f.at + n1, color)
    else if (f.normal === '+x') box(f.at + n0, f.at + n1, y0, y1, u0, u1, color)
    else box(f.at - n0, f.at - n1, y0, y1, u0, u1, color)
  }

  const S = s.storeyHeight
  const G = -(s.floor - 1) * S // ground level, relative to the apartment floor
  const ourRoof = G + s.storeys * S
  const WING_STOREYS = 6 // the wings either side are a storey taller (rendering)
  const wingRoof = G + WING_STOREYS * S
  const hw = s.wallLength / 2 + 0.3 // half-width of this unit's slot in the facade

  // ——— ground: site level up to the bank east of the deck, then down at road level ———
  const ROAD_DROP = 2.4 // the road east of the deck runs below the site (clay bank in the aerial)
  const bankFoot = A(973)
  box(-500, 500, G - 0.4, G - 0.02, -80, A(943), C.grass)
  box(-500, 500, G - ROAD_DROP - 0.4, G - ROAD_DROP - 0.02, bankFoot, 700, C.grass)

  // ——— our block (units 469–479): tan brick, white window surrounds, white top storey ———
  const blockL = X(165) // meets the north wing
  const blockR = X(497) // meets the south wing
  const back = -16
  box(blockR, blockL, G, -0.3, back, 0, C.brick) // floors below us
  box(-hw, hw, S - 0.35, ourRoof, back, 0, C.brick) // above
  box(hw, blockL, G, ourRoof, back, 0, C.brick) // either side
  box(blockR, -hw, G, ourRoof, back, 0, C.brick)
  box(blockR, blockL, ourRoof, ourRoof + 0.7, back, 0.25, C.trim) // dark parapet cap
  const ours: Face = { normal: '+z', at: 0 }
  fbox(ours, blockR, blockL, ourRoof - S + 0.1, ourRoof, 0, 0.03, C.panel) // white top storey
  fbox(ours, blockR, blockL, G + S - 0.2, G + S + 0.05, 0, 0.18, C.trim) // band above it
  for (let u = blockR + 2; u < blockL - 1.5; u += 3.2) fbox(ours, u, u + 2.6, G + 0.15, G + S - 0.4, 0, 0.12, C.glass)
  // Units stacked above and below ours, and our neighbours: slider + window, mirrored alternately.
  const unitW = 19 * 0.3048
  for (let k = -4; k <= 2; k++) {
    const c = k * unitW
    if (c - unitW / 2 < blockR || c + unitW / 2 > blockL) continue
    const m = k % 2 === 0 ? 1 : -1
    for (let f = 1; f < s.storeys; f++) {
      if (k === 0 && f === s.floor - 1) continue // that's us
      const y = G + f * S
      fbox(ours, c + m * 0.25, c + m * 2.55, y - 0.05, y + 2.5, 0, 0.04, C.panel) // white surrounds
      fbox(ours, c - m * 0.45, c - m * 2.55, y + 0.84, y + 2.5, 0, 0.04, C.panel)
      fbox(ours, c + m * 0.4, c + m * 2.4, y + 0.1, y + 2.35, 0, 0.06, C.glass) // slider
      fbox(ours, c + m * 0.3, c + m * 2.5, y + 0.02, y + 0.1, 0, 0.18, C.panel) // ledge
      fbox(ours, c + m * 0.35, c + m * 2.45, y + 0.1, y + 1.17, 0.09, 0.14, C.railing) // Juliet rail
      fbox(ours, c - m * 0.6, c - m * 2.4, y + 0.99, y + 2.35, 0, 0.06, C.glass) // window (sill just above the counter)
      fbox(ours, c - m * 0.5, c - m * 2.5, y + 0.91, y + 0.99, 0, 0.12, C.panel)
    }
    fbox(ours, c + unitW / 2 - 0.12, c + unitW / 2 + 0.12, G + S, ourRoof, 0, 0.1, C.trim) // party-wall reveal
  }

  // ——— the wings (6 storeys): tan brick, white panel bays, dark balcony stacks ———
  const wing = (x0: number, x1: number, z1: number, courtyard: Face, endFace: Face, endFrom: number, endTo: number) => {
    box(x0, x1, G, wingRoof, back, z1, C.brick)
    box(x0 - 0.3, x1 + 0.3, wingRoof, wingRoof + 0.8, back, z1 + 0.3, C.trim)
    facade(courtyard, 0.8, z1 - 0.8, true)
    facade(endFace, endFrom, endTo, false)
  }
  /** Window columns up a face; every other one is a balcony stack (if balconies). */
  function facade(f: Face, from: number, to: number, balconies: boolean) {
    const bay = 3.4
    let col = 0
    for (let u = from; u + bay <= to + 0.01; u += bay, col++) {
      const mid = u + bay / 2
      const stack = balconies && col % 2 === 1
      if (col % 3 === 0) fbox(f, u + 0.15, u + bay - 0.15, G + S, wingRoof, 0, 0.12, C.panel) // white bay
      fbox(f, u + 0.2, u + bay - 0.2, G + 0.1, G + S - 0.3, 0, 0.08, C.glass) // storefront
      for (let fl = 1; fl < WING_STOREYS; fl++) {
        const y = G + fl * S
        if (stack) {
          fbox(f, mid - 1.4, mid + 1.4, y + 0.1, y + S - 0.1, 0, 0.14, C.trim)
          fbox(f, mid - 1.1, mid + 0.4, y + 0.15, y + 2.4, 0, 0.2, C.glass)
          fbox(f, mid - 1.5, mid + 1.5, y - 0.05, y + 0.12, 0, 1.5, C.panel) // slab
          fbox(f, mid - 1.5, mid + 1.5, y + 0.12, y + 1.05, 1.42, 1.5, C.balconyGlass)
          fbox(f, mid - 1.52, mid + 1.52, y + 1.05, y + 1.12, 1.4, 1.52, C.railing)
        } else {
          fbox(f, mid - 0.75, mid + 0.75, y + 0.7, y + 2.45, 0, 0.18, C.glass)
          fbox(f, mid - 0.85, mid + 0.85, y + 0.62, y + 0.7, 0, 0.24, C.panel)
        }
      }
    }
  }
  // North wing (units 401–404), on the left; south wing (units 462–464), on the right.
  wing(X(165), X(165) + 30, Z(247), { normal: '-x', at: X(165) }, { normal: '+z', at: Z(247) }, X(165), X(165) + 30)
  wing(X(500) - 30, X(500), Z(270), { normal: '+x', at: X(500) }, { normal: '+z', at: Z(270) }, X(500) - 30, X(500))

  // ——— courtyard garden (as in the architect's rendering) ———
  const top = G + 0.04
  const gardenL = X(195) // north edge (the café terrace is beyond it, by the north wing)
  const gardenR = X(482)
  const garden1 = Z(222) // its front edge: a long low wall with pale coping, facing the motor court
  const walk0 = X(342) // the centre walk, straight out from the building to the island boardwalk
  const walk1 = X(362)
  box(X(165), X(500), G - 0.1, top, 0, garden1, C.pavers)
  box(gardenL, gardenR, top, top + 0.06, 0.6, garden1 - 0.4, C.beds)
  // Lawns either side of the centre walk.
  box(X(205), X(318), top + 0.06, top + 0.09, Z(118), Z(208), C.grass)
  box(X(388), X(474), top + 0.06, top + 0.09, Z(118), Z(208), C.grass)
  // Light concrete walks: the centre walk, and side walks along both wings.
  box(walk0, walk1, top, top + 0.1, 0, garden1, C.walk)
  box(X(165), X(178), top, top + 0.1, 0, Z(260), C.walk)
  box(X(488), X(500), top, top + 0.1, 0, Z(270), C.walk)
  box(X(205), X(318), top, top + 0.1, Z(104), Z(112), C.walk) // cross walk by the building
  box(X(388), X(474), top, top + 0.1, Z(104), Z(112), C.walk)
  // Front wall with coping, open where the centre walk passes through.
  for (const [a, b] of [[gardenL, walk0], [walk1, gardenR]]) {
    box(a, b, top, top + 0.42, garden1 - 0.4, garden1, C.coping)
    // Lavender and red-leaf shrubs massed behind the wall.
    for (let x = Math.min(a, b) + 0.6; x < Math.max(a, b) - 0.4; x += 0.9) {
      flowers(x, top + 0.06, garden1 - 0.9 - rand() * 0.6, rand() < 0.7 ? C.lavender : C.redShrub, 0.45)
    }
  }
  // Lavender and grasses edging the lawns.
  for (const [a, b] of [[X(205), X(318)], [X(388), X(474)]]) {
    for (let x = Math.min(a, b) + 0.4; x < Math.max(a, b); x += 0.8) {
      flowers(x, top + 0.06, Z(214) + rand() * 0.4, pick([C.lavender, C.lavender, C.grassOrn, C.yellow]), 0.38)
    }
  }
  // One big timber pergola over the centre walk, with string lights and dining tables.
  {
    const a = X(323)
    const b = X(381)
    const z0 = Z(128)
    const z1 = Z(193)
    box(a, b, top, top + 0.1, z0, z1, C.walk)
    for (const px of [a, walk0 + 0.2, walk1 - 0.2, b]) {
      for (let pz = z0; pz <= z1 + 0.01; pz += (z1 - z0) / 2) box(px - 0.13, px + 0.13, top, top + 3.0, pz - 0.13, pz + 0.13, C.timber)
    }
    for (const pz of [z0, z1]) box(a - 0.3, b + 0.3, top + 2.85, top + 3.1, pz - 0.12, pz + 0.12, C.timber)
    for (const px of [a, b]) box(px - 0.12, px + 0.12, top + 2.85, top + 3.1, z0 - 0.3, z1 + 0.3, C.timber)
    for (let x = Math.min(a, b) - 0.2; x < Math.max(a, b) + 0.2; x += 0.5) box(x - 0.05, x + 0.05, top + 3.1, top + 3.22, z0 - 0.4, z1 + 0.4, C.timber)
    for (let x = Math.min(a, b); x < Math.max(a, b); x += 1.1) {
      for (let z = z0 + 0.6; z < z1; z += 1.3) box(x - 0.05, x + 0.05, top + 2.95, top + 3.03, z - 0.05, z + 0.05, C.stringLight)
    }
    for (const tx of [(a + walk0) / 2, (walk1 + b) / 2]) {
      for (const tz of [z0 + 1.6, (z0 + z1) / 2, z1 - 1.6]) diningSet(tx, top + 0.1, tz)
    }
  }
  // Adirondack chairs in pairs on the lawns (the marks on the site map).
  for (const [px, py] of [[170, 255], [176, 247], [150, 290], [154, 303], [176, 400], [180, 412], [150, 450], [156, 458]]) {
    chair(X(py), top + 0.09, Z(px), Math.PI + (rand() - 0.5) * 0.8)
  }
  // White-trunked birches throughout, in autumn colour.
  for (const [px, py, h] of [
    [112, 200, 7.5], [208, 212, 7], [104, 318, 6.5], [212, 318, 7.2], [104, 398, 7],
    [212, 392, 7.5], [120, 470, 6.8], [205, 470, 7], [150, 232, 6.2], [140, 440, 6.4],
  ]) {
    birch(X(py), top, Z(px), h)
  }
  for (let x = X(205); x > X(478); x -= 2.2) if (x > walk0 + 1 || x < walk1 - 1) shrub(x, top, Z(99), 0.8)

  // ——— café terrace at the corner of the north wing, with umbrellas ———
  box(X(165), gardenL, top, top + 0.1, Z(150), Z(247), C.pavers)
  for (const [x, z] of [[X(172), Z(170)], [X(185), Z(195)], [X(172), Z(220)], [X(185), Z(240)]]) {
    add(new THREE.CylinderGeometry(0.45, 0.45, 0.05, 10), C.chair, x, top + 0.82, z)
    box(x - 0.04, x + 0.04, top + 0.1, top + 2.3, z - 0.04, z + 0.04, C.chair)
    add(new THREE.ConeGeometry(1.1, 0.45, 8), C.umbrella, x, top + 2.4, z)
    for (let i = 0; i < 3; i++) chair(x + Math.cos(i * 2.1) * 0.85, top + 0.1, z + Math.sin(i * 2.1) * 0.85, i * 2.1 + Math.PI / 2, true)
  }

  // ——— motor court: a drive-around of patchwork grey pavers looping round a planted island ———
  const road0 = Z(315) // the street proper starts here
  const road1 = Z(375)
  const court: Array<[number, number]> = [
    [X(165), garden1], [X(500), garden1], [X(500), Z(270)], [X(500) - 4, road0], [X(165) + 4, road0], [X(165), Z(247)],
  ]
  // The island: front edge on the street, sides angled back towards the garden.
  const iL = X(258)
  const iR = X(418)
  const i0 = Z(270)
  const island: Array<[number, number]> = [
    [iL - 2.2, i0], [iR + 2.2, i0], [iR, road0 - 0.3], [iL, road0 - 0.3],
  ]
  prism(court, G - 0.1, G + 0.05, C.paverMid)
  const PAVERS = ['#c9c6c0', '#b3b0aa', '#a19e99', '#d6d3cd', '#8f8c88', '#bdb9b2']
  for (let x = X(500); x < X(165); x += 1.35) {
    for (let z = garden1 + 0.1; z < road0; z += 0.9) {
      const cx = x + 0.67
      const cz = z + 0.45
      if (!inside(court, cx, cz) || inside(island, cx, cz)) continue
      box(x + 0.03, x + 1.32, G + 0.05, G + 0.07, z + 0.03, z + 0.87, pick(PAVERS))
    }
  }
  // Pale band where the centre walk crosses the court to the boardwalk.
  box(walk0, walk1, G + 0.05, G + 0.08, garden1, i0, C.walk)
  // Island: pale kerb, planting, rock mounds, grasses, lavender, yellow flowers, two birches.
  prism(island, G, G + 0.4, C.coping)
  prism(island.map(([x, z]) => [x + Math.sign((iL + iR) / 2 - x) * 0.3, z + (z < (i0 + road0) / 2 ? 0.3 : -0.3)]), G + 0.4, G + 0.45, C.beds)
  for (const side of [1, -1]) {
    const mid = (iL + iR) / 2 + side * 5.2
    // Mounded heaps of small stones.
    for (let k = 0; k < 70; k++) {
      const a = rand() * Math.PI * 2
      const r = Math.sqrt(rand())
      const x = mid + Math.cos(a) * r * 3.4
      const z = (i0 + road0) / 2 + 0.3 + Math.sin(a) * r * 1.2
      const size = 0.18 + rand() * 0.2
      const y = G + 0.42 + (1 - r * r) * 0.55 * rand()
      add(new THREE.IcosahedronGeometry(size, 0), pick(STONES), x, y, z, rand() * 6, [1, 0.7, 1])
    }
    // Gabion stone walls either side of the boardwalk, on the street.
    box((iL + iR) / 2 + side * 1.3, (iL + iR) / 2 + side * 5.2, G, G + 0.75, road0 - 0.9, road0 - 0.3, C.gabionWall)
    for (let k = 0; k < 9; k++) {
      const x = mid + (rand() - 0.5) * 8
      const z = i0 + 0.7 + rand() * (road0 - i0 - 1.6)
      flowers(x, G + 0.45, z, pick([C.lavender, C.grassOrn, C.grassOrn, C.yellow]), 0.5)
    }
  }
  birch((iL + iR) / 2 + 6.8, G + 0.45, i0 + 1.3, 7)
  birch((iL + iR) / 2 - 7.3, G + 0.45, i0 + 1.8, 6.4)
  box(walk0, walk1, G + 0.02, G + 0.5, i0, road0 - 0.2, C.wood) // boardwalk through the island
  for (let z = i0 + 0.2; z < road0 - 0.2; z += 0.3) box(walk0, walk1, G + 0.5, G + 0.51, z, z + 0.03, C.timber)

  // ——— the street, then a sidewalk with street trees along the deck ———
  box(-120, 120, G - 0.1, G + 0.02, road0, road1, C.asphalt)
  box(-120, 120, G - 0.1, G + 0.08, road0 - 0.15, road0, C.coping) // kerb
  for (let x = -116; x < 120; x += 6) {
    if (Math.abs(x - (walk0 + walk1) / 2) < 4) continue
    box(x, x + 3, G + 0.02, G + 0.035, (road0 + road1) / 2 - 0.07, (road0 + road1) / 2 + 0.07, C.lineYellow)
  }
  for (let z = road0 + 0.3; z < road1 - 0.3; z += 0.9) box(walk0 - 0.3, walk1 + 0.3, G + 0.02, G + 0.035, z, z + 0.45, C.stripe)
  box(-120, 120, G - 0.1, G + 0.12, road1, Z(383), C.pavers)
  for (let x = -60; x < 40; x += 8.5) tree(x + rand() * 1.5, G + 0.12, (road1 + Z(383)) / 2, 4.5 + rand() * 1.2, false)

  // ——— the two-storey parking deck: covered ground level + open roof deck ———
  const dL = X(37)
  const dR = X(610)
  const d0 = Z(383)
  const d1 = Z(790)
  const deckTop = G + 3.4
  box(dR, dL, G - 0.05, G + 0.03, d0, d1, C.asphaltDark)
  box(dR, dL, deckTop - 0.4, deckTop, d0, d1, C.concrete)
  box(dR, dL, deckTop - 0.42, deckTop - 0.4, d0, d1, C.concreteShade)
  for (const [a, b, c, d] of [
    [dR, dL, d0, d0 + 0.3], [dR, dL, d1 - 0.3, d1], [dR, dR + 0.3, d0, d1], [dL - 0.3, dL, d0, d1],
  ]) {
    box(a, b, deckTop, deckTop + 1.05, c, d, C.concreteLight) // parapet
  }
  box(dR, dL, deckTop - 1.0, deckTop - 0.4, d0, d0 + 0.35, C.concreteLight) // edge beam
  for (let x = dR + 0.5; x <= dL; x += 9.1) {
    for (let z = d0 + 0.5; z <= d1; z += 10.8) box(x - 0.3, x + 0.3, G, deckTop - 0.4, z - 0.3, z + 0.3, C.concreteLight)
  }
  // Stair towers at the near corners.
  for (const x of [dR + 3, dL - 3]) {
    box(x - 3, x + 3, G, deckTop + 3.6, d0 - 0.4, d0 + 5, C.brick)
    box(x - 3.2, x + 3.2, deckTop + 3.6, deckTop + 3.9, d0 - 0.6, d0 + 5.2, C.trim)
    box(x - 1, x + 1, G + 0.5, deckTop + 3, d0 - 0.46, d0 - 0.4, C.glass)
  }
  // Stalls from the map: a row along each long edge and two double rows down the middle.
  const rows: Array<[number, number]> = [
    [d0 + 0.4, Z(424)], [Z(475), Z(518)], [Z(518), Z(560)], [Z(610), Z(655)], [Z(655), Z(700)], [Z(748), d1 - 0.4],
  ]
  const stallW = 2.7
  for (const [za, zb] of rows) {
    for (let x = dR + 7; x + stallW < dL - 7; x += stallW) {
      box(x - 0.06, x + 0.06, deckTop, deckTop + 0.012, za, zb, C.stripe)
      if (rand() < 0.55) car(x + stallW / 2, deckTop, (za + zb) / 2, pick(CARS))
      if (za < Z(500) && rand() < 0.6) car(x + stallW / 2, G, (za + zb) / 2, pick(CARS))
    }
  }
  for (let x = dR + 12; x < dL - 4; x += 18) {
    for (const z of [Z(518), Z(655)]) {
      box(x - 0.09, x + 0.09, deckTop, deckTop + 5.5, z - 0.09, z + 0.09, C.railing)
      box(x - 0.6, x + 0.6, deckTop + 5.4, deckTop + 5.6, z - 0.18, z + 0.18, C.railing)
    }
  }

  // ——— past the deck, from the aerial (north up, deck east edge = aerial x 878) ———
  const roadY = G - ROAD_DROP
  // The bank: level under the pines, then sloping down to the sidewalk at road level.
  bank(-500, 500, Z(790), A(943), bankFoot, G, roadY)
  // A line of tall loblolly pines hugging the deck's east side, the full length of the deck.
  for (let x = AY(118); x > AY(512); x -= 3.6 + rand() * 2.2) {
    const z = A(892) + rand() * (A(935) - A(892))
    if (rand() < 0.82) pine(x, G, z, 17 + rand() * 7)
    else tree(x, G, z, 11 + rand() * 4, false, GREENS)
  }
  // Sidewalk, utility poles with wires, and a curved white rail at the Embassy Row corner.
  box(-140, 140, roadY - 0.05, roadY + 0.12, bankFoot, A(980), C.concrete)
  const poles: number[] = []
  for (let x = AY(-20); x > AY(620); x -= 38) poles.push(x)
  for (const x of poles) {
    box(x - 0.15, x + 0.15, roadY, roadY + 11, A(978) - 0.15, A(978) + 0.15, C.pole)
    box(x - 0.06, x + 0.06, roadY + 10.2, roadY + 10.35, A(978) - 1.2, A(978) + 1.2, C.pole) // crossarm
  }
  for (let k = 0; k + 1 < poles.length; k++) {
    for (const dz of [-1, 1]) box(poles[k + 1], poles[k], roadY + 10.25, roadY + 10.29, A(978) + dz - 0.02, A(978) + dz + 0.02, C.wire)
  }
  for (let t = 0; t < 1; t += 0.1) {
    const a = t * Math.PI / 2
    const x = AY(70) - Math.sin(a) * 8
    const z = A(940) + (1 - Math.cos(a)) * 2
    box(x - 0.5, x + 0.5, G + 0.5, G + 0.6, z - 0.05, z + 0.05, C.panel)
  }
  // The road: two lanes, double yellow centre line, white edge lines.
  const r0 = A(980)
  const r1 = A(1025)
  box(-300, 300, roadY - 0.05, roadY + 0.02, r0, r1, C.asphalt)
  for (const dz of [-0.12, 0.12]) box(-300, 300, roadY + 0.02, roadY + 0.03, (r0 + r1) / 2 + dz - 0.06, (r0 + r1) / 2 + dz + 0.06, C.lineYellow)
  for (const z of [r0 + 0.4, r1 - 0.4]) box(-300, 300, roadY + 0.02, roadY + 0.03, z - 0.06, z + 0.06, C.stripe)
  box(-300, 300, roadY - 0.05, roadY + 0.12, r1, r1 + 0.3, C.coping) // kerb
  // Across Peachtree Dunwoody Rd: one tall band of trees, autumn colour with pines mixed in.
  // In the video it reads as a single skyline of treetops over the deck, sky right above, so it's
  // kept shallow and tall enough that its tops sit above eye level and hide anything behind.
  for (let i = 0; i < 300; i++) {
    const x = -260 + rand() * 520
    const z = r1 + 3 + rand() * 24
    if (rand() < 0.25) pine(x, roadY, z, 21 + rand() * 6)
    else tree(x, roadY, z, 17 + rand() * 8, false, AUTUMN)
  }
  // Embassy Row NE along the north side, with a pavement and trees beyond it.
  const er = AY(25)
  box(er - 5, er + 5, G - 0.08, G + 0.02, -60, A(980), C.asphalt)
  for (const dx of [-0.08, 0.08]) box(er + dx - 0.06, er + dx + 0.06, G + 0.02, G + 0.03, -60, A(975), C.lineYellow)
  box(er - 7, er - 5, G - 0.08, G + 0.12, -60, A(960), C.concrete)
  for (let i = 0; i < 40; i++) tree(er + 8 + rand() * 40, G, -40 + rand() * 150, 10 + rand() * 7, rand() < 0.3, GREENS)
  // South end: the drive curving round the deck, a small white building, rough ground and trees.
  const sd = AY(492)
  box(sd - 3.5, sd + 3.5, G - 0.08, G + 0.02, Z(383), A(905), C.asphalt)
  box(AY(560), AY(523), G, G + 3.6, AZ(740), AZ(805), C.panel)
  box(AY(560) - 0.2, AY(523) + 0.2, G + 3.6, G + 3.8, AZ(740) - 0.2, AZ(805) + 0.2, C.concreteShade)
  for (let i = 0; i < 26; i++) tree(AY(540) - rand() * 40, G, Z(300) + rand() * (A(960) - Z(300)), 10 + rand() * 8, rand() < 0.4, GREENS)


  /** Loblolly pine: a tall bare trunk with a clumpy dark crown at the top. */
  function pine(x: number, y: number, z: number, h: number) {
    add(new THREE.CylinderGeometry(h * 0.014, h * 0.024, h * 0.82, 5), C.trunk, x, y + h * 0.41, z)
    const green = pick(PINE)
    for (let k = 0; k < 4; k++) {
      const r = h * (0.09 + rand() * 0.05)
      add(new THREE.IcosahedronGeometry(1, 0), k === 0 ? green : pick(PINE), x + (rand() - 0.5) * h * 0.16, y + h * (0.66 + rand() * 0.28), z + (rand() - 0.5) * h * 0.16, rand() * 6, [r * 1.3, r * 0.85, r * 1.3])
    }
  }
  /** A cross-section (z, height) extruded from x0 to x1: level at `top` from z0 to z1, then down to `low` at z2. */
  function bank(x0: number, x1: number, z0: number, z1: number, z2: number, top: number, low: number) {
    const shape = new THREE.Shape([
      new THREE.Vector2(z0, low - 0.3), new THREE.Vector2(z2, low - 0.3), new THREE.Vector2(z2, low),
      new THREE.Vector2(z1, top - 0.02), new THREE.Vector2(z0, top - 0.02),
    ])
    const g = new THREE.ExtrudeGeometry(shape, { depth: x1 - x0, bevelEnabled: false })
    g.rotateY(-Math.PI / 2) // shape x → world z, extrusion → world −x
    add(g, C.bank, x1, 0, 0)
    // Pine straw on the slope, in a few tones.
    for (let i = 0; i < 70; i++) {
      const t = rand()
      const z = z1 + t * (z2 - z1)
      const y = top + (low - top) * t
      add(new THREE.IcosahedronGeometry(1, 0), pick(STRAW), -140 + rand() * 280, y, z, rand() * 6, [2 + rand() * 2, 0.15, 1.2 + rand()])
    }
  }

  function tree(x: number, y: number, z: number, h: number, conifer: boolean, palette = LEAVES) {
    const trunkH = h * (conifer ? 0.3 : 0.42)
    add(new THREE.CylinderGeometry(h * 0.025, h * 0.035, trunkH, 5), C.trunk, x, y + trunkH / 2, z)
    if (conifer) {
      add(new THREE.ConeGeometry(h * 0.2, h * 0.78, 7), pick(['#4a6741', '#3f5c3a', '#56734a']), x, y + h * 0.6, z, rand() * 6)
    } else {
      const r = h * 0.3
      add(new THREE.IcosahedronGeometry(1, 1), pick(palette), x, y + h - r * 1.05, z, rand() * 6, [
        r * (0.9 + rand() * 0.25),
        r * 1.12,
        r * (0.9 + rand() * 0.25),
      ])
    }
  }
  /** Multi-stem birch: three slim white trunks and a light, airy canopy. */
  function birch(x: number, y: number, z: number, h: number) {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + rand()
      const lean = 0.35
      const stem = new THREE.CylinderGeometry(0.06, 0.09, h * 0.65, 5)
      stem.rotateZ(Math.cos(a) * 0.12)
      stem.rotateX(Math.sin(a) * 0.12)
      add(stem, C.birch, x + Math.cos(a) * lean, y + h * 0.32, z + Math.sin(a) * lean)
    }
    const leaves = pick(BIRCH_LEAVES)
    for (let i = 0; i < 4; i++) {
      const r = h * (0.1 + rand() * 0.035)
      add(new THREE.IcosahedronGeometry(1, 0), leaves, x + (rand() - 0.5) * 1.8, y + h * (0.68 + rand() * 0.22), z + (rand() - 0.5) * 1.8, rand() * 6, [r, r * 1.25, r])
    }
  }
  /** A low clump of flowers or grasses. */
  function flowers(x: number, y: number, z: number, color: string, size: number) {
    add(new THREE.IcosahedronGeometry(1, 0), color, x, y + size * 0.4, z, rand() * 6, [size, size * 0.8, size])
  }
  /** Round dark bistro table with four chairs. */
  function diningSet(x: number, y: number, z: number) {
    add(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 10), C.chair, x, y + 0.74, z)
    box(x - 0.05, x + 0.05, y, y + 0.74, z - 0.05, z + 0.05, C.chair)
    for (let i = 0; i < 4; i++) chair(x + Math.cos(i * Math.PI / 2) * 0.8, y, z + Math.sin(i * Math.PI / 2) * 0.8, i * Math.PI / 2 + Math.PI / 2, true)
  }
  /** A chair facing `rot`: an Adirondack lounger on the lawn, or an upright dining chair. */
  function chair(x: number, y: number, z: number, rot: number, upright = false) {
    const seat = new THREE.BoxGeometry(0.55, upright ? 0.06 : 0.08, upright ? 0.5 : 0.75)
    seat.translate(0, upright ? 0.45 : 0.35, 0)
    const backrest = new THREE.BoxGeometry(0.55, upright ? 0.45 : 0.7, 0.07)
    if (!upright) backrest.rotateX(-0.45)
    backrest.translate(0, upright ? 0.7 : 0.65, upright ? -0.25 : -0.4)
    const legs = new THREE.BoxGeometry(0.5, upright ? 0.45 : 0.35, upright ? 0.45 : 0.65)
    legs.translate(0, upright ? 0.22 : 0.17, 0)
    for (const g of [seat, backrest, legs]) add(g, C.chair, x, y, z, rot)
  }
  /** Flat polygon slab (points in local x, z) from y0 to y1. */
  function prism(points: Array<[number, number]>, y0: number, y1: number, color: string) {
    const shape = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z)))
    const g = new THREE.ExtrudeGeometry(shape, { depth: y1 - y0, bevelEnabled: false })
    g.rotateX(-Math.PI / 2)
    add(g, color, 0, y0, 0)
  }
  function shrub(x: number, y: number, z: number, size: number) {
    add(new THREE.IcosahedronGeometry(0.55 * size, 0), pick([C.hedge, '#6f8a4f', '#7c9455']), x, y + 0.4 * size, z, rand() * 6)
  }
  function car(x: number, y: number, z: number, color: string) {
    // Nose-in, so cars run along z.
    box(x - 0.8, x + 0.8, y + 0.03, y + 0.35, z - 1.9, z + 1.9, '#26282b') // wheels / shadow
    box(x - 0.9, x + 0.9, y + 0.3, y + 0.85, z - 2.2, z + 2.2, color)
    box(x - 0.82, x + 0.82, y + 0.85, y + 1.35, z - 1.0, z + 1.1, '#3a4651') // windows
    box(x - 0.8, x + 0.8, y + 1.35, y + 1.43, z - 0.9, z + 1.0, color) // roof
  }

  const scenery = mergeGeometries(parts)!
  parts.forEach((p) => p.dispose())

  // ——— sky dome with a soft vertical gradient, and a few puffy clouds ———
  const sky = new THREE.SphereGeometry(SKY_RADIUS, 32, 16)
  // Coloured per time of day by the component.
  sky.setAttribute('color', new THREE.BufferAttribute(new Float32Array(sky.attributes.position.count * 3), 3))

  const puffs: THREE.BufferGeometry[] = []
  for (let i = 0; i < 7; i++) {
    const cxl = -260 + rand() * 520
    const cy = 90 + rand() * 70
    const cz = 220 + rand() * 260
    for (let j = 0; j < 5; j++) {
      const g = new THREE.IcosahedronGeometry(1, 1)
      const r = 10 + rand() * 10
      g.scale(r * 1.4, r * 0.7, r)
      g.translate(cxl + (j - 2) * 14 + rand() * 6, cy + rand() * 5, cz + rand() * 10)
      g.deleteAttribute('uv')
      puffs.push(g)
    }
  }
  const clouds = mergeGeometries(puffs)!
  puffs.forEach((p) => p.dispose())

  return { scenery, sky, clouds }
}

function inside(poly: Array<[number, number]>, x: number, z: number): boolean {
  let hit = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i]
    const [xj, zj] = poly[j]
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) hit = !hit
  }
  return hit
}

/** Small deterministic PRNG so the scenery is identical on every load. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
