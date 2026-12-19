import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { ResolvedWall } from '../model/types'

/**
 * Simple metal railing (top rail, bottom rail, posts and balusters), centred on x = 0,
 * standing on y = 0, for a Juliet balcony.
 */
export function railingGeometry(width: number, height = 1.07, mount = 0): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const bar = (w: number, h: number, d: number, x: number, y: number, z = 0) => {
    const g = new THREE.BoxGeometry(w, h, d)
    g.translate(x, y, z)
    parts.push(g)
  }
  // Wall brackets: from each end post back to the wall, `mount` away along z (signed).
  if (mount !== 0) {
    for (const x of [-width / 2, width / 2]) {
      for (const y of [0.12, height - 0.05]) bar(0.03, 0.03, Math.abs(mount), x, y, mount / 2)
    }
  }
  bar(width, 0.045, 0.05, 0, height) // top rail
  bar(width, 0.03, 0.03, 0, 0.1) // bottom rail
  bar(0.04, height, 0.04, -width / 2, height / 2) // end posts
  bar(0.04, height, 0.04, width / 2, height / 2)
  const count = Math.max(1, Math.round(width / 0.11))
  for (let i = 1; i < count; i++) {
    const x = -width / 2 + (i * width) / count
    bar(0.016, height - 0.1, 0.016, x, 0.1 + (height - 0.1) / 2) // balusters
  }
  const merged = mergeGeometries(parts)
  parts.forEach((p) => p.dispose())
  return merged
}

/** A box-shaped piece of a wall in wall-local space: u along the wall, y up. */
export interface WallPiece {
  u0: number
  u1: number
  y0: number
  y1: number
}

/**
 * Splits a wall into solid boxes around its openings: full-height pieces between
 * openings, plus the parts below each sill and above each head.
 * Walls are extended by half their thickness at both ends so corners close.
 */
export function wallPieces(wall: ResolvedWall): WallPiece[] {
  const length = wallLength(wall)
  const ext = wall.thickness / 2
  const H = wall.height
  const pieces: WallPiece[] = []
  let cursor = -ext

  for (const o of wall.openings) {
    if (o.from > cursor) pieces.push({ u0: cursor, u1: o.from, y0: 0, y1: H })
    if (o.bottom > 0) pieces.push({ u0: o.from, u1: o.to, y0: 0, y1: o.bottom })
    if (o.top < H) pieces.push({ u0: o.from, u1: o.to, y0: o.top, y1: H })
    cursor = Math.max(cursor, o.to)
  }
  if (cursor < length + ext) pieces.push({ u0: cursor, u1: length + ext, y0: 0, y1: H })
  return pieces.filter((p) => p.u1 - p.u0 > 1e-4 && p.y1 - p.y0 > 1e-4)
}

export function wallLength(wall: ResolvedWall): number {
  return Math.hypot(wall.end[0] - wall.start[0], wall.end[1] - wall.start[1])
}

/** Rotation about world Y that maps local +x onto the wall direction (plan x→world x, plan y→world z). */
export function wallAngle(wall: ResolvedWall): number {
  return Math.atan2(-(wall.end[1] - wall.start[1]), wall.end[0] - wall.start[0])
}

/**
 * BoxGeometry whose UVs are in meters (1 UV unit = 1 m) on every face, so tiled
 * textures keep real-world scale whatever the box size.
 */
export function worldUVBox(w: number, h: number, d: number): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, d)
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute
  // Face order: +x, -x, +y, -y, +z, -z; 4 vertices each.
  const faceSize: [number, number][] = [
    [d, h], [d, h],
    [w, d], [w, d],
    [w, h], [w, h],
  ]
  for (let f = 0; f < 6; f++) {
    const [su, sv] = faceSize[f]
    for (let v = 0; v < 4; v++) {
      const i = f * 4 + v
      uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv)
    }
  }
  uv.needsUpdate = true
  return geo
}
