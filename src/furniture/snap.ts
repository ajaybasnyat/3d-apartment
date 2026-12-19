import type { ResolvedModel } from '../model/types'

/**
 * Snapping while a piece is dragged across the floor (dollhouse view).
 *
 * Everything works on footprints in the floor plane (world x, z). An obstacle side is a `Face`:
 * a straight segment with the direction pointing away from the obstacle. A dragged piece's sides
 * snap flush against faces they come near (walls, solid fixtures like counters, other furniture),
 * and line up with the matching sides of nearby furniture (fronts in a row, a nightstand level
 * with the head of a bed), and centre on other pieces (a sofa facing the media console, a coffee
 * table on the rug). Only sides parallel to a face snap, so rotate first, then slide.
 */
export type V2 = [number, number]

export interface Face {
  /** Start of the segment, its unit direction and length. */
  a: V2
  t: V2
  len: number
  /** Unit normal pointing away from the obstacle, into the free side. */
  n: V2
  kind: 'wall' | 'fixture' | 'piece'
}

export interface Guide {
  from: V2
  to: V2
}

/** Another piece's centre and axes, for centring on it. */
export interface Center {
  c: V2
  u: V2
  v: V2
}

export function pieceCenter(x: number, z: number, rot: number): Center {
  return { c: [x, z], ...axes(rot) }
}

/**
 * How close a side has to come before it snaps. It's measured on screen (SNAP_PIXELS) so zooming in
 * gives finer control, between SNAP_MIN and SNAP_DISTANCE (m): ½ inch to 3 inches.
 */
export const SNAP_DISTANCE = 0.075
const SNAP_MIN = 0.0127
const SNAP_PIXELS = 8
/** A guard for sides that are well past a face (behind a wall), whatever the reach: about 6 inches. */
const BEHIND = 0.15

/** The snap reach (m) when one screen pixel covers `metersPerPixel` on the floor. */
export function snapReach(metersPerPixel: number): number {
  return Math.min(SNAP_DISTANCE, Math.max(SNAP_MIN, SNAP_PIXELS * metersPerPixel))
}
/** Sides line up with another piece's matching side only when the two are within this (m) of each other along it. */
const ALIGN_REACH = 1.2
/** Pieces centre on each other from up to this far apart (m): across a living room. */
const CENTER_REACH = 6
const PARALLEL = Math.cos((2 * Math.PI) / 180)

const dot = (a: V2, b: V2) => a[0] * b[0] + a[1] * b[1]
const sub = (a: V2, b: V2): V2 => [a[0] - b[0], a[1] - b[1]]
const along = (a: V2, t: V2, s: number): V2 => [a[0] + t[0] * s, a[1] + t[1] * s]

/** Both faces of every wall, minus the doorways (you can't put a sofa against a door). */
export function wallFaces(model: ResolvedModel): Face[] {
  const out: Face[] = []
  for (const w of model.walls) {
    const len = Math.hypot(w.end[0] - w.start[0], w.end[1] - w.start[1])
    if (len < 0.05) continue
    const t: V2 = [(w.end[0] - w.start[0]) / len, (w.end[1] - w.start[1]) / len]
    const n: V2 = [-t[1], t[0]]
    // The solid stretches of the wall: openings that reach the floor are passages.
    const gaps = w.openings
      .filter((o) => o.type !== 'window' && o.bottom < 0.3)
      .map((o) => [o.from, o.to] as V2)
      .sort((p, q) => p[0] - q[0])
    const runs: V2[] = []
    let from = 0
    for (const [g0, g1] of gaps) {
      if (g0 - from > 0.05) runs.push([from, g0])
      from = Math.max(from, g1)
    }
    if (len - from > 0.05) runs.push([from, len])
    for (const side of [1, -1]) {
      const off = (side * w.thickness) / 2
      const ns: V2 = [n[0] * side, n[1] * side]
      for (const [r0, r1] of runs) {
        const a: V2 = [w.start[0] + n[0] * off + t[0] * r0, w.start[1] + n[1] * off + t[1] * r0]
        out.push({ a, t, len: r1 - r0, n: ns, kind: 'wall' })
      }
    }
  }
  return out
}

/** The four sides of a rectangle centred at (x, z), `rot` degrees, w wide (local x) and d deep (local z). */
export function rectFaces(x: number, z: number, rot: number, w: number, d: number, kind: Face['kind']): Face[] {
  const { u, v } = axes(rot)
  const c: V2 = [x, z]
  const side = (n: V2, h: number, t: V2, l: number): Face => ({ a: along(along(c, n, h), t, -l), t, len: 2 * l, n, kind })
  const neg = (p: V2): V2 => [-p[0], -p[1]]
  return [side(u, w / 2, v, d / 2), side(neg(u), w / 2, v, d / 2), side(v, d / 2, u, w / 2), side(neg(v), d / 2, u, w / 2)]
}

/** Solid fixtures that stand on the floor (counters, fridge, tub, vanity, closet shelving…). */
export function fixtureFaces(model: ResolvedModel): Face[] {
  return model.fixtures
    .filter((f) => f.solid && f.z[0] < 0.2 && f.z[1] - f.z[0] > 0.3)
    .flatMap((f) => {
      const [x1, y1, x2, y2] = f.rect
      return rectFaces((x1 + x2) / 2, (y1 + y2) / 2, 0, Math.abs(x2 - x1), Math.abs(y2 - y1), 'fixture')
    })
}

/** Local x and z axes of a piece rotated `rot` degrees about the vertical, in the floor plane. */
function axes(rot: number) {
  const r = (rot * Math.PI) / 180
  return { u: [Math.cos(r), -Math.sin(r)] as V2, v: [Math.sin(r), Math.cos(r)] as V2 }
}

interface Candidate {
  shift: number
  /** Ranking: flush contact beats lining up. */
  score: number
  n: V2
  guide: (c: V2) => Guide
}

/**
 * Where a piece being dragged to (x, z) should go: each of its two axes moves to the nearest
 * snap within reach, if any. Returns the position and guide lines for what it snapped to.
 */
export function snapPiece(
  x: number,
  z: number,
  rot: number,
  w: number,
  d: number,
  faces: Face[],
  centers: Center[] = [],
  reach = SNAP_DISTANCE,
): { x: number; z: number; guides: Guide[] } {
  const { u, v } = axes(rot)
  const c: V2 = [x, z]
  // The piece's sides: outward normal, distance from the centre, tangent and half-length.
  const sides = [
    { m: u, h: w / 2, t: v, l: d / 2 },
    { m: [-u[0], -u[1]] as V2, h: w / 2, t: v, l: d / 2 },
    { m: v, h: d / 2, t: u, l: w / 2 },
    { m: [-v[0], -v[1]] as V2, h: d / 2, t: u, l: w / 2 },
  ]
  const best: { u: Candidate | null; v: Candidate | null } = { u: null, v: null }

  for (const f of faces) {
    const rel = sub(c, f.a)
    const s = dot(rel, f.n) // how far the centre stands in front of the face
    const p = dot(rel, f.t) // the centre's position along it
    for (const side of sides) {
      const facing = dot(side.m, f.n)
      if (Math.abs(facing) < PARALLEL) continue
      const flush = facing < 0 // this side faces the obstacle: put it against it
      if (!flush && f.kind !== 'piece') continue // only furniture is lined up with
      const offset = s + side.h * facing // where this side's line is, measured from the face
      if (Math.abs(offset) > reach) continue
      // The side has to be beside the face (touching it) or near it (lining up).
      const lo = p - side.l
      const hi = p + side.l
      const apart = Math.max(0, lo - f.len, -hi)
      if (flush ? apart > 0 || hi - lo < 0.02 || Math.min(hi, f.len) - Math.max(lo, 0) < 0.04 : apart > ALIGN_REACH) continue
      // A flush side mustn't already be well past the face (behind a wall).
      if (flush && s < side.h - BEHIND) continue

      const shift = -offset
      const cand: Candidate = {
        shift,
        score: Math.abs(shift) * (flush ? 1 : 1.6) * (f.kind === 'wall' ? 0.9 : 1),
        n: f.n,
        guide: (c2) => {
          const q = dot(sub(c2, f.a), f.t)
          const from = flush ? Math.max(0, q - side.l) : Math.min(0, q - side.l)
          const to = flush ? Math.min(f.len, q + side.l) : Math.max(f.len, q + side.l)
          return { from: along(f.a, f.t, from), to: along(f.a, f.t, to) }
        },
      }
      const axis = Math.abs(dot(f.n, u)) > 0.5 ? 'u' : 'v'
      if (!best[axis] || cand.score < best[axis]!.score) best[axis] = cand
    }
  }

  // Centring: the piece's centre moves onto a line through another piece's centre, along either of
  // that piece's axes, if the line runs parallel to one of this piece's sides.
  for (const o of centers) {
    const rel = sub(c, o.c)
    for (const a of [o.u, o.v]) {
      const na: V2 = [-a[1], a[0]]
      if (Math.max(Math.abs(dot(na, u)), Math.abs(dot(na, v))) < PARALLEL) continue
      const offset = dot(rel, na)
      if (Math.abs(offset) > reach || Math.abs(dot(rel, a)) > CENTER_REACH) continue
      const cand: Candidate = {
        shift: -offset,
        // Centring is a clearer intent than lining up an edge, less firm than touching.
        score: Math.abs(offset) * 1.2,
        n: na,
        guide: (c2) => ({ from: o.c, to: c2 }),
      }
      const axis = Math.abs(dot(na, u)) > 0.5 ? 'u' : 'v'
      if (!best[axis] || cand.score < best[axis]!.score) best[axis] = cand
    }
  }

  let out = c
  for (const b of [best.u, best.v]) if (b) out = along(out, b.n, b.shift)
  const guides = [best.u, best.v].filter((b): b is Candidate => !!b).map((b) => b.guide(out))
  return { x: out[0], z: out[1], guides }
}
