import * as THREE from 'three'
import type { Kit } from '../scene/fixtureModels'

/**
 * Parametric low-poly furniture, in the same illustrated style as the apartment's fixtures.
 *
 * Every piece is built in its own frame: x across the front (−w/2 … w/2), y up from the floor,
 * z out of the front (the back is at −d/2, usually against a wall). Units are meters.
 *
 * Material slots: 'main' and 'accent' take the piece's two chosen colours ('mainShade' and
 * 'accentShade' are darker versions, for recesses and tufting); 'f-*' slots are fixed
 * (black metal, white bedding, soil, books…).
 */
export type Params = Record<string, string | number | boolean | undefined>

export const M = 'main'
export const A = 'accent'
export const MS = 'mainShade'
/** A lamp's bulb: glows while the lamp is on. */
export const BULB = 'bulb'
const MET = 'f-metal'
const LIN = 'f-linen'

const num = (p: Params, key: string, fallback: number) => (typeof p[key] === 'number' ? (p[key] as number) : fallback)
const str = (p: Params, key: string, fallback: string) => (typeof p[key] === 'string' ? (p[key] as string) : fallback)

/** A little deterministic noise, so books and leaves don't change every rebuild. */
function seeded(seed: number) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

/** A box tilted about x by `angle` (positive tips its top towards the front), standing on y0. */
function tiltedBox(k: Kit, x0: number, x1: number, y0: number, hgt: number, z0: number, depth: number, angle: number, mat: string) {
  const g = new THREE.BoxGeometry(x1 - x0, hgt, depth)
  g.translate(0, hgt / 2, depth / 2)
  g.rotateX(angle)
  g.translate((x0 + x1) / 2, y0, z0)
  k.add(g, mat)
}

/** One leg from the floor to `top` at (x, z); splayed legs lean outward from the centre. */
function leg(k: Kit, kind: string, x: number, z: number, top: number, mat: string) {
  if (top <= 0.005) return
  switch (kind) {
    case 'tapered':
      k.cyl(0.018, top, x, top / 2, z, mat, 'y', 10, 0.011)
      break
    case 'splay': {
      const g = new THREE.CylinderGeometry(0.017, 0.01, top / Math.cos(0.16), 10)
      g.rotateZ(Math.sign(x || 1) * 0.16)
      g.rotateX(-Math.sign(z || 1) * 0.16)
      k.shape(g, mat, x + Math.sign(x || 1) * Math.tan(0.16) * top * 0.5, top / 2, z + Math.sign(z || 1) * Math.tan(0.16) * top * 0.5)
      break
    }
    case 'block':
      k.box(x - 0.028, x + 0.028, 0, top, z - 0.028, z + 0.028, mat)
      break
    case 'metal':
      k.box(x - 0.011, x + 0.011, 0, top, z - 0.011, z + 0.011, mat)
      break
    case 'bun':
      k.cyl(0.04, top, x, top / 2, z, mat, 'y', 12, 0.032)
      break
    default:
      k.cyl(0.018, top, x, top / 2, z, mat, 'y', 10)
  }
}

/** Legs at the corners of a rectangle (inset), plus middle ones under long pieces. */
function legs(k: Kit, kind: string, x0: number, x1: number, z0: number, z1: number, top: number, inset: number, mat: string) {
  const xs = [x0 + inset, x1 - inset]
  if (x1 - x0 > 1.6) xs.push((x0 + x1) / 2)
  for (const x of xs) for (const z of [z0 + inset, z1 - inset]) leg(k, kind, x, z, top, mat)
}

/** Small round buttons on a face at z, in a staggered grid (tufting). */
function tufts(k: Kit, x0: number, x1: number, y0: number, y1: number, z: number) {
  const rows = Math.max(1, Math.round((y1 - y0) / 0.14))
  const cols = Math.max(1, Math.round((x1 - x0) / 0.16))
  for (let r = 0; r < rows; r++) {
    const y = y0 + ((r + 0.5) / rows) * (y1 - y0)
    const off = r % 2 ? 0.5 : 0
    for (let c = 0; c < cols - (off ? 1 : 0); c++) {
      const x = x0 + ((c + 0.5 + off) / cols) * (x1 - x0)
      k.cyl(0.011, 0.012, x, y, z, MS, 'z', 8)
    }
  }
}

// ——— seating: sofas, sectionals, loveseats and armchairs ———
export function sofa(k: Kit, w: number, d: number, h: number, p: Params) {
  const legKind = str(p, 'legs', 'tapered')
  const legH = legKind === 'skirt' ? 0.01 : num(p, 'legH', 0.12)
  const seatH = num(p, 'seatH', 0.44)
  const arm = str(p, 'arm', 'track')
  const armW = arm === 'none' ? 0 : Math.min(num(p, 'armW', 0.15), w * 0.3)
  const armH = arm === 'none' ? 0 : Math.min(h, num(p, 'armH', seatH + 0.2))
  const chaise = str(p, 'chaise', '')
  const mainD = chaise ? Math.min(d, num(p, 'mainD', 0.95)) : d
  const z0 = -d / 2
  const z1 = z0 + mainD
  const backT = num(p, 'backT', 0.15)
  const baseTop = seatH - 0.12
  const tufted = !!p.tufted

  // Plinth and back frame.
  k.box(-w / 2, w / 2, legH, baseTop, z0, z1, M)
  k.box(-w / 2 + armW, w / 2 - armW, baseTop, tufted ? h : h - 0.08, z0, z0 + backT, M)

  // Seat cushions.
  const innerW = w - armW * 2
  const n = Math.max(1, Math.round(num(p, 'cushions', Math.max(1, Math.round(innerW / 0.65)))))
  const gap = 0.012
  const cw = (innerW - gap * (n - 1)) / n
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + armW + i * (cw + gap)
    k.box(x, x + cw, baseTop, seatH, z0 + backT, z1 - 0.012, M)
  }

  // Back: one tufted panel, or loose cushions leaning back.
  if (tufted) {
    k.box(-w / 2 + armW, w / 2 - armW, seatH, h - 0.01, z0 + backT, z0 + backT + 0.06, M)
    tufts(k, -w / 2 + armW + 0.04, w / 2 - armW - 0.04, seatH + 0.05, h - 0.06, z0 + backT + 0.062)
  } else {
    const bh = h - seatH - 0.02
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + armW + i * (cw + gap)
      tiltedBox(k, x, x + cw, seatH - 0.02, bh, z0 + backT - 0.02, 0.16, -0.13, M)
    }
  }

  // Arms.
  for (const s of [-1, 1]) {
    const xo = s * (w / 2)
    const xi = s * (w / 2 - armW)
    const ax0 = Math.min(xo, xi)
    const ax1 = Math.max(xo, xi)
    const armZ1 = chaise && (chaise === 'right') === s > 0 ? d / 2 : z1
    if (arm === 'track') {
      k.box(ax0, ax1, legH, armH, z0, armZ1, M)
    } else if (arm === 'round') {
      k.box(ax0, ax1, legH, armH - armW / 2, z0, armZ1, M)
      k.cyl(armW / 2, armZ1 - z0, (ax0 + ax1) / 2, armH - armW / 2, (z0 + armZ1) / 2, M, 'z', 16)
    } else if (arm === 'rolled') {
      const r = armW * 0.62
      k.box(ax0, ax1, legH, armH - r, z0, armZ1, M)
      k.cyl(r, armZ1 - z0, xo - s * r * 0.8, armH - r, (z0 + armZ1) / 2, M, 'z', 18)
    }
    // Wings on a wingback chair: tall side panels at the back.
    if (p.wings && arm !== 'none') {
      k.box(ax0, ax1, armH - 0.05, h - 0.03, z0, z0 + 0.32, M)
    }
  }

  // A chaise: the seat runs forward on one side.
  const legTop = legH
  if (chaise) {
    const cw2 = Math.min(num(p, 'chaiseW', 0.85), innerW)
    const right = chaise === 'right'
    const cx0 = right ? w / 2 - armW - cw2 : -w / 2 + armW
    const cx1 = cx0 + cw2
    k.box(right ? cx0 : -w / 2, right ? w / 2 : cx1, legH, baseTop, z1, d / 2, M)
    k.box(cx0, cx1, baseTop, seatH, z1 - 0.012, d / 2 - 0.012, M)
    if (legKind !== 'skirt') {
      for (const x of right ? [cx0 + 0.06, w / 2 - 0.06] : [-w / 2 + 0.06, cx1 - 0.06]) leg(k, legKind, x, d / 2 - 0.06, legTop, A)
    }
  }
  if (legKind !== 'skirt') legs(k, legKind, -w / 2, w / 2, z0, z1, legTop, 0.06, A)
}

// ——— beds ———
export function bed(k: Kit, w: number, d: number, h: number, p: Params) {
  const top = num(p, 'frameTop', 0.32)
  const hbT = 0.08
  const zb = -d / 2
  const zf = zb + hbT
  const base = str(p, 'base', 'platform')
  const head = str(p, 'headboard', 'upholstered')

  // Base.
  if (base === 'platform') {
    k.box(-w / 2, w / 2, 0.06, top, zf, d / 2, M)
    k.box(-w / 2 + 0.08, w / 2 - 0.08, 0, 0.06, zf + 0.08, d / 2 - 0.08, MS)
  } else if (base === 'metal') {
    for (const s of [-1, 1]) k.box(s * (w / 2) - 0.015, s * (w / 2) + 0.015, top - 0.07, top - 0.02, zf, d / 2, MET)
    k.box(-w / 2, w / 2, top - 0.07, top - 0.02, d / 2 - 0.03, d / 2, MET)
    k.box(-w / 2 + 0.02, w / 2 - 0.02, top - 0.04, top, zf, d / 2 - 0.02, MS)
    for (const [x, z] of [[-w / 2, d / 2 - 0.02], [w / 2, d / 2 - 0.02]]) k.box(x - 0.015, x + 0.015, 0, top - 0.02, z - 0.015, z + 0.015, MET)
  } else {
    k.box(-w / 2, w / 2, top - 0.14, top, zf, d / 2, M)
    legs(k, 'tapered', -w / 2, w / 2, zf, d / 2, top - 0.14, 0.05, M)
  }

  // Mattress, duvet with a folded-back top, pillows (stopping short of a footboard).
  const foot = num(p, 'foot', 0)
  const zEnd = foot > 0 ? d / 2 - 0.08 : d / 2
  k.box(-w / 2 + 0.02, w / 2 - 0.02, top, top + 0.24, zf + 0.01, zEnd - 0.02, LIN)
  const zDuvet = zf + (zEnd - zf) * 0.32
  k.box(-w / 2 + 0.004, w / 2 - 0.004, top + 0.1, top + 0.28, zDuvet, zEnd - 0.004, A)
  k.box(-w / 2 + 0.003, w / 2 - 0.003, top + 0.26, top + 0.29, zDuvet, zDuvet + 0.28, LIN)
  const count = w > 1.75 ? 3 : w > 1.15 ? 2 : 1
  const pw = (w - 0.1) / count - 0.03
  for (let i = 0; i < count; i++) {
    const x = -w / 2 + 0.05 + 0.015 + i * (pw + 0.03)
    tiltedBox(k, x, x + pw, top + 0.2, 0.14, zf + 0.04, 0.42, -0.35, LIN)
  }

  // Headboard.
  const hb0 = base === 'metal' ? 0 : Math.max(0, top - 0.12)
  const zc = (zb + zf) / 2
  switch (head) {
    case 'panel':
      k.box(-w / 2, w / 2, hb0, h, zb, zf, M)
      break
    case 'upholstered':
    case 'wingback':
    case 'tufted': {
      const r = hbT / 2
      k.box(-w / 2, w / 2, hb0, h - r, zb, zf, M)
      k.cyl(r, w, 0, h - r, zc, M, 'x', 16)
      if (head !== 'upholstered' || p.tufted) tufts(k, -w / 2 + 0.08, w / 2 - 0.08, top + 0.35, h - 0.1, zf + 0.002)
      if (head === 'wingback') {
        for (const s of [-1, 1]) k.box(s * (w / 2) - (s > 0 ? 0.09 : 0), s * (w / 2) + (s < 0 ? 0.09 : 0), hb0, h - 0.06, zf, zf + 0.24, M)
      }
      break
    }
    case 'channel': {
      k.box(-w / 2, w / 2, hb0, h - 0.06, zb, zb + 0.03, M)
      const n = Math.max(4, Math.round(w / 0.15))
      const cw = w / n
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + (i + 0.5) * cw
        k.box(x - cw / 2 + 0.004, x + cw / 2 - 0.004, hb0, h - cw / 2, zb + 0.02, zf, M)
        k.cyl(cw / 2 - 0.004, hbT - 0.02, x, h - cw / 2, (zb + 0.02 + zf) / 2, M, 'z', 12)
      }
      break
    }
    case 'slat': {
      for (const s of [-1, 1]) k.box(s * (w / 2) - (s > 0 ? 0.07 : 0), s * (w / 2) + (s < 0 ? 0.07 : 0), 0, h, zb, zf, M)
      k.box(-w / 2, w / 2, h - 0.1, h, zb, zf, M)
      k.box(-w / 2, w / 2, top - 0.02, top + 0.08, zb, zf, M)
      const n = Math.max(3, Math.round((w - 0.14) / 0.13))
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + 0.07 + ((i + 0.5) / n) * (w - 0.14)
        k.box(x - 0.03, x + 0.03, top + 0.08, h - 0.1, zb + 0.015, zf - 0.015, M)
      }
      break
    }
    case 'metal': {
      for (const s of [-1, 1]) k.cyl(0.02, h, s * (w / 2 - 0.02), h / 2, zc, MET, 'y', 10)
      k.cyl(0.014, w - 0.04, 0, h - 0.03, zc, MET, 'x', 10)
      k.cyl(0.012, w - 0.04, 0, top + 0.05, zc, MET, 'x', 10)
      const n = Math.max(4, Math.round(w / 0.12))
      for (let i = 1; i < n; i++) k.cyl(0.007, h - top - 0.08, -w / 2 + 0.02 + (i / n) * (w - 0.04), (h + top + 0.02) / 2, zc, MET, 'y', 8)
      break
    }
  }

  // Footboard.
  if (foot > 0) {
    const zfb = d / 2 - 0.04
    if (head === 'metal') {
      for (const s of [-1, 1]) k.cyl(0.02, foot, s * (w / 2 - 0.02), foot / 2, zfb, MET, 'y', 10)
      k.cyl(0.014, w - 0.04, 0, foot - 0.03, zfb, MET, 'x', 10)
      const n = Math.max(4, Math.round(w / 0.12))
      for (let i = 1; i < n; i++) k.cyl(0.007, foot - top - 0.05, -w / 2 + 0.02 + (i / n) * (w - 0.04), (foot + top - 0.01) / 2, zfb, MET, 'y', 8)
    } else {
      for (const s of [-1, 1]) k.box(s * (w / 2) - (s > 0 ? 0.07 : 0), s * (w / 2) + (s < 0 ? 0.07 : 0), 0, foot, d / 2 - 0.07, d / 2, M)
      k.box(-w / 2, w / 2, top - 0.02, foot - 0.02, d / 2 - 0.06, d / 2 - 0.01, M)
    }
  }
}

// ——— case goods: nightstands, dressers, media consoles, sideboards ———
type Cell = 'drawer' | 'door' | 'open' | 'slat'

export function casegood(k: Kit, w: number, d: number, h: number, p: Params) {
  const legKind = str(p, 'legs', 'plinth')
  const legH = legKind === 'plinth' ? 0 : num(p, 'legH', 0.15)
  const topT = 0.025
  const y0 = legH > 0 ? legH : 0.07
  const zFront = d / 2 - 0.02
  if (legKind === 'plinth') k.box(-w / 2 + 0.03, w / 2 - 0.03, 0, 0.07, -d / 2 + 0.03, d / 2 - 0.05, MS)
  else legs(k, legKind, -w / 2, w / 2, -d / 2, d / 2 - 0.02, legH, 0.045, A)
  k.box(-w / 2, w / 2, y0, h - topT, -d / 2, zFront, M)
  k.box(-w / 2 - 0.008, w / 2 + 0.008, h - topT, h, -d / 2, d / 2 + 0.006, M)

  // The front, as columns of cells.
  const layout = str(p, 'layout', 'drawers')
  const cols: { frac: number; cells: { frac: number; kind: Cell }[] }[] = []
  if (layout === 'drawers') {
    const rows = Math.max(1, num(p, 'rows', 3))
    const nc = Math.max(1, num(p, 'cols', 1))
    for (let c = 0; c < nc; c++) cols.push({ frac: 1 / nc, cells: Array.from({ length: rows }, () => ({ frac: 1 / rows, kind: 'drawer' as Cell })) })
  } else if (layout === 'drawer-open') {
    cols.push({ frac: 1, cells: [{ frac: 0.35, kind: 'drawer' }, { frac: 0.65, kind: 'open' }] })
  } else if (layout === 'tv') {
    cols.push({ frac: 0.3, cells: [{ frac: 1, kind: 'door' }] })
    cols.push({ frac: 0.4, cells: [{ frac: 0.5, kind: 'open' }, { frac: 0.5, kind: 'open' }] })
    cols.push({ frac: 0.3, cells: [{ frac: 1, kind: 'door' }] })
  } else if (layout === 'doors' || layout === 'slat-doors') {
    const n = Math.max(1, num(p, 'doors', 2))
    for (let c = 0; c < n; c++) cols.push({ frac: 1 / n, cells: [{ frac: 1, kind: layout === 'doors' ? 'door' : 'slat' }] })
  }
  const fx0 = -w / 2 + 0.012
  const fx1 = w / 2 - 0.012
  const fy0 = y0 + 0.012
  const fy1 = h - topT - 0.008
  const g = 0.004
  const pull = str(p, 'pull', 'bar')
  let x = fx0
  cols.forEach((col, ci) => {
    const cx1 = x + col.frac * (fx1 - fx0)
    let y = fy1
    for (const cell of col.cells) {
      const cy0 = y - cell.frac * (fy1 - fy0)
      if (cell.kind === 'open') {
        k.box(x + 0.02, cx1 - 0.02, cy0 + 0.02, y - 0.02, zFront - 0.001, zFront + 0.001, MS)
        k.box(x + g, cx1 - g, cy0 + g, cy0 + 0.02, zFront, zFront + 0.006, M)
      } else {
        k.box(x + g, cx1 - g, cy0 + g, y - g, zFront, zFront + 0.02, M)
        if (cell.kind === 'slat') {
          for (let sx = x + 0.03; sx < cx1 - 0.02; sx += 0.03) k.box(sx - 0.003, sx + 0.003, cy0 + 0.02, y - 0.02, zFront + 0.02, zFront + 0.023, MS)
        }
        const mx = (x + cx1) / 2
        const my = (cy0 + y) / 2
        const zf = zFront + 0.02
        if (cell.kind === 'drawer') {
          if (pull === 'bar') k.box(mx - Math.min(0.08, (cx1 - x) * 0.25), mx + Math.min(0.08, (cx1 - x) * 0.25), my - 0.006, my + 0.006, zf + 0.012, zf + 0.022, A)
          else if (pull === 'knob') {
            const xs = cx1 - x > 0.55 ? [x + (cx1 - x) * 0.25, cx1 - (cx1 - x) * 0.25] : [mx]
            for (const kx of xs) k.cyl(0.014, 0.022, kx, my, zf + 0.011, A, 'z', 12)
          } else k.box(x + g, cx1 - g, y - g - 0.012, y - g, zf - 0.001, zf + 0.001, MS) // finger groove
        } else if (pull !== 'none') {
          // Doors pull at the edge nearest the middle of the piece.
          const px = ci < cols.length / 2 ? cx1 - 0.035 : x + 0.035
          k.box(px - 0.006, px + 0.006, my - 0.07, my + 0.07, zf + 0.012, zf + 0.022, A)
        }
      }
      y = cy0
    }
    x = cx1
  })
}

// ——— tables: coffee, side, dining, desks ———
export function table(k: Kit, w: number, d: number, h: number, p: Params) {
  const t = num(p, 'topT', 0.035)
  const shape = str(p, 'shape', 'rect')
  const under = h - t
  if (shape === 'rect') k.box(-w / 2, w / 2, under, h, -d / 2, d / 2, M)
  else k.shape(new THREE.CylinderGeometry(0.5, 0.5, t, 40), M, 0, h - t / 2, 0, [w, 1, d])

  const legKind = str(p, 'legs', 'tapered4')
  const inset = shape === 'rect' ? 0.05 : Math.min(w, d) * 0.2
  switch (legKind) {
    case 'tapered4':
    case 'splay4':
      legs(k, legKind === 'splay4' ? 'splay' : 'tapered', -w / 2, w / 2, -d / 2, d / 2, under, inset, A)
      if (shape === 'rect' && p.apron !== false) k.box(-w / 2 + 0.04, w / 2 - 0.04, under - 0.08, under, -d / 2 + 0.04, d / 2 - 0.04, A)
      break
    case 'hairpin':
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          const x = sx * (w / 2 - 0.06)
          const z = sz * (d / 2 - 0.06)
          for (const o of [-0.035, 0.035])
            k.tube([new THREE.Vector3(x + o, under, z), new THREE.Vector3(x + o * 0.5, under * 0.5, z), new THREE.Vector3(x, 0.005, z)], 0.006, A, 4)
        }
      break
    case 'waterfall':
      for (const s of [-1, 1]) k.box(s * (w / 2) - (s > 0 ? t : 0), s * (w / 2) + (s < 0 ? t : 0), 0, under, -d / 2, d / 2, M)
      break
    case 'trestle':
      for (const s of [-1, 1]) {
        const x = s * (w / 2 - Math.min(0.25, w * 0.2))
        k.box(x - 0.045, x + 0.045, 0.06, under, -0.06, 0.06, A)
        k.box(x - 0.05, x + 0.05, 0, 0.06, -d / 2 + 0.08, d / 2 - 0.08, A)
        k.box(x - 0.045, x + 0.045, under - 0.06, under, -d / 2 + 0.1, d / 2 - 0.1, A)
      }
      k.box(-(w / 2 - Math.min(0.25, w * 0.2)), w / 2 - Math.min(0.25, w * 0.2), 0.28, 0.35, -0.025, 0.025, A)
      break
    case 'pedestal':
      k.cyl(0.05, under, 0, under / 2, 0, A, 'y', 16)
      k.cyl(Math.min(w, d) * 0.3, 0.03, 0, 0.015, 0, A, 'y', 28)
      break
    case 'tulip':
      k.cyl(0.035, under - 0.04, 0, (under - 0.04) / 2 + 0.04, 0, A, 'y', 20, 0.06)
      k.cyl(Math.min(w, d) * 0.28, 0.04, 0, 0.02, 0, A, 'y', 32, Math.min(w, d) * 0.3)
      break
    case 'drum':
      if (shape === 'rect') k.box(-w * 0.3, w * 0.3, 0, under, -d * 0.3, d * 0.3, A)
      else k.shape(new THREE.CylinderGeometry(0.5, 0.5, under, 32), A, 0, under / 2, 0, [w * 0.7, 1, d * 0.7])
      break
    case 'tripod':
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2
        const r = Math.min(w, d) * 0.36
        k.tube([new THREE.Vector3(Math.cos(a) * r * 0.45, under, Math.sin(a) * r * 0.45), new THREE.Vector3(Math.cos(a) * r, 0.005, Math.sin(a) * r)], 0.014, A, 2)
      }
      break
    case 'metalframe':
      for (const s of [-1, 1]) {
        const x = s * (w / 2 - 0.03)
        for (const z of [-d / 2 + 0.03, d / 2 - 0.03]) k.box(x - 0.015, x + 0.015, 0, under, z - 0.015, z + 0.015, A)
        k.box(x - 0.015, x + 0.015, 0.1, 0.13, -d / 2 + 0.03, d / 2 - 0.03, A)
        k.box(x - 0.015, x + 0.015, under - 0.03, under, -d / 2 + 0.03, d / 2 - 0.03, A)
      }
      k.box(-w / 2 + 0.03, w / 2 - 0.03, under - 0.03, under, -d / 2 + 0.015, -d / 2 + 0.045, A)
      break
  }
  if (p.shelf) {
    if (shape === 'rect') k.box(-w / 2 + 0.06, w / 2 - 0.06, 0.12, 0.14, -d / 2 + 0.06, d / 2 - 0.06, M)
    else k.shape(new THREE.CylinderGeometry(0.5, 0.5, 0.02, 32), M, 0, 0.13, 0, [w * 0.72, 1, d * 0.72])
  }
  if (p.drawer && shape === 'rect') {
    k.box(-w * 0.22, w * 0.22, under - 0.09, under - 0.01, d / 2 - 0.045, d / 2 - 0.025, M)
    k.box(-0.05, 0.05, under - 0.056, under - 0.044, d / 2 - 0.025, d / 2 - 0.013, MET)
  }
}

// ——— chairs: dining, desk ———
export function chair(k: Kit, w: number, d: number, h: number, p: Params) {
  const seatH = num(p, 'seatH', 0.46)
  const back = str(p, 'back', 'solid')
  const upholstered = back === 'upholstered'
  const st = upholstered ? 0.08 : 0.035
  const legKind = str(p, 'legs', 'tapered')
  const zb = -d / 2

  if (p.base === 'star') {
    // Office chair: five-star base on casters, gas column, padded seat and back on a post.
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2
      const r = Math.min(w, d) * 0.46
      k.tube([new THREE.Vector3(0, 0.09, 0), new THREE.Vector3(Math.cos(a) * r, 0.06, Math.sin(a) * r)], 0.016, MET, 2)
      k.cyl(0.025, 0.04, Math.cos(a) * r, 0.025, Math.sin(a) * r, MET, 'y', 10)
    }
    k.cyl(0.025, seatH - 0.17, 0, (seatH - 0.17) / 2 + 0.09, 0, MET, 'y', 12)
    k.box(-w * 0.42, w * 0.42, seatH - 0.08, seatH, -d * 0.4, d * 0.42, M)
    k.box(-0.025, 0.025, seatH - 0.05, seatH + 0.18, zb + 0.04, zb + 0.07, MET)
    tiltedBox(k, -w * 0.38, w * 0.38, seatH + 0.14, h - seatH - 0.14, zb + 0.03, 0.06, -0.12, M)
    for (const s of [-1, 1]) {
      k.box(s * w * 0.42 - 0.015, s * w * 0.42 + 0.015, seatH, seatH + 0.2, -0.04, 0.0, MET)
      k.box(s * w * 0.42 - 0.03, s * w * 0.42 + 0.03, seatH + 0.2, seatH + 0.225, -0.16, 0.08, M)
    }
    return
  }

  // Seat.
  if (p.round) k.cyl(Math.min(w, d) / 2, st, 0, seatH - st / 2, 0, M, 'y', 28)
  else k.box(-w / 2, w / 2, seatH - st, seatH, zb, d / 2, M)
  legs(k, legKind, -w / 2, w / 2, zb, d / 2, seatH - st, 0.03, A)
  // A counter or bar stool gets a footrest ring.
  if (seatH > 0.58) {
    const y = seatH * 0.38
    const x = w / 2 - 0.05
    const z = d / 2 - 0.05
    const r = 0.009
    k.box(-x, x, y - r, y + r, -z - r, -z + r, A)
    k.box(-x, x, y - r, y + r, z - r, z + r, A)
    k.box(-x - r, -x + r, y - r, y + r, -z, z, A)
    k.box(x - r, x + r, y - r, y + r, -z, z, A)
  }

  const postX = w / 2 - 0.03
  switch (back) {
    case 'solid':
      for (const s of [-1, 1]) k.box(s * postX - 0.015, s * postX + 0.015, seatH, seatH + 0.22, zb + 0.015, zb + 0.045, A)
      tiltedBox(k, -w / 2 + 0.01, w / 2 - 0.01, seatH + 0.16, h - seatH - 0.16, zb + 0.005, 0.025, -0.1, M)
      break
    case 'upholstered':
      tiltedBox(k, -w / 2, w / 2, seatH - 0.02, h - seatH + 0.02, zb, 0.07, -0.09, M)
      break
    case 'spindle': {
      k.box(-w / 2 + 0.01, w / 2 - 0.01, h - 0.06, h, zb, zb + 0.035, M)
      const n = 5
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + 0.05 + (i / (n - 1)) * (w - 0.1)
        k.cyl(0.008, h - seatH - 0.06, x, (h - 0.06 + seatH) / 2, zb + 0.018, A, 'y', 8)
      }
      break
    }
    case 'ladder':
      for (const s of [-1, 1]) k.box(s * postX - 0.017, s * postX + 0.017, seatH, h, zb + 0.005, zb + 0.04, A)
      for (const y of [h - 0.05, h - 0.17, h - 0.29]) k.box(-postX, postX, y - 0.04, y, zb + 0.01, zb + 0.032, M)
      break
    case 'cafe': {
      const z = zb + 0.02
      k.tube(
        [
          new THREE.Vector3(-w / 2 + 0.03, seatH, z),
          new THREE.Vector3(-w / 2 + 0.03, h - 0.09, z - 0.01),
          new THREE.Vector3(0, h, z - 0.02),
          new THREE.Vector3(w / 2 - 0.03, h - 0.09, z - 0.01),
          new THREE.Vector3(w / 2 - 0.03, seatH, z),
        ],
        0.009,
        A,
        24,
      )
      k.box(-w / 2 + 0.04, w / 2 - 0.04, h - 0.16, h - 0.1, z - 0.02, z - 0.005, A)
      break
    }
    case 'shell':
      tiltedBox(k, -w / 2, w / 2, seatH - 0.02, h - seatH + 0.02, zb, 0.02, -0.2, M)
      for (const s of [-1, 1]) tiltedBox(k, s * (w / 2) - 0.01, s * (w / 2) + 0.01, seatH - 0.02, 0.18, zb + 0.02, d * 0.6, -0.05, M)
      break
  }
}

// ——— rugs ———
export function rug(k: Kit, w: number, d: number, _h: number, p: Params) {
  const t = 0.012
  const pattern = str(p, 'pattern', 'border')
  if (p.round) {
    k.shape(new THREE.CylinderGeometry(0.5, 0.5, t, 48), pattern === 'solid' ? M : A, 0, t / 2, 0, [w, 1, d])
    if (pattern !== 'solid') k.shape(new THREE.CylinderGeometry(0.5, 0.5, t, 48), M, 0, t / 2 + 0.0008, 0, [w - 0.2, 1, d - 0.2])
    return
  }
  if (pattern === 'solid') {
    k.box(-w / 2, w / 2, 0, t, -d / 2, d / 2, M)
  } else if (pattern === 'border' || pattern === 'double') {
    const b = Math.min(0.12, Math.min(w, d) * 0.1)
    k.box(-w / 2, w / 2, 0, t, -d / 2, d / 2, A)
    k.box(-w / 2 + b, w / 2 - b, 0, t + 0.0008, -d / 2 + b, d / 2 - b, M)
    if (pattern === 'double') {
      const b2 = b * 1.8
      k.box(-w / 2 + b2, w / 2 - b2, 0, t + 0.0012, -d / 2 + b2, d / 2 - b2, A)
      k.box(-w / 2 + b2 + 0.03, w / 2 - b2 - 0.03, 0, t + 0.0016, -d / 2 + b2 + 0.03, d / 2 - b2 - 0.03, M)
    }
  } else if (pattern === 'stripes') {
    k.box(-w / 2, w / 2, 0, t, -d / 2, d / 2, M)
    const n = Math.max(3, Math.round(d / 0.25))
    for (let i = 1; i < n; i += 2) {
      const z = -d / 2 + (i / n) * d
      k.box(-w / 2, w / 2, 0, t + 0.0008, z, z + d / n, A)
    }
  } else if (pattern === 'grid') {
    // Windowpane: thin lines in a grid, inside a border.
    k.box(-w / 2, w / 2, 0, t, -d / 2, d / 2, M)
    const lw = 0.025
    const nx = Math.max(2, Math.round(w / 0.5))
    const nz = Math.max(2, Math.round(d / 0.5))
    for (let i = 0; i <= nx; i++) {
      const x = -w / 2 + 0.06 + (i / nx) * (w - 0.12)
      k.box(x - lw / 2, x + lw / 2, 0, t + 0.0008, -d / 2 + 0.06, d / 2 - 0.06, A)
    }
    for (let j = 0; j <= nz; j++) {
      const z = -d / 2 + 0.06 + (j / nz) * (d - 0.12)
      k.box(-w / 2 + 0.06, w / 2 - 0.06, 0, t + 0.0008, z - lw / 2, z + lw / 2, A)
    }
  } else if (pattern === 'checker') {
    k.box(-w / 2, w / 2, 0, t, -d / 2, d / 2, M)
    const nx = Math.max(2, Math.round(w / 0.4))
    const nz = Math.max(2, Math.round(d / 0.4))
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) {
        if ((i + j) % 2) continue
        const x = -w / 2 + (i / nx) * w
        const z = -d / 2 + (j / nz) * d
        k.box(x, x + w / nx, 0, t + 0.0008, z, z + d / nz, A)
      }
  } else if (pattern === 'medallion') {
    // Traditional: border, inner field, centre medallion and corner pieces.
    const b = Math.min(0.16, Math.min(w, d) * 0.11)
    k.box(-w / 2, w / 2, 0, t, -d / 2, d / 2, A)
    k.box(-w / 2 + b, w / 2 - b, 0, t + 0.0006, -d / 2 + b, d / 2 - b, M)
    k.box(-w / 2 + b + 0.04, w / 2 - b - 0.04, 0, t + 0.0009, -d / 2 + b + 0.04, -d / 2 + b + 0.06, A)
    k.box(-w / 2 + b + 0.04, w / 2 - b - 0.04, 0, t + 0.0009, d / 2 - b - 0.06, d / 2 - b - 0.04, A)
    k.box(-w / 2 + b + 0.04, -w / 2 + b + 0.06, 0, t + 0.0009, -d / 2 + b + 0.04, d / 2 - b - 0.04, A)
    k.box(w / 2 - b - 0.06, w / 2 - b - 0.04, 0, t + 0.0009, -d / 2 + b + 0.04, d / 2 - b - 0.04, A)
    const g = new THREE.CylinderGeometry(0.5, 0.5, 0.001, 4)
    k.shape(g, A, 0, t + 0.0012, 0, [Math.min(w, d) * 0.5, 1, Math.min(w, d) * 0.5 * Math.max(1, d / w)])
    const g2 = new THREE.CylinderGeometry(0.5, 0.5, 0.001, 4)
    k.shape(g2, M, 0, t + 0.0015, 0, [Math.min(w, d) * 0.3, 1, Math.min(w, d) * 0.3 * Math.max(1, d / w)])
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const c = new THREE.BoxGeometry(0.16, 0.001, 0.16)
        c.rotateY(Math.PI / 4)
        k.shape(c, A, sx * (w / 2 - b - 0.2), t + 0.0012, sz * (d / 2 - b - 0.2))
      }
  } else if (pattern === 'diamond') {
    k.box(-w / 2, w / 2, 0, t, -d / 2, d / 2, M)
    const n = Math.max(2, Math.round(w / 0.45))
    const m = Math.max(2, Math.round(d / 0.45))
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        const g = new THREE.BoxGeometry(0.16, 0.001, 0.16)
        g.rotateY(Math.PI / 4)
        k.shape(g, A, -w / 2 + ((i + 0.5) / n) * w, t + 0.0005, -d / 2 + ((j + 0.5) / m) * d, [Math.min(1.6, w / n / 0.3), 1, Math.min(1.6, d / m / 0.3)])
      }
  }
}

// ——— shelving ———
export function bookshelf(k: Kit, w: number, d: number, h: number, p: Params) {
  const t = 0.02
  const kind = str(p, 'kind', 'classic')
  const rand = seeded(Math.round(w * 1000 + h * 7))
  const books = (x0: number, x1: number, y: number, z0: number, z1: number, maxH: number) => {
    if (!p.books) return
    let x = x0 + 0.02
    const end = x0 + (x1 - x0) * (0.5 + rand() * 0.4)
    while (x < end) {
      const bw = 0.02 + rand() * 0.025
      const bh = Math.min(maxH - 0.02, 0.17 + rand() * 0.1)
      k.box(x, x + bw, y, y + bh, z0 + 0.02, z0 + Math.min(z1 - z0 - 0.01, 0.16 + rand() * 0.05), `f-book${1 + Math.floor(rand() * 4)}`)
      x += bw + 0.002
    }
  }
  if (kind === 'ladder') {
    // Leaning against the wall: rails run from the floor at the front to the wall at the top.
    const run = d - 0.03
    const angle = Math.atan2(run, h)
    const len = Math.hypot(run, h)
    for (const s of [-1, 1]) {
      const g = new THREE.BoxGeometry(0.035, len, 0.03)
      g.rotateX(-angle)
      k.shape(g, M, s * (w / 2 - 0.018), h / 2, (d / 2 - 0.015 + -d / 2 + 0.015) / 2)
    }
    const n = Math.max(3, num(p, 'shelves', 5))
    for (let i = 0; i < n; i++) {
      const y = 0.12 + (i / (n - 1)) * (h - 0.3)
      const zr = d / 2 - 0.015 - (y / h) * run
      const z0 = Math.max(-d / 2, zr - Math.max(0.16, (run * (1 - y / h)) * 0.95))
      k.box(-w / 2 + 0.035, w / 2 - 0.035, y, y + t, z0, zr, M)
      books(-w / 2 + 0.035, w / 2 - 0.035, y + t, z0, zr, 0.3)
    }
    return
  }
  if (kind === 'cube') {
    const cols = Math.max(1, Math.round(w / 0.36))
    const rows = Math.max(1, Math.round(h / 0.36))
    k.box(-w / 2, w / 2, 0, h, -d / 2, -d / 2 + 0.006, A)
    for (let c = 0; c <= cols; c++) {
      const x = -w / 2 + (c / cols) * (w - t)
      k.box(x, x + t, 0, h, -d / 2, d / 2, M)
    }
    for (let r = 0; r <= rows; r++) {
      const y = (r / rows) * (h - t)
      k.box(-w / 2, w / 2, y, y + t, -d / 2, d / 2, M)
      if (r < rows)
        for (let c = 0; c < cols; c++) if (rand() > 0.45) books(-w / 2 + (c / cols) * (w - t) + t, -w / 2 + ((c + 1) / cols) * (w - t), y + t, -d / 2, d / 2, h / rows - t)
    }
    return
  }
  // Classic: sides, top, kick base, back panel, evenly spaced shelves.
  for (const s of [-1, 1]) k.box(s * (w / 2) - (s > 0 ? t : 0), s * (w / 2) + (s < 0 ? t : 0), 0, h, -d / 2, d / 2, M)
  k.box(-w / 2, w / 2, h - t, h, -d / 2, d / 2, M)
  k.box(-w / 2 + t, w / 2 - t, 0, 0.07, -d / 2, d / 2 - 0.015, M)
  k.box(-w / 2 + t, w / 2 - t, 0.07, h - t, -d / 2, -d / 2 + 0.008, A)
  const n = Math.max(2, num(p, 'shelves', Math.round((h - 0.1) / 0.34)))
  for (let i = 0; i <= n; i++) {
    const y = 0.07 + (i / n) * (h - t - 0.07) - (i === n ? t : 0)
    if (i > 0 && i < n) k.box(-w / 2 + t, w / 2 - t, y, y + t, -d / 2, d / 2 - 0.005, M)
    if (i < n) books(-w / 2 + t, w / 2 - t, y + (i > 0 ? t : 0), -d / 2, d / 2, (h - 0.1) / n - t)
  }
}

// ——— lamps ———
export function floorLamp(k: Kit, w: number, d: number, h: number, p: Params) {
  const kind = str(p, 'kind', 'stick')
  if (kind === 'arc') {
    const zb = -d / 2 + 0.16
    k.box(-0.15, 0.15, 0, 0.08, zb - 0.15, zb + 0.15, A)
    const zt = d / 2 - 0.24
    k.tube(
      [
        new THREE.Vector3(0, 0.08, zb),
        new THREE.Vector3(0, h * 0.6, zb),
        new THREE.Vector3(0, h * 0.95, zb + (zt - zb) * 0.35),
        new THREE.Vector3(0, h, zb + (zt - zb) * 0.75),
        new THREE.Vector3(0, h - 0.2, zt),
      ],
      0.011,
      A,
      32,
    )
    k.shape(new THREE.SphereGeometry(0.22, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), M, 0, h - 0.34, zt)
    bulb(k, lampLight('floor', w, d, h, p))
    return
  }
  if (kind === 'tripod') {
    const top = h - 0.42
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 2
      const r = Math.min(w, d) * 0.42
      k.tube([new THREE.Vector3(0, top, 0), new THREE.Vector3(Math.cos(a) * r, 0.005, Math.sin(a) * r)], 0.014, A, 2)
    }
    k.cyl(0.24, 0.34, 0, h - 0.2, 0, M, 'y', 28, 0.26)
    bulb(k, lampLight('floor', w, d, h, p))
    return
  }
  // Stick: round base, thin pole, drum shade.
  k.cyl(Math.min(w, d) * 0.42, 0.025, 0, 0.0125, 0, A, 'y', 28)
  k.cyl(0.012, h - 0.3, 0, (h - 0.3) / 2, 0, A, 'y', 10)
  k.cyl(0.18, 0.3, 0, h - 0.15, 0, M, 'y', 28, 0.2)
  bulb(k, lampLight('floor', w, d, h, p))
}

// ——— table lamps (they sit on whatever table, nightstand or dresser they're placed over) ———
export function tableLamp(k: Kit, w: number, d: number, h: number, p: Params) {
  const kind = str(p, 'kind', 'gourd')
  const r = Math.min(w, d) / 2
  switch (kind) {
    case 'mushroom': {
      // A mid-century mushroom: a column under a wide dome.
      k.cyl(r * 0.5, 0.02, 0, 0.01, 0, A, 'y', 24)
      k.cyl(r * 0.16, h * 0.6, 0, h * 0.3, 0, A, 'y', 16)
      const g = new THREE.SphereGeometry(r * 0.98, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2)
      g.scale(1, 0.85, 1)
      k.shape(g, M, 0, h - r * 0.98 * 0.85, 0)
      break
    }
    case 'globe': {
      // An opal glass globe on a short drum base: the globe itself glows.
      const R = Math.min(r * 0.95, (h * 0.75) / 2)
      k.cyl(r * 0.42, h - 2 * R, 0, (h - 2 * R) / 2, 0, A, 'y', 24, r * 0.5)
      k.shape(new THREE.SphereGeometry(R, 24, 16), M, 0, h - R, 0)
      break
    }
    case 'stick': {
      // A slim stem on a round foot, under a tapered (empire) shade.
      const sh = h * 0.38
      k.cyl(r * 0.5, 0.02, 0, 0.01, 0, A, 'y', 24)
      k.cyl(0.008, h - sh * 0.6, 0, (h - sh * 0.6) / 2, 0, A, 'y', 10)
      k.cyl(r * 0.55, sh, 0, h - sh / 2, 0, M, 'y', 28, r * 0.98)
      break
    }
    default: {
      // Gourd: a round ceramic body and neck under a drum shade.
      const sh = h * 0.38
      const rb = r * 0.55
      const body = new THREE.SphereGeometry(rb, 20, 14)
      body.scale(1, 1.15, 1)
      k.shape(body, A, 0, rb * 1.15, 0)
      k.cyl(rb * 0.25, h - sh * 0.7 - rb * 2.1, 0, (h - sh * 0.7 + rb * 2.1) / 2, 0, A, 'y', 14, rb * 0.35)
      k.cyl(r * 0.8, sh, 0, h - sh / 2, 0, M, 'y', 28, r * 0.95)
    }
  }
  bulb(k, lampLight('table', w, d, h, p))
}

function bulb(k: Kit, [x, y, z]: [number, number, number]) {
  k.shape(new THREE.SphereGeometry(0.03, 12, 8), BULB, x, y, z)
}

/** Where a lamp's light comes from, in the piece's frame. */
export function lampLight(type: 'floor' | 'table', w: number, d: number, h: number, p: Params): [number, number, number] {
  const kind = str(p, 'kind', type === 'floor' ? 'stick' : 'gourd')
  const r = Math.min(w, d) / 2
  if (type === 'floor') {
    if (kind === 'arc') return [0, h - 0.4, d / 2 - 0.24]
    if (kind === 'tripod') return [0, h - 0.22, 0]
    return [0, h - 0.17, 0]
  }
  if (kind === 'mushroom') return [0, h - r * 0.98 * 0.85 - 0.02, 0]
  if (kind === 'globe') return [0, h - Math.min(r * 0.95, (h * 0.75) / 2), 0]
  return [0, h - h * 0.38 * 0.6, 0]
}

// ——— plants ———
export function plant(k: Kit, w: number, d: number, h: number, p: Params) {
  const kind = str(p, 'kind', 'bush')
  const r = Math.min(w, d) * 0.4
  const ph = Math.min(num(p, 'potH', 0.32), h * 0.5)
  k.cyl(r, ph, 0, ph / 2, 0, M, 'y', 20, r * 0.78)
  k.cyl(r * 0.92, 0.01, 0, ph - 0.01, 0, 'f-soil', 'y', 20)
  const rand = seeded(Math.round(h * 997 + w * 31))
  if (kind === 'snake') {
    for (let i = 0; i < 11; i++) {
      const a = rand() * Math.PI * 2
      const off = rand() * r * 0.5
      const bh = (h - ph) * (0.6 + rand() * 0.4)
      const g = new THREE.BoxGeometry(0.06, bh, 0.012)
      g.translate(0, bh / 2, 0)
      g.rotateZ((rand() - 0.5) * 0.3)
      g.rotateY(a)
      k.shape(g, A, Math.cos(a) * off, ph - 0.01, Math.sin(a) * off)
    }
  } else if (kind === 'fiddle' || kind === 'olive') {
    const trunkH = (h - ph) * (kind === 'olive' ? 0.55 : 0.4)
    k.cyl(kind === 'olive' ? 0.025 : 0.015, trunkH, 0, ph + trunkH / 2, 0, 'f-trunk', 'y', 8)
    const n = kind === 'olive' ? 26 : 16
    for (let i = 0; i < n; i++) {
      const y = ph + trunkH * 0.9 + rand() * (h - ph - trunkH * 0.9 - 0.08)
      const a = rand() * Math.PI * 2
      const rr = (kind === 'olive' ? 0.1 : 0.05) + rand() * Math.min(w, d) * 0.35
      if (kind === 'olive') {
        k.shape(new THREE.IcosahedronGeometry(0.07 + rand() * 0.05, 0), A, Math.cos(a) * rr, y, Math.sin(a) * rr)
      } else {
        const g = new THREE.SphereGeometry(0.1, 6, 4)
        g.scale(0.8, 1.25, 0.18)
        g.rotateX(-0.6 - rand() * 0.5)
        g.rotateY(a)
        k.shape(g, A, Math.cos(a) * rr, y, Math.sin(a) * rr)
      }
    }
  } else if (kind === 'monstera') {
    // Big split leaves on long stems, arching out of the pot.
    const n = 11
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand() * 0.5
      const reach = Math.min(w, d) * (0.25 + rand() * 0.2)
      const top = ph + (h - ph) * (0.45 + rand() * 0.5)
      const tip = new THREE.Vector3(Math.cos(a) * reach, top, Math.sin(a) * reach)
      k.tube([new THREE.Vector3(0, ph, 0), new THREE.Vector3(Math.cos(a) * reach * 0.4, top * 0.9, Math.sin(a) * reach * 0.4), tip], 0.006, A, 8)
      const s = 0.13 + rand() * 0.07
      for (const side of [-1, 1]) {
        // Each leaf in two halves with a gap, for the split look.
        const g = new THREE.SphereGeometry(s, 8, 5)
        g.scale(0.55, 0.05, 1)
        g.translate(side * s * 0.33, 0, s * 0.55)
        g.rotateX(0.45)
        g.rotateY(-a + Math.PI / 2)
        k.shape(g, A, tip.x, tip.y, tip.z)
      }
    }
  } else if (kind === 'palm') {
    // Several canes, each topped with arching fronds.
    for (let c = 0; c < 4; c++) {
      const a = rand() * Math.PI * 2
      const lean = 0.05 + rand() * 0.08
      const top = ph + (h - ph) * (0.55 + rand() * 0.35)
      const head = new THREE.Vector3(Math.cos(a) * lean, top, Math.sin(a) * lean)
      k.tube([new THREE.Vector3(0, ph, 0), head], 0.012, 'f-trunk', 2)
      for (let f = 0; f < 6; f++) {
        const b = (f / 6) * Math.PI * 2 + rand()
        const len = Math.min(w, d) * (0.3 + rand() * 0.15)
        const g = new THREE.BoxGeometry(0.07, 0.006, len)
        g.translate(0, 0, len / 2)
        g.rotateX(0.5 + rand() * 0.3)
        g.rotateY(b)
        k.shape(g, A, head.x, head.y, head.z)
      }
    }
  } else if (kind === 'cactus') {
    // A tall column with a couple of upturned arms.
    const cr = Math.min(w, d) * 0.12
    const ch = h - ph
    k.cyl(cr, ch, 0, ph + ch / 2, 0, A, 'y', 10)
    k.shape(new THREE.SphereGeometry(cr, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), A, 0, h - 0.002, 0)
    for (const [side, y, len] of [[-1, 0.4, 0.3], [1, 0.58, 0.22]] as const) {
      const ar = cr * 0.7
      const x = side * (cr + ar * 1.6)
      const y0 = ph + ch * y
      k.box(Math.min(side * cr * 0.5, x), Math.max(side * cr * 0.5, x), y0 - ar * 0.7, y0 + ar * 0.7, -ar * 0.7, ar * 0.7, A)
      k.cyl(ar, ch * len, x, y0 + (ch * len) / 2, 0, A, 'y', 10)
      k.shape(new THREE.SphereGeometry(ar, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), A, x, y0 + ch * len - 0.002, 0)
    }
  } else if (kind === 'pothos') {
    // Trailing vines spilling over the rim (for shelves and tables).
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + rand() * 0.4
      const drop = ph * (0.5 + rand() * 1.4)
      const pts = [
        new THREE.Vector3(Math.cos(a) * r * 0.5, ph + 0.03, Math.sin(a) * r * 0.5),
        new THREE.Vector3(Math.cos(a) * r * 1.15, ph + 0.01, Math.sin(a) * r * 1.15),
        new THREE.Vector3(Math.cos(a) * r * 1.3, Math.max(0.02, ph - drop * 0.5), Math.sin(a) * r * 1.3),
        new THREE.Vector3(Math.cos(a) * r * 1.35, Math.max(0.01, ph - drop), Math.sin(a) * r * 1.35),
      ]
      k.tube(pts, 0.003, A, 12)
      const curve = new THREE.CatmullRomCurve3(pts)
      for (let j = 1; j <= 5; j++) {
        const q = curve.getPoint(j / 6)
        const g = new THREE.SphereGeometry(0.03, 6, 4)
        g.scale(1, 0.25, 0.8)
        g.rotateY(rand() * Math.PI)
        k.shape(g, A, q.x, q.y, q.z)
      }
    }
    for (let i = 0; i < 5; i++) {
      const a = rand() * Math.PI * 2
      k.shape(new THREE.IcosahedronGeometry(r * 0.35, 0), A, Math.cos(a) * r * 0.4, ph + Math.min(h - ph, 0.12) * 0.6, Math.sin(a) * r * 0.4)
    }
  } else if (kind === 'succulent') {
    // Rosettes in a shallow bowl.
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + rand()
      const rr = i === 0 ? 0 : r * 0.55
      const cx = Math.cos(a) * rr
      const cz = Math.sin(a) * rr
      const s = r * (i === 0 ? 0.5 : 0.35)
      for (let l = 0; l < 7; l++) {
        const b = (l / 7) * Math.PI * 2
        const g = new THREE.SphereGeometry(s * 0.45, 6, 4)
        g.scale(0.5, 0.35, 1)
        g.translate(0, 0, s * 0.45)
        g.rotateX(-0.5)
        g.rotateY(b)
        k.shape(g, A, cx, ph + 0.005, cz)
      }
    }
  } else {
    // Round bush.
    for (let i = 0; i < 6; i++) {
      const a = rand() * Math.PI * 2
      const rr = rand() * Math.min(w, d) * 0.2
      const s = Math.min(w, d) * (0.22 + rand() * 0.12)
      k.shape(new THREE.IcosahedronGeometry(s, 1), A, Math.cos(a) * rr, ph + (h - ph) * (0.35 + rand() * 0.3), Math.sin(a) * rr)
    }
  }
}

// ——— TV: a flat screen on feet, on a pedestal, or hung on the wall ———
export function tv(k: Kit, w: number, d: number, h: number, p: Params) {
  const kind = str(p, 'kind', 'feet')
  const H = w * 0.585 // 16:9 panel with a thin bezel
  const t = kind === 'wall' ? 0.03 : 0.045
  const bezel = 0.008
  const z0 = kind === 'wall' ? -d / 2 + 0.01 : -t / 2
  const bottom = Math.max(0, h - H)
  if (kind === 'wall') {
    // Bracket against the wall behind it.
    k.box(-w * 0.15, w * 0.15, bottom + H * 0.3, bottom + H * 0.7, -d / 2, z0, MET)
  } else if (kind === 'pedestal') {
    k.box(-w * 0.18, w * 0.18, 0, 0.015, -d / 2 + 0.01, d / 2 - 0.01, A)
    k.box(-0.04, 0.04, 0.015, bottom + 0.06, -0.025, -0.005, A)
  } else {
    // Two slim feet near the ends.
    for (const sx of [-1, 1]) {
      const x = sx * w * 0.4
      k.box(x - 0.015, x + 0.015, 0, 0.012, -d / 2 + 0.01, d / 2 - 0.01, A)
      k.box(x - 0.012, x + 0.012, 0.012, bottom + 0.04, -0.01, 0.01, A)
    }
  }
  k.box(-w / 2, w / 2, bottom, bottom + H, z0, z0 + t, M)
  k.box(-w / 2 + bezel, w / 2 - bezel, bottom + bezel * 1.5, bottom + H - bezel, z0 + t, z0 + t + 0.002, 'f-screen')
}
