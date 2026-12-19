import type { ResolvedModel, ResolvedWall } from '../model/types'
import { doorIsOpen, doorPose, isSwingDoor, wallToPlan } from './doors'

/** A collision segment in plan space (meters): [x1, y1, x2, y2]. */
export type Segment = [number, number, number, number]

/** Vertical band of the body that bumps into things: knees to head. */
const BODY_BOTTOM = 0.15
const BODY_TOP = 1.8

/**
 * Builds 2D collision segments from walls, fixtures and open door leaves. Open interior
 * doorways and plain openings tall enough to walk through are left open; closed doors,
 * windows, glass sliding doors and every exterior opening are solid.
 */
export function buildColliders(model: ResolvedModel): Segment[] {
  const segs: Segment[] = []

  for (const wall of model.walls) {
    const len = Math.hypot(wall.end[0] - wall.start[0], wall.end[1] - wall.start[1])
    if (len === 0) continue
    const ext = wall.thickness / 2
    let cursor = -ext
    for (const o of passableOpenings(wall)) {
      if (o.from > cursor) addWallRect(segs, wall, len, cursor, o.from)
      cursor = Math.max(cursor, o.to)
    }
    if (cursor < len + ext) addWallRect(segs, wall, len, cursor, len + ext)

    // Open door leaves stand out from the wall; walk around them, not through them.
    for (const o of wall.openings) {
      if (!isSwingDoor(o) || !doorIsOpen(o)) continue
      const { pivot, dir, length } = doorPose(o, wall)
      const a = wallToPlan(wall, pivot[0], pivot[1])
      const b = wallToPlan(wall, pivot[0] + dir[0] * length, pivot[1] + dir[1] * length)
      segs.push([a[0], a[1], b[0], b[1]])
    }
  }

  for (const f of model.fixtures) {
    if (!f.solid || f.z[0] >= BODY_TOP || f.z[1] <= BODY_BOTTOM) continue
    const [x1, y1, x2, y2] = f.rect
    addPolygon(segs, [
      [x1, y1],
      [x2, y1],
      [x2, y2],
      [x1, y2],
    ])
  }
  return segs
}

function passableOpenings(wall: ResolvedWall) {
  // Exterior openings (the front door, balconies) stay closed: there's nothing modelled outside.
  if (wall.exterior) return []
  return wall.openings.filter(
    (o) =>
      (o.type === 'door' ? doorIsOpen(o) : o.type === 'opening' && o.state !== 'closed') &&
      o.bottom < BODY_BOTTOM &&
      o.top > BODY_TOP,
  )
}

function addWallRect(segs: Segment[], wall: ResolvedWall, len: number, u0: number, u1: number) {
  const dx = (wall.end[0] - wall.start[0]) / len
  const dy = (wall.end[1] - wall.start[1]) / len
  const nx = -dy * (wall.thickness / 2)
  const ny = dx * (wall.thickness / 2)
  const at = (u: number, side: number): [number, number] => [
    wall.start[0] + dx * u + nx * side,
    wall.start[1] + dy * u + ny * side,
  ]
  addPolygon(segs, [at(u0, -1), at(u1, -1), at(u1, 1), at(u0, 1)])
}

function addPolygon(segs: Segment[], pts: [number, number][]) {
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % pts.length]
    segs.push([a[0], a[1], b[0], b[1]])
  }
}

/**
 * Pushes a circle of radius r at (x, y) out of every segment it overlaps.
 * A few relaxation passes handle corners where several segments meet.
 */
export function resolveCollisions(
  x: number,
  y: number,
  r: number,
  segs: Segment[],
): [number, number] {
  for (let pass = 0; pass < 4; pass++) {
    let moved = false
    for (const [x1, y1, x2, y2] of segs) {
      const sx = x2 - x1
      const sy = y2 - y1
      const lenSq = sx * sx + sy * sy
      const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((x - x1) * sx + (y - y1) * sy) / lenSq))
      const cx = x1 + sx * t
      const cy = y1 + sy * t
      const ox = x - cx
      const oy = y - cy
      const d = Math.hypot(ox, oy)
      if (d < r && d > 1e-9) {
        const push = (r - d) / d
        x += ox * push
        y += oy * push
        moved = true
      }
    }
    if (!moved) break
  }
  return [x, y]
}
