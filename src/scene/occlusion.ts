import type { ResolvedWall } from '../model/types'

/**
 * True when the floor-plan line from (ax, az) to (bx, bz) passes through the solid part of
 * a wall, i.e. the wall hides one point from the other. Sight lines through an opening
 * (doorway, window) don't count. `margin` widens the wall slightly so a camera grazing
 * the wall surface also counts as blocked.
 */
export function wallBlocksView(
  wall: ResolvedWall,
  ax: number,
  az: number,
  bx: number,
  bz: number,
  margin = 0.1,
): boolean {
  const len = Math.hypot(wall.end[0] - wall.start[0], wall.end[1] - wall.start[1])
  if (len === 0) return false
  const dx = (wall.end[0] - wall.start[0]) / len
  const dy = (wall.end[1] - wall.start[1]) / len

  // Wall-local coordinates: u along the wall from its start, v across it.
  const local = (x: number, z: number) => {
    const px = x - wall.start[0]
    const pz = z - wall.start[1]
    return [px * dx + pz * dy, -px * dy + pz * dx] as const
  }
  const [u0, v0] = local(ax, az)
  const [u1, v1] = local(bx, bz)
  const du = u1 - u0
  const dv = v1 - v0
  const ext = wall.thickness / 2
  const half = wall.thickness / 2 + margin

  // Liang–Barsky: clip the segment to the wall's rectangle.
  let t0 = 0
  let t1 = 1
  const clip = (p: number, q: number) => {
    if (p === 0) return q >= 0
    const r = q / p
    if (p < 0) {
      if (r > t1) return false
      if (r > t0) t0 = r
    } else {
      if (r < t0) return false
      if (r < t1) t1 = r
    }
    return true
  }
  const inside =
    clip(-du, u0 + ext) &&
    clip(du, len + ext - u0) &&
    clip(-dv, v0 + half) &&
    clip(dv, half - v0)
  if (!inside || t0 > t1) return false

  // If the line crosses the wall's centre line inside an opening, the view is clear.
  // Exterior openings don't count: nothing is modelled outside, so those walls should fade.
  if (!wall.exterior && v0 * v1 < 0) {
    const uc = u0 + du * (-v0 / dv)
    if (wall.openings.some((o) => uc > o.from && uc < o.to)) return false
  }
  return true
}
