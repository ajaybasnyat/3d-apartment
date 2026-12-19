import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { ResolvedFixture } from '../model/types'
import { worldUVBox } from './geometry'

/**
 * Low-poly models of the apartment's fixtures, built in code in the same illustrated style as
 * the rest of the scene and matched to the walkthrough video.
 *
 * Each kind is built in a fixture-local frame: x runs across the front (−w/2 on your left as
 * you face it, +w/2 on your right), y is up from the fixture's bottom, and z points out of
 * its front (the front face is at z = +d/2, the back at −d/2, usually against a wall).
 * Units are meters. Geometry is merged per material id, so each fixture is a few draw calls.
 */
export interface FixturePart {
  material: string
  geometry: THREE.BufferGeometry
}

/** Dimensions of a fixture in its local frame. */
export function fixtureSize(f: ResolvedFixture) {
  const [x1, y1, x2, y2] = f.rect
  const alongX = Math.abs(f.front[1]) > 0.5 // front faces ±y, so the width runs along x
  return {
    w: alongX ? x2 - x1 : y2 - y1,
    d: alongX ? y2 - y1 : x2 - x1,
    h: f.z[1] - f.z[0],
  }
}

export const FIXTURE_KINDS = [
  'base-cabinets', 'upper-cabinets', 'tall-cabinet', 'range', 'fridge', 'washer-dryer',
  'vanity', 'toilet', 'tub', 'ceiling-fan', 'closet-shelf', 'mud-nook', 'blinds',
  'ceiling-vent', 'outlet', 'switch', 'thermostat', 'shelf-niche', 'bypass-doors', 'closet-system',
  'hooks', 'can-light', 'vanity-light',
] as const

export function buildFixture(f: ResolvedFixture): FixturePart[] {
  const { w, d, h } = fixtureSize(f)
  const k = new Kit()
  const o = f.options
  const mat = f.material
  switch (f.kind) {
    case 'base-cabinets': baseCabinets(k, w, d, h, f, mat, String(o.top ?? 'quartz')); break
    case 'upper-cabinets': upperCabinets(k, w, d, h, f, mat); break
    case 'tall-cabinet': tallCabinet(k, w, d, h, mat); break
    case 'range': range(k, w, d, h); break
    case 'fridge': fridge(k, w, d, h); break
    case 'washer-dryer': washerDryer(k, w, d, h, mat); break
    case 'vanity': vanity(k, w, d, h, f, mat, String(o.top ?? 'vanity-top')); break
    case 'toilet': toilet(k, w, d, h, mat, !!o.towelBar); break
    case 'tub': tub(k, w, d, h, mat, Number(o.surround ?? 2), String(o.tile ?? 'tile-white'), o.faucetEnd === 'right' ? 1 : -1); break
    case 'ceiling-fan': ceilingFan(k, h); break
    case 'can-light': canLight(k, Math.min(w, d) / 2, h, mat); break
    case 'vanity-light': vanityLight(k, w, d, h, mat); break
    case 'closet-shelf': closetShelf(k, w, d, h, mat); break
    case 'mud-nook': mudNook(k, w, d, h, mat); break
    case 'blinds': blindRail(k, w, d, h, mat); break // the slats move: see BlindSlats
    case 'ceiling-vent': ceilingVent(k, w, d, h, mat); break
    case 'outlet': plate(k, w, h, d, 'outlet'); break
    case 'switch': plate(k, w, h, d, 'switch'); break
    case 'thermostat': plate(k, w, h, d, 'thermostat'); break
    case 'shelf-niche': shelfNiche(k, w, d, h, mat, Number(o.shelves ?? 5), Number(o.header ?? h), String(o.wall ?? 'warm-white')); break
    case 'bypass-doors': bypassTrack(k, w, h); break // the leaves slide: see buildBypassLeaves
    case 'closet-system': closetSystem(k, w, d, h, mat); break
    case 'hooks': for (let i = 0, n = Number(o.count ?? 2); i < n; i++) hook(k, -w / 2 + (w * (i + 0.5)) / n, h / 2, -d / 2); break
    default:
      console.warn(`Unknown fixture kind "${f.kind}" on "${f.id}"`)
      k.box(-w / 2, w / 2, 0, h, -d / 2, d / 2, mat)
  }
  return k.build()
}

// ——— shared dimensions (m) ———
const TOE = 0.1 // toe-kick height
const FRONT = 0.019 // cabinet door / drawer thickness
const GAP = 0.003 // reveal between fronts
const TOP = 0.03 // countertop thickness

/** Accumulates simple shapes per material, then merges them. */
export class Kit {
  private parts = new Map<string, THREE.BufferGeometry[]>()

  add(geo: THREE.BufferGeometry, material: string) {
    const g = geo.index ? geo.toNonIndexed() : geo
    if (g !== geo) geo.dispose()
    if (!g.getAttribute('uv')) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2))
    }
    const list = this.parts.get(material) ?? []
    list.push(g)
    this.parts.set(material, list)
  }
  /** Box spanning [x0,x1] × [y0,y1] × [z0,z1] (any order), with meter-scale UVs. */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, material: string) {
    const g = worldUVBox(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0))
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
    this.add(g, material)
  }
  /** Cylinder centred at (x, y, z) along an axis. */
  cyl(r: number, len: number, x: number, y: number, z: number, material: string, axis: 'x' | 'y' | 'z' = 'y', segs = 16, r2 = r) {
    const g = new THREE.CylinderGeometry(r, r2, len, segs)
    if (axis === 'x') g.rotateZ(Math.PI / 2)
    if (axis === 'z') g.rotateX(Math.PI / 2)
    g.translate(x, y, z)
    this.add(g, material)
  }
  /** A tube following a curve (handles, rods, faucets). */
  tube(points: THREE.Vector3[], r: number, material: string, segs = 16) {
    const curve = new THREE.CatmullRomCurve3(points)
    this.add(new THREE.TubeGeometry(curve, segs, r, 8, false), material)
  }
  /** Any geometry, transformed in place before adding. */
  shape(g: THREE.BufferGeometry, material: string, x = 0, y = 0, z = 0, scale?: [number, number, number]) {
    if (scale) g.scale(...scale)
    g.translate(x, y, z)
    this.add(g, material)
  }
  build(): Array<{ material: string; geometry: THREE.BufferGeometry }> {
    const out: FixturePart[] = []
    for (const [material, list] of this.parts) {
      const merged = mergeGeometries(list)
      list.forEach((g) => g.dispose())
      if (merged) out.push({ material, geometry: merged })
    }
    return out
  }
}

type Hole = { x0: number; x1: number; z0: number; z1: number }

/** A slab over [x0,x1] × [y0,y1] × [z0,z1] with rectangular holes cut through it (sinks). */
function slab(k: Kit, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, holes: Hole[], mat: string) {
  let x = x0
  for (const hole of [...holes].sort((a, b) => a.x0 - b.x0)) {
    if (hole.x0 > x) k.box(x, hole.x0, y0, y1, z0, z1, mat)
    k.box(hole.x0, hole.x1, y0, y1, z0, hole.z0, mat)
    k.box(hole.x0, hole.x1, y0, y1, hole.z1, z1, mat)
    x = hole.x1
  }
  if (x < x1) k.box(x, x1, y0, y1, z0, z1, mat)
}

/** An undermount bowl hanging below a hole, open at the top, with a drain. */
function basin(k: Kit, hole: Hole, yRim: number, depth: number, wall: string, floor: string) {
  const y0 = yRim - depth
  const t = 0.008
  // Walls sit just inside the cut so they never share a face with the counter around it.
  k.box(hole.x0, hole.x1, y0 - t, y0, hole.z0, hole.z1, floor)
  k.box(hole.x0, hole.x1, y0, yRim, hole.z0, hole.z0 + t, wall)
  k.box(hole.x0, hole.x1, y0, yRim, hole.z1 - t, hole.z1, wall)
  k.box(hole.x0, hole.x0 + t, y0, yRim, hole.z0 + t, hole.z1 - t, wall)
  k.box(hole.x1 - t, hole.x1, y0, yRim, hole.z0 + t, hole.z1 - t, wall)
  const cx = (hole.x0 + hole.x1) / 2
  const cz = (hole.z0 + hole.z1) / 2
  k.cyl(0.04, 0.003, cx, y0 + 0.0015, cz, 'chrome', 'y', 16)
  k.cyl(0.024, 0.004, cx, y0 + 0.002, cz, HW, 'y', 12)
}

// ——— hardware ———
const HW = 'hardware-black'

/** Horizontal bar pull, centred at (x, y) on a front whose face is at z. */
function barPull(k: Kit, x: number, y: number, z: number, len: number) {
  k.box(x - len / 2, x + len / 2, y - 0.006, y + 0.006, z + 0.022, z + 0.034, HW)
  for (const s of [-1, 1]) k.box(x + s * (len / 2 - 0.012) - 0.005, x + s * (len / 2 - 0.012) + 0.005, y - 0.005, y + 0.005, z, z + 0.026, HW)
}
/** Vertical bar pull. */
function vBarPull(k: Kit, x: number, y: number, z: number, len: number, material = HW) {
  k.box(x - 0.007, x + 0.007, y - len / 2, y + len / 2, z + 0.026, z + 0.04, material)
  for (const s of [-1, 1]) k.box(x - 0.006, x + 0.006, y + s * (len / 2 - 0.02) - 0.006, y + s * (len / 2 - 0.02) + 0.006, z, z + 0.03, material)
}
function knob(k: Kit, x: number, y: number, z: number) {
  k.cyl(0.016, 0.028, x, y, z + 0.014, HW, 'z', 12)
}

// ——— cabinet fronts ———

/** One door with a knob; `hingeLeft` puts the knob on the right edge. */
function door(k: Kit, x0: number, x1: number, y0: number, y1: number, zf: number, mat: string, hingeLeft: boolean, knobAtTop: boolean) {
  k.box(x0 + GAP, x1 - GAP, y0 + GAP, y1 - GAP, zf - FRONT, zf, mat)
  const kx = hingeLeft ? x1 - 0.04 : x0 + 0.04
  knob(k, kx, knobAtTop ? y1 - 0.06 : y0 + 0.06, zf)
}
/** Doors over a span: a pair if it's wide, otherwise one. */
function doors(k: Kit, x0: number, x1: number, y0: number, y1: number, zf: number, mat: string, knobAtTop: boolean, hingeLeft = true) {
  if (x1 - x0 > 0.62) {
    const m = (x0 + x1) / 2
    door(k, x0, m, y0, y1, zf, mat, false, knobAtTop)
    door(k, m, x1, y0, y1, zf, mat, true, knobAtTop)
  } else {
    door(k, x0, x1, y0, y1, zf, mat, hingeLeft, knobAtTop)
  }
}
function drawer(k: Kit, x0: number, x1: number, y0: number, y1: number, zf: number, mat: string, pull = true) {
  k.box(x0 + GAP, x1 - GAP, y0 + GAP, y1 - GAP, zf - FRONT, zf, mat)
  if (pull) barPull(k, (x0 + x1) / 2, y1 - Math.min(0.06, (y1 - y0) / 2), zf, Math.min(0.26, (x1 - x0) * 0.55))
}

// ——— kitchen ———

function baseCabinets(k: Kit, w: number, d: number, h: number, f: ResolvedFixture, mat: string, top: string) {
  const zf = d / 2
  const yTop = h - TOP
  const segs = f.segments.length ? f.segments : [{ width: w, type: 'door-drawer' }]
  // Sinks cut holes through the counter and the carcass top, so find them first.
  const BOWL = 0.22 // 9" deep stainless bowl
  const holes: Hole[] = []
  let x = -w / 2
  for (const seg of segs) {
    if (seg.type === 'sink') {
      const cx = x + seg.width / 2
      const bw = Math.min(0.76, seg.width - 0.12)
      const bd = Math.min(0.43, d - 0.2)
      holes.push({ x0: cx - bw / 2, x1: cx + bw / 2, z0: -0.03 - bd / 2, z1: -0.03 + bd / 2 })
    }
    x += seg.width
  }
  // Carcass (with room under the counter for the bowls), recessed toe kick, countertop.
  const ySplit = yTop - BOWL - 0.03
  k.box(-w / 2, w / 2, TOE, ySplit, -d / 2, zf - FRONT, mat)
  slab(k, -w / 2, w / 2, ySplit, yTop, -d / 2, zf - FRONT, holes, mat)
  k.box(-w / 2, w / 2, 0, TOE, -d / 2, zf - 0.07, 'toe-kick')
  slab(k, -w / 2, w / 2, yTop, h, -d / 2, zf + 0.025, holes, top)
  x = -w / 2
  let sinkIndex = 0
  for (const seg of segs) {
    const x0 = x
    const x1 = x + seg.width
    x = x1
    const fy0 = TOE
    const fy1 = yTop - 0.004
    switch (seg.type) {
      case 'drawers': {
        const a = fy0 + (fy1 - fy0) * 0.37
        const b = fy0 + (fy1 - fy0) * 0.74
        drawer(k, x0, x1, fy0, a, zf, mat)
        drawer(k, x0, x1, a, b, zf, mat)
        drawer(k, x0, x1, b, fy1, zf, mat)
        break
      }
      case 'dishwasher': {
        k.box(x0 + GAP, x1 - GAP, 0.02, fy1, zf - FRONT, zf, 'steel')
        k.box(x0 + GAP, x1 - GAP, fy1 - 0.07, fy1, zf - FRONT + 0.002, zf + 0.001, 'steel-dark')
        k.box(x0 + 0.05, x1 - 0.05, fy1 - 0.11, fy1 - 0.095, zf + 0.012, zf + 0.03, 'chrome') // handle
        for (const s of [-1, 1]) k.box((x0 + x1) / 2 + s * ((x1 - x0) / 2 - 0.06) - 0.006, (x0 + x1) / 2 + s * ((x1 - x0) / 2 - 0.06) + 0.006, fy1 - 0.11, fy1 - 0.095, zf, zf + 0.02, 'chrome')
        k.box(x0 + GAP, x1 - GAP, 0.0, 0.02, zf - 0.05, zf - 0.03, 'toe-kick')
        break
      }
      case 'sink': {
        const fd = fy1 - 0.15
        drawer(k, x0, x1, fd, fy1, zf, mat, false) // false front
        doors(k, x0, x1, fy0, fd, zf, mat, true)
        // Deep single-bowl stainless undermount sink, black gooseneck faucet behind it.
        const hole = holes[sinkIndex++]
        basin(k, hole, yTop, BOWL, 'steel', 'steel')
        faucet(k, (x0 + x1) / 2, h, -d / 2 + 0.07, 0.4, 0.2)
        break
      }
      case 'door':
        doors(k, x0, x1, fy0, fy1, zf, mat, true)
        break
      default: {
        // 'door-drawer': a drawer over a door (or a pair).
        const fd = fy1 - 0.16
        drawer(k, x0, x1, fd, fy1, zf, mat)
        doors(k, x0, x1, fy0, fd, zf, mat, true)
      }
    }
  }
}

/**
 * Black pull-down gooseneck faucet standing at (x, y, z) (from the video): round base, straight
 * body, a true semicircular arch that reaches `reach` forward, a spray head hanging straight
 * down from its end, and a side lever.
 */
function faucet(k: Kit, x: number, y: number, z: number, height: number, reach: number) {
  const r = 0.015 // tube radius
  const R = reach / 2 // arch radius
  const body = height - R // top of the straight body, where the arch starts
  k.cyl(0.03, 0.025, x, y + 0.0125, z, HW, 'y', 24) // base
  k.cyl(r * 1.25, body - 0.02, x, y + 0.025 + (body - 0.02) / 2, z, HW, 'y', 20, r) // body, tapering
  // The arch: a half circle over the top, from straight up to straight down.
  const arc = new THREE.CatmullRomCurve3(
    Array.from({ length: 13 }, (_, i) => {
      const a = (Math.PI * i) / 12
      return new THREE.Vector3(x, y + body + R * Math.sin(a), z + R - R * Math.cos(a))
    }),
  )
  k.add(new THREE.TubeGeometry(arc, 40, r, 16, false), HW)
  for (const end of [0, 1]) {
    // Spheres hide the seams where the arch meets the body and the head.
    const p = arc.getPoint(end)
    k.shape(new THREE.SphereGeometry(r, 16, 8), HW, p.x, p.y, p.z)
  }
  // Spray head: a slightly fatter, straight-down cylinder under the end of the arch.
  const head = 0.085
  k.cyl(r * 1.45, head, x, y + body - head / 2, z + reach, HW, 'y', 20)
  k.cyl(r * 1.1, 0.004, x, y + body - head - 0.002, z + reach, 'steel-dark', 'y', 16) // spray face
  // Side lever: a short stub and a handle angled back.
  const ly = y + body * 0.45
  k.cyl(0.011, 0.03, x + r + 0.012, ly, z, HW, 'x', 12)
  k.box(x + r + 0.02, x + r + 0.085, ly - 0.006, ly + 0.006, z - 0.006, z + 0.006, HW)
}

function upperCabinets(k: Kit, w: number, d: number, h: number, f: ResolvedFixture, mat: string) {
  const zf = d / 2
  let x = -w / 2
  for (const seg of f.segments.length ? f.segments : [{ width: w, type: 'doors' }]) {
    const x0 = x
    const x1 = x + seg.width
    x = x1
    if (seg.type === 'microwave') {
      // Over-the-range microwave (from the video): stainless shell and top band, a black
      // glass front across the door and the keypad, and a stainless bar handle.
      const mh = 0.42
      const my0 = 0.03
      const mx0 = x0 + 0.012
      const mx1 = x1 - 0.012
      const zm = zf + 0.07 // stands a little proud of the cabinets
      const band = 0.05
      k.box(mx0, mx1, my0, my0 + mh, -d / 2, zm - 0.008, 'steel')
      k.box(mx0 + 0.004, mx1 - 0.004, my0 + 0.004, my0 + mh - band, zm - 0.008, zm, 'glass-black')
      k.box(mx0, mx1, my0 + mh - band, my0 + mh, zm - 0.008, zm + 0.003, 'steel')
      const panelX = mx1 - 0.15
      k.box(panelX - 0.002, panelX + 0.002, my0 + 0.004, my0 + mh - band, zm, zm + 0.001, 'steel-dark') // door seam
      k.box(mx0 + 0.05, panelX - 0.09, my0 + 0.05, my0 + mh - band - 0.045, zm, zm + 0.0008, 'vent-dark') // window
      vBarPull(k, panelX - 0.035, my0 + (mh - band) / 2, zm, mh - band - 0.1, 'chrome')
      const px = (panelX + mx1) / 2
      k.box(px - 0.05, px + 0.05, my0 + mh - band - 0.07, my0 + mh - band - 0.035, zm, zm + 0.0015, 'display')
      for (let r = 0; r < 5; r++) {
        for (let c = -1; c <= 1; c++) {
          const ky = my0 + mh - band - 0.1 - r * 0.036
          k.box(px + c * 0.032 - 0.011, px + c * 0.032 + 0.011, ky - 0.011, ky + 0.011, zm, zm + 0.0015, 'steel-dark')
        }
      }
      k.box(mx0 + 0.02, mx1 - 0.02, my0 - 0.004, my0, -d / 2 + 0.05, zm - 0.03, 'steel-dark') // underside / vent
      const cy0 = my0 + mh + 0.02
      k.box(x0, x1, cy0, h, -d / 2, zf - FRONT, mat)
      doors(k, x0, x1, cy0, h, zf, mat, false)
    } else {
      k.box(x0, x1, 0, h, -d / 2, zf - FRONT, mat)
      doors(k, x0, x1, 0, h, zf, mat, false)
    }
  }
}

function tallCabinet(k: Kit, w: number, d: number, h: number, mat: string) {
  const zf = d / 2
  k.box(-w / 2, w / 2, TOE, h, -d / 2, zf - FRONT, mat)
  k.box(-w / 2, w / 2, 0, TOE, -d / 2, zf - 0.07, 'toe-kick')
  const split = TOE + 1.3
  doors(k, -w / 2, w / 2, TOE, split, zf, mat, true)
  doors(k, -w / 2, w / 2, split, h, zf, mat, false)
}

function range(k: Kit, w: number, d: number, h: number) {
  const zf = d / 2
  const x0 = -w / 2 + 0.005
  const x1 = w / 2 - 0.005
  k.box(x0, x1, 0, h - 0.02, -d / 2, zf - 0.02, 'steel')
  // Black glass cooktop with four burner rings.
  k.box(x0 - 0.004, x1 + 0.004, h - 0.02, h, -d / 2 + 0.02, zf + 0.01, 'glass-black')
  const cz = (-d / 2 + 0.02 + zf + 0.01) / 2 // centre of the glass
  const sx = w * 0.235
  const sz = Math.min(0.15, d * 0.2)
  for (const [bx, bz, r] of [[-sx, sz, 0.1], [sx, sz, 0.085], [-sx, -sz, 0.085], [sx, -sz, 0.1]]) {
    const ring = new THREE.RingGeometry(r - 0.006, r, 40)
    ring.rotateX(-Math.PI / 2)
    k.shape(ring, 'burner', bx, h + 0.001, cz + bz)
  }
  // Front controls: dark strip with knobs and a small display.
  k.box(x0, x1, h - 0.12, h - 0.025, zf - 0.02, zf, 'glass-black')
  for (const s of [-0.28, -0.19, 0.19, 0.28]) k.cyl(0.02, 0.025, s * (w / 0.76), h - 0.072, zf + 0.012, 'chrome', 'z', 14)
  k.box(-0.08, 0.08, h - 0.095, h - 0.05, zf, zf + 0.002, 'display')
  // Oven door with window and bar handle, storage drawer below.
  k.box(x0 + 0.01, x1 - 0.01, 0.17, h - 0.135, zf - 0.02, zf, 'steel')
  k.box(x0 + 0.09, x1 - 0.09, 0.3, h - 0.27, zf, zf + 0.003, 'glass-black')
  k.cyl(0.012, w - 0.16, 0, h - 0.175, zf + 0.045, 'chrome', 'x', 10)
  for (const s of [-1, 1]) k.box(s * (w / 2 - 0.09) - 0.008, s * (w / 2 - 0.09) + 0.008, h - 0.185, h - 0.165, zf, zf + 0.045, 'chrome')
  k.box(x0 + 0.01, x1 - 0.01, 0.02, 0.155, zf - 0.02, zf, 'steel')
  barPull(k, 0, 0.12, zf, w * 0.5)
}

/** Side-by-side stainless fridge, freezer on the left with the water/ice dispenser. */
function fridge(k: Kit, w: number, d: number, h: number) {
  const zf = d / 2
  k.box(-w / 2 + 0.005, w / 2 - 0.005, 0.02, h, -d / 2, zf - 0.05, 'steel')
  const split = -w / 2 + w * 0.45
  const dy0 = 0.11
  k.box(-w / 2 + 0.005, split - 0.004, dy0, h - 0.005, zf - 0.05, zf, 'steel')
  k.box(split + 0.004, w / 2 - 0.005, dy0, h - 0.005, zf - 0.05, zf, 'steel')
  k.box(split - 0.004, split + 0.004, dy0, h - 0.005, zf - 0.05, zf - 0.01, 'steel-dark')
  vBarPull(k, split - 0.035, h * 0.55, zf, h * 0.55, 'chrome')
  vBarPull(k, split + 0.035, h * 0.55, zf, h * 0.55, 'chrome')
  // Dispenser recess and its display.
  const dx = (-w / 2 + split) / 2 - 0.02
  k.box(dx - 0.11, dx + 0.11, 0.95, 1.33, zf - 0.004, zf + 0.001, 'glass-black')
  k.box(dx - 0.08, dx + 0.08, 0.98, 1.22, zf - 0.02, zf - 0.003, 'steel-dark')
  k.box(dx - 0.06, dx + 0.06, 1.25, 1.3, zf + 0.001, zf + 0.002, 'display')
  k.box(-w / 2 + 0.02, w / 2 - 0.02, 0.0, dy0 - 0.01, zf - 0.06, zf - 0.04, 'steel-dark') // base grille
}

function washerDryer(k: Kit, w: number, d: number, h: number, mat: string) {
  const zf = d / 2
  const unit = (y0: number, y1: number, windowGlass: boolean) => {
    k.box(-w / 2 + 0.01, w / 2 - 0.01, y0, y1 - 0.005, -d / 2, zf, mat)
    k.box(-w / 2 + 0.01, w / 2 - 0.01, y1 - 0.12, y1 - 0.005, zf, zf + 0.008, 'steel-dark') // control panel
    k.cyl(0.03, 0.025, w / 4, y1 - 0.062, zf + 0.02, 'chrome', 'z', 16)
    k.box(-w / 2 + 0.05, -w / 2 + 0.2, y1 - 0.085, y1 - 0.04, zf + 0.008, zf + 0.01, 'display')
    const cy = (y0 + y1 - 0.12) / 2
    const r = Math.min(w, y1 - y0) * 0.34
    k.shape(new THREE.TorusGeometry(r, 0.03, 8, 32), 'chrome', 0, cy, zf + 0.02)
    k.cyl(r - 0.02, 0.02, 0, cy, zf + 0.01, windowGlass ? 'glass-black' : mat, 'z', 32)
  }
  unit(0, h / 2, true) // washer
  unit(h / 2, h, false) // dryer
}

// ——— bathroom ———

function vanity(k: Kit, w: number, d: number, h: number, f: ResolvedFixture, mat: string, top: string) {
  const zf = d / 2
  const yTop = h - TOP
  // Rectangular undermount bowl, centred (from the video).
  const BOWL = 0.15
  const hole: Hole = { x0: -0.24, x1: 0.24, z0: 0.0 - 0.16, z1: 0.0 + 0.16 }
  const ySplit = yTop - BOWL - 0.03
  k.box(-w / 2, w / 2, TOE, ySplit, -d / 2, zf - FRONT, mat)
  slab(k, -w / 2, w / 2, ySplit, yTop, -d / 2, zf - FRONT, [hole], mat)
  k.box(-w / 2, w / 2, 0, TOE, -d / 2, zf - 0.07, 'toe-kick')
  slab(k, -w / 2, w / 2, yTop, h, -d / 2, zf + 0.02, [hole], top)
  basin(k, hole, yTop, BOWL, 'porcelain', 'porcelain-shade')
  // Fronts: drawer banks either side of a pair of doors under the sink.
  const side = w * 0.23
  const segs = f.segments.length
    ? f.segments
    : [{ width: side, type: 'drawers' }, { width: w - 2 * side, type: 'doors' }, { width: side, type: 'drawers' }]
  let x = -w / 2
  for (const seg of segs) {
    const x0 = x
    const x1 = x + seg.width
    x = x1
    const fy1 = yTop - 0.004
    if (seg.type === 'drawers') {
      const a = TOE + (fy1 - TOE) * 0.37
      const b = TOE + (fy1 - TOE) * 0.7
      drawer(k, x0, x1, TOE, a, zf, mat)
      drawer(k, x0, x1, a, b, zf, mat)
      drawer(k, x0, x1, b, fy1, zf, mat)
    } else {
      drawer(k, x0, x1, yTop - 0.15, fy1, zf, mat, false)
      doors(k, x0, x1, TOE, yTop - 0.15, zf, mat, true)
    }
  }
  // Black single-lever faucet behind the bowl.
  const fz = -d / 2 + 0.06
  k.cyl(0.025, 0.12, 0, h + 0.06, fz, HW, 'y', 12)
  k.tube([new THREE.Vector3(0, h + 0.11, fz), new THREE.Vector3(0, h + 0.15, fz + 0.06), new THREE.Vector3(0, h + 0.12, fz + 0.14)], 0.012, HW, 10)
  k.box(-0.01, 0.01, h + 0.12, h + 0.135, fz - 0.09, fz, HW) // lever
  // Big black-framed mirror, centred over the vanity and nearly as wide.
  const mw = w - 0.12
  const my0 = h + 0.2
  const my1 = my0 + 1.0
  k.box(-mw / 2, mw / 2, my0, my1, -d / 2, -d / 2 + 0.025, HW)
  k.box(-mw / 2 + 0.03, mw / 2 - 0.03, my0 + 0.03, my1 - 0.03, -d / 2 + 0.025, -d / 2 + 0.028, 'mirror')
}

function toilet(k: Kit, w: number, d: number, _h: number, mat: string, towelBar: boolean) {
  // One smooth elongated piece: a bowl that swells out of a narrow pedestal, joined at the back to
  // a base under the tank; a closed lid on a slim seat; the tank resting on the back of the bowl.
  const back = -d / 2
  const ELONGATE = 1.3 // the bowl is longer front to back than it is wide
  const bz = back + 0.44 // bowl centre
  // Bowl and pedestal: a lathe profile (radius, height) from the floor up, stretched front to back.
  const profile: [number, number][] = [
    [0.001, 0], [0.115, 0], [0.118, 0.025], [0.106, 0.11], [0.112, 0.19], [0.142, 0.26],
    [0.172, 0.325], [0.184, 0.362], [0.183, 0.385], [0.001, 0.385],
  ]
  k.shape(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 32), mat, 0, 0, bz, [1, 1, ELONGATE])
  // The base behind the pedestal, running back under the tank so bowl and tank read as one.
  k.shape(new THREE.CylinderGeometry(1, 1, 1, 24), mat, 0, 0.19, back + 0.24, [0.105, 0.38, 0.17])
  // Seat (a slim darker line under the lid) and the closed lid, both following the bowl's oval.
  k.shape(new THREE.CylinderGeometry(1, 1, 1, 32), 'porcelain-shade', 0, 0.392, bz, [0.184, 0.014, 0.184 * ELONGATE])
  k.shape(new THREE.CylinderGeometry(1, 1, 1, 32), mat, 0, 0.408, bz + 0.004, [0.188, 0.02, 0.188 * ELONGATE])
  // Tank, sitting on the back of the bowl, with a lid that overhangs a little.
  k.box(-0.22, 0.22, 0.385, 0.76, back + 0.02, back + 0.2, mat)
  k.box(-0.232, 0.232, 0.76, 0.79, back + 0.01, back + 0.212, mat)
  k.box(-0.18, -0.12, 0.69, 0.705, back + 0.2, back + 0.222, 'chrome') // flush lever
  if (towelBar) {
    const y = 1.35
    k.cyl(0.011, 0.6, 0, y, back + 0.07, HW, 'x', 10)
    for (const s of [-1, 1]) k.cyl(0.018, 0.07, s * 0.3, y, back + 0.035, HW, 'z', 10)
  }
  void w
}

/**
 * Alcove tub with a tiled surround, a niche, black shower trim on one end (faucetSide −1 =
 * left), and a curved black curtain rod across the front.
 */
function tub(k: Kit, w: number, d: number, h: number, mat: string, surround: number, tile: string, faucetSide: number) {
  const zf = d / 2
  // Hollow tub: apron and rims around a lower basin floor.
  k.box(-w / 2, w / 2, 0, h, zf - 0.09, zf, mat) // apron + front rim
  k.box(-w / 2, w / 2, 0, h, -d / 2, -d / 2 + 0.07, mat) // back rim
  for (const s of [-1, 1]) k.box(s * w / 2 - (s > 0 ? 0.09 : 0), s * w / 2 + (s < 0 ? 0.09 : 0), 0, h, -d / 2, zf, mat)
  k.box(-w / 2, w / 2, 0, 0.1, -d / 2, zf, mat)
  k.box(-w / 2 + 0.09, w / 2 - 0.09, 0.1, 0.105, -d / 2 + 0.07, zf - 0.09, 'porcelain-shade')
  // Tile on the back wall and both ends, with a recessed niche.
  const t = 0.012
  k.box(-w / 2, w / 2, h, surround, -d / 2, -d / 2 + t, tile)
  for (const s of [-1, 1]) k.box(s * w / 2 - s * t, s * w / 2, h, surround, -d / 2, zf, tile)
  k.box(-0.18, 0.18, 1.2, 1.55, -d / 2 + t, -d / 2 + t + 0.003, 'niche')
  k.box(-0.18, 0.18, 1.2, 1.215, -d / 2 + t, -d / 2 + t + 0.06, tile)
  // Black trim on the faucet end: spout, valve with lever, shower arm and head.
  const ex = faucetSide * (w / 2 - t)
  const into = -faucetSide
  k.cyl(0.02, 0.14, ex + into * 0.07, h + 0.13, 0, HW, 'x', 12)
  k.cyl(0.075, 0.012, ex + into * 0.006, 0.95, 0, HW, 'x', 20)
  k.box(ex + into * 0.012, ex + into * 0.03, 0.94, 0.96, -0.09, 0.01, HW)
  k.cyl(0.012, 0.2, ex + into * 0.1, 1.95, 0, HW, 'x', 10)
  const head = new THREE.CylinderGeometry(0.075, 0.06, 0.025, 20)
  head.rotateZ(into * 0.9)
  k.shape(head, HW, ex + into * 0.2, 1.92, 0)
  // Curved curtain rod bowing out over the front.
  const ry = 1.95
  k.tube(
    [
      new THREE.Vector3(-w / 2 + t, ry, zf - 0.05),
      new THREE.Vector3(-w / 4, ry, zf + 0.09),
      new THREE.Vector3(0, ry, zf + 0.12),
      new THREE.Vector3(w / 4, ry, zf + 0.09),
      new THREE.Vector3(w / 2 - t, ry, zf - 0.05),
    ],
    0.012,
    HW,
    24,
  )
  for (const s of [-1, 1]) k.cyl(0.03, 0.01, s * (w / 2 - t - 0.005), ry, zf - 0.05, HW, 'x', 14)
}

// ——— bedroom, closets, everywhere ———

/** Black three-blade fan with a light, hanging from the top of its box (the ceiling). */
/** A recessed can light: a flat white trim ring round a frosted lens that glows when it's on. */
function canLight(k: Kit, r: number, h: number, mat: string) {
  k.cyl(r, 0.012, 0, h - 0.006, 0, mat, 'y', 32) // trim ring, flush with the ceiling
  k.cyl(r * 0.74, 0.004, 0, h - 0.014, 0, 'lamp', 'y', 32) // lens, just proud of the trim
}

/** A wall bar light over the mirror: slim back plate, a frosted tube that glows, black end caps. */
function vanityLight(k: Kit, w: number, d: number, h: number, mat: string) {
  const back = -d / 2
  k.box(-w / 2 + 0.06, w / 2 - 0.06, h * 0.3, h * 0.7, back, back + 0.015, mat) // back plate
  const r = Math.min(0.035, h * 0.3)
  const z = back + 0.015 + r + 0.01
  k.cyl(r, w - 0.04, 0, h / 2, z, 'lamp', 'x', 20) // frosted tube
  for (const x of [-w / 2 + 0.01, w / 2 - 0.01]) {
    k.cyl(r + 0.006, 0.02, x, h / 2, z, mat, 'x', 20) // end caps
    k.box(x - 0.01, x + 0.01, h / 2 - 0.01, h / 2 + 0.01, back, z, mat) // arm to the plate
  }
}

function ceilingFan(k: Kit, h: number) {
  k.cyl(0.07, 0.03, 0, h - 0.015, 0, HW, 'y', 16) // canopy
  k.cyl(0.012, h - 0.18, 0, (h + 0.15) / 2, 0, HW, 'y', 8) // downrod
  k.cyl(0.11, 0.1, 0, 0.13, 0, HW, 'y', 20, 0.13) // motor
  const dome = new THREE.SphereGeometry(0.1, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)
  k.shape(dome, 'lamp', 0, 0.08, 0)
  for (let i = 0; i < 3; i++) {
    const blade = new THREE.BoxGeometry(0.56, 0.01, 0.13)
    blade.translate(0.4, 0, 0)
    blade.rotateX(0.12)
    blade.rotateY((i * Math.PI * 2) / 3)
    k.shape(blade, HW, 0, 0.13, 0)
  }
}

/** White wire shelf with a hanging rod beneath it. */
function closetShelf(k: Kit, w: number, d: number, h: number, mat: string) {
  const y = h - 0.012
  k.box(-w / 2, w / 2, y, h, -d / 2, d / 2, mat)
  for (let z = -d / 2 + 0.03; z < d / 2; z += 0.035) k.box(-w / 2, w / 2, y - 0.006, y, z - 0.002, z + 0.002, mat)
  k.box(-w / 2, w / 2, y - 0.04, y, d / 2 - 0.006, d / 2, mat) // front lip
  for (let x = -w / 2 + 0.3; x < w / 2; x += 0.9) {
    k.tube([new THREE.Vector3(x, y, d / 2), new THREE.Vector3(x, y - 0.25, -d / 2 + 0.01)], 0.004, mat, 2)
  }
  k.cyl(0.013, w - 0.02, 0, 0.06, d / 2 - 0.08, 'chrome', 'x', 12)
}

/** Built-in drop zone: bench with a cubby below, black hooks, shelf and cubby above. */
function mudNook(k: Kit, w: number, d: number, h: number, mat: string) {
  const zf = d / 2
  k.box(-w / 2, w / 2, 0.44, 0.48, -d / 2, zf, mat) // bench
  k.box(-w / 2, w / 2, 0.08, 0.1, -d / 2, zf - 0.02, mat) // cubby shelf
  k.box(-w / 2, w / 2, 0, 0.08, -d / 2, zf - 0.05, 'toe-kick')
  for (const s of [-1, 1]) k.box(s * w / 2 - (s > 0 ? 0.02 : 0), s * w / 2 + (s < 0 ? 0.02 : 0), 0, 0.48, -d / 2, zf, mat)
  for (let i = 0; i < 4; i++) hook(k, -w / 2 + (w * (i + 0.5)) / 4, 1.47, -d / 2)
  k.box(-w / 2, w / 2, 1.78, 1.81, -d / 2, zf, mat) // shelf
  k.box(-w / 2, w / 2, h - 0.03, h, -d / 2, zf, mat) // top of the cubby
  for (const s of [-1, 1]) k.box(s * w / 2 - (s > 0 ? 0.02 : 0), s * w / 2 + (s < 0 ? 0.02 : 0), 1.78, h, -d / 2, zf, mat)
}

/** Inside-mount horizontal blinds, lowered to `lowered` (0–1) of the box's height. */
/** Horizontal blind: the headrail and tilt wand (the slats and bottom rail are animated). */
function blindRail(k: Kit, w: number, d: number, h: number, mat: string) {
  k.box(-w / 2, w / 2, h - BLIND_RAIL, h, -d / 2, d / 2, mat) // headrail
  k.cyl(0.005, Math.min(0.6, h * 0.5), w / 2 - 0.06, h - BLIND_RAIL - Math.min(0.6, h * 0.5) / 2, d / 2 + 0.01, mat, 'y', 6) // wand
}
export const BLIND_RAIL = 0.05
export const BLIND_PITCH = 0.042

/** Ceiling supply / exhaust grille, facing down from the top of its box. */
function ceilingVent(k: Kit, w: number, d: number, h: number, mat: string) {
  k.box(-w / 2, w / 2, h - 0.012, h, -d / 2, d / 2, mat)
  k.box(-w / 2 + 0.025, w / 2 - 0.025, h - 0.013, h - 0.011, -d / 2 + 0.025, d / 2 - 0.025, 'vent-dark')
  for (let z = -d / 2 + 0.04; z < d / 2 - 0.03; z += 0.022) k.box(-w / 2 + 0.025, w / 2 - 0.025, h - 0.016, h - 0.011, z - 0.003, z + 0.003, mat)
}

/** Wall plates: outlet, rocker switch or thermostat (w × h, on the wall behind the box). */
function plate(k: Kit, w: number, h: number, d: number, type: 'outlet' | 'switch' | 'thermostat') {
  const z0 = -d / 2
  k.box(-w / 2, w / 2, 0, h, z0, z0 + 0.006, 'plate-white')
  if (type === 'outlet') {
    for (const y of [h * 0.3, h * 0.7]) {
      k.box(-0.019, 0.019, y - 0.016, y + 0.016, z0 + 0.006, z0 + 0.009, 'plate-white')
      for (const s of [-1, 1]) k.box(s * 0.007 - 0.0015, s * 0.007 + 0.0015, y - 0.006, y + 0.006, z0 + 0.009, z0 + 0.0095, 'vent-dark')
    }
  } else if (type === 'switch') {
    k.box(-0.016, 0.016, h * 0.25, h * 0.75, z0 + 0.006, z0 + 0.014, 'plate-white')
  } else {
    k.box(-w / 2 + 0.01, w / 2 - 0.01, 0.01, h - 0.01, z0 + 0.006, z0 + 0.022, 'plate-white')
    k.box(-w / 2 + 0.025, w / 2 - 0.025, h * 0.35, h - 0.02, z0 + 0.022, z0 + 0.023, 'display')
  }
}

/** A black J-hook centred at height y on the wall at z. */
function hook(k: Kit, x: number, y: number, z: number) {
  k.box(x - 0.01, x + 0.01, y - 0.05, y + 0.05, z, z + 0.02, HW)
  k.box(x - 0.01, x + 0.01, y - 0.05, y - 0.03, z, z + 0.06, HW)
  k.box(x - 0.01, x + 0.01, y - 0.03, y + 0.01, z + 0.05, z + 0.065, HW)
}

/**
 * A recess of open shelves (the bedroom and bathroom storage nooks): `shelves` grey shelves
 * evenly spaced, and the wall closing the top of the opening above `header`.
 */
function shelfNiche(k: Kit, w: number, d: number, h: number, mat: string, shelves: number, header: number, wall: string) {
  if (header < h - 0.01) k.box(-w / 2, w / 2, header, h, -d / 2, d / 2, wall)
  const lo = 0.32
  const hi = header - 0.32
  for (let i = 0; i < shelves; i++) {
    const y = shelves > 1 ? lo + ((hi - lo) * i) / (shelves - 1) : (lo + hi) / 2
    k.box(-w / 2, w / 2, y - 0.016, y + 0.016, -d / 2, d / 2 - 0.015, mat)
  }
}

const BYPASS_TRACK = 0.045

/** The header track the bypass doors hang from. */
function bypassTrack(k: Kit, w: number, h: number) {
  k.box(-w / 2, w / 2, h - BYPASS_TRACK, h, -0.05, 0.05, 'steel')
}

/** One bypass leaf: a shaker panel with a round finger pull, built at x0…x1 on track zc. */
function bypassLeaf(k: Kit, x0: number, x1: number, zc: number, top: number, pullRight: boolean, mat: string) {
  const t = 0.0175
  k.box(x0, x1, 0.012, top, zc - t, zc + t, mat)
  const fw = 0.085
  const zt = zc + t
  k.box(x0, x0 + fw, 0.012, top, zt, zt + 0.005, mat)
  k.box(x1 - fw, x1, 0.012, top, zt, zt + 0.005, mat)
  k.box(x0 + fw, x1 - fw, top - fw, top, zt, zt + 0.005, mat)
  k.box(x0 + fw, x1 - fw, 0.012, 0.012 + fw * 1.4, zt, zt + 0.005, mat)
  k.cyl(0.022, 0.004, pullRight ? x1 - 0.045 : x0 + 0.045, 0.95, zt + 0.001, HW, 'z', 16)
}

/**
 * The two sliding leaves of a bypass closet door, each built shut (left leaf on the back
 * track, right leaf on the front one, overlapping a little in the middle), in the fixture's
 * own frame. `travel` is how far a leaf slides to open its half (left leaf +x, right leaf −x).
 */
export function buildBypassLeaves(f: ResolvedFixture) {
  const { w, h } = fixtureSize(f)
  const top = h - BYPASS_TRACK
  const lw = w / 2 + 0.03
  const left = new Kit()
  bypassLeaf(left, -w / 2, -w / 2 + lw, -0.022, top, false, f.material)
  const right = new Kit()
  bypassLeaf(right, w / 2 - lw, w / 2, 0.022, top, true, f.material)
  return { left: left.build(), right: right.build(), travel: w - lw }
}

/**
 * White melamine reach-in closet system (from the video): a shelf tower in the middle, double
 * hanging on the left, long hanging under a shelf on the right, a top shelf right across.
 */
function closetSystem(k: Kit, w: number, d: number, h: number, mat: string) {
  const t = 0.019
  const zb = -d / 2
  const td = Math.min(0.36, d - 0.05)
  const zt = zb + td
  const th = Math.min(h, 2.1)
  const tw = 0.46
  for (const s of [-1, 1]) k.box(s * tw / 2 - t / 2, s * tw / 2 + t / 2, 0, th, zb, zt, mat)
  k.box(-tw / 2, tw / 2, 0, 0.08, zb, zt - 0.02, mat)
  for (let i = 0; i <= 6; i++) {
    const y = 0.08 + ((th - t - 0.08) * i) / 6
    k.box(-tw / 2, tw / 2, y, y + t, zb, zt, mat)
  }
  const rodZ = zb + td * 0.58
  const section = (xa: number, xb: number, rods: number[]) => {
    k.box(xa, xb, th - t, th, zb, zt, mat) // top shelf
    for (const ry of rods) {
      k.box(xa, xb, ry + 0.07, ry + 0.07 + t, zb, zt, mat)
      k.cyl(0.013, xb - xa, (xa + xb) / 2, ry, rodZ, 'chrome', 'x', 12)
    }
  }
  section(-w / 2, -tw / 2, [1.95 - 0.09, 0.98])
  section(tw / 2, w / 2, [1.62])
}
