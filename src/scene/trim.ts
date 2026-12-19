import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { ResolvedWall } from '../model/types'
import type { WallPiece } from './geometry'
import { wallLength } from './geometry'

// Trim dimensions (m): 4" baseboard, 2½" casing, standing slightly proud of the wall.
const BASE_HEIGHT = 0.1
const BASE_DEPTH = 0.015
const CASING_WIDTH = 0.064
const CASING_DEPTH = 0.02
const STOOL_DEPTH = 0.05
const FRAME = 0.05
const FRAME_DEPTH = 0.07

type Box = { size: [number, number, number]; at: [number, number, number] }

function merge(boxes: Box[]): THREE.BufferGeometry | null {
  if (boxes.length === 0) return null
  const parts = boxes.map(({ size, at }) => new THREE.BoxGeometry(...size).translate(...at))
  const merged = mergeGeometries(parts)
  parts.forEach((p) => p.dispose())
  return merged
}

/**
 * Baseboards along the foot of the wall and casings around its openings, in wall-local
 * space (u along the wall, y up, z across). `sides` lists the faces to trim (+1 / -1);
 * exterior walls only get trim on the inside.
 */
export function wallTrimGeometry(
  wall: ResolvedWall,
  pieces: WallPiece[],
  sides: (1 | -1)[],
): THREE.BufferGeometry | null {
  const boxes: Box[] = []
  const face = wall.thickness / 2
  const len = wallLength(wall)
  const ext = wall.thickness / 2

  for (const s of sides) {
    for (const p of pieces) {
      if (p.y0 > 1e-3) continue
      boxes.push({
        size: [p.u1 - p.u0, BASE_HEIGHT, BASE_DEPTH],
        at: [(p.u0 + p.u1) / 2, BASE_HEIGHT / 2, s * (face + BASE_DEPTH / 2)],
      })
    }

    for (const o of wall.openings) {
      const z = s * (face + CASING_DEPTH / 2)
      const u0 = Math.max(-ext, o.from - CASING_WIDTH)
      const u1 = Math.min(len + ext, o.to + CASING_WIDTH)
      const headTop = Math.min(o.top + CASING_WIDTH, wall.height)
      const legBottom = o.bottom > 0 ? Math.max(0, o.bottom - CASING_WIDTH) : 0
      const legHeight = headTop - legBottom
      // Legs either side and a head across the top.
      boxes.push({
        size: [o.from - u0, legHeight, CASING_DEPTH],
        at: [(u0 + o.from) / 2, legBottom + legHeight / 2, z],
      })
      boxes.push({
        size: [u1 - o.to, legHeight, CASING_DEPTH],
        at: [(o.to + u1) / 2, legBottom + legHeight / 2, z],
      })
      if (headTop > o.top) {
        boxes.push({
          size: [u1 - u0, headTop - o.top, CASING_DEPTH],
          at: [(u0 + u1) / 2, (o.top + headTop) / 2, z],
        })
      }
      // Windows: an apron below and a sill (stool) that sticks out a little further.
      if (o.bottom > 0) {
        boxes.push({
          size: [u1 - u0, o.bottom - legBottom, CASING_DEPTH],
          at: [(u0 + u1) / 2, (legBottom + o.bottom) / 2, z],
        })
        boxes.push({
          size: [u1 - u0 + 0.04, 0.025, STOOL_DEPTH + face],
          at: [(u0 + u1) / 2, o.bottom + 0.0125, s * (STOOL_DEPTH + face) / 2],
        })
      }
    }
  }
  return merge(boxes)
}

/** Frames (and a centre mullion) for windows and glass sliding doors, in wall-local space. */
export function windowFrameGeometry(wall: ResolvedWall): THREE.BufferGeometry | null {
  const boxes: Box[] = []
  for (const o of wall.openings) {
    if (o.type !== 'window' && o.type !== 'slidingDoor') continue
    const w = o.to - o.from
    const h = o.top - o.bottom
    const cu = (o.from + o.to) / 2
    const cy = (o.bottom + o.top) / 2
    boxes.push({ size: [FRAME, h, FRAME_DEPTH], at: [o.from + FRAME / 2, cy, 0] })
    boxes.push({ size: [FRAME, h, FRAME_DEPTH], at: [o.to - FRAME / 2, cy, 0] })
    boxes.push({ size: [w, FRAME, FRAME_DEPTH], at: [cu, o.top - FRAME / 2, 0] })
    boxes.push({ size: [w, FRAME, FRAME_DEPTH], at: [cu, o.bottom + FRAME / 2, 0] })
    // Windows get a centre mullion; a glass slider's two panels have their own frames.
    if (o.type === 'window') boxes.push({ size: [FRAME * 1.2, h, FRAME_DEPTH], at: [cu, cy, 0] })
  }
  return merge(boxes)
}
