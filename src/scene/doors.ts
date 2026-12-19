import type { ResolvedOpening, ResolvedWall } from '../model/types'

/** How far open doors stand, in radians (a little short of 90° looks natural). */
const OPEN_ANGLE = (85 * Math.PI) / 180
export const DOOR_THICKNESS = 0.035

/**
 * Where a door leaf sits, in wall-local coordinates (u along the wall from its start,
 * z across it towards the wall's left normal). The leaf runs `length` from `pivot`
 * in direction `dir`.
 */
export interface DoorPose {
  pivot: [number, number]
  dir: [number, number]
  length: number
  height: number
}

export function isSwingDoor(o: ResolvedOpening): boolean {
  return o.type === 'door'
}

// ——— which doors are open: starts from the model, then whatever the visitor has done ———
const toggled = new Map<string, boolean>()
const listeners = new Set<() => void>()

export function doorIsOpen(o: ResolvedOpening): boolean {
  return toggled.get(o.id) ?? o.state !== 'closed'
}
export function toggleDoor(o: ResolvedOpening) {
  toggled.set(o.id, !doorIsOpen(o))
  listeners.forEach((l) => l())
}
// ——— sliding (bypass) closet doors: which leaf, if any, is slid across ———
/** -1: the left leaf is slid across (left half open); 1: the right leaf; 0: both shut. */
export type SlideState = -1 | 0 | 1
const slid = new Map<string, SlideState>()

export function slideState(id: string, initial: SlideState = 0): SlideState {
  return slid.get(id) ?? initial
}
/** Sets which leaf is slid across. */
export function setSlide(id: string, state: SlideState) {
  slid.set(id, state)
  listeners.forEach((l) => l())
}
/** Uses one leaf: slid across, it goes back; shut, it slides across (sending the other
 * leaf home first if that one was open). */
export function slideLeaf(id: string, leaf: -1 | 1, initial: SlideState = 0) {
  slid.set(id, slideState(id, initial) === leaf ? 0 : leaf)
  listeners.forEach((l) => l())
}

// ——— blinds: raised, half down, down with the slats open, down with the slats shut ———
export interface BlindPose {
  /** How far down (0 raised … 1 fully down). */
  lowered: number
  /** Slat tilt (radians from flat); near vertical is shut. */
  tilt: number
  /** Share of daylight the lowered part lets through. */
  transmit: number
}
export const BLIND_POSES: BlindPose[] = [
  { lowered: 0.03, tilt: 0, transmit: 1 },
  { lowered: 0.5, tilt: 0.35, transmit: 0.6 },
  { lowered: 1, tilt: 0.35, transmit: 0.6 },
  { lowered: 1, tilt: 1.35, transmit: 0.1 },
]
const blindAt = new Map<string, number>()

/** The blind's starting pose from the model's `lowered` option. */
export function initialBlind(lowered: unknown): number {
  const l = Number(lowered ?? 1)
  return l <= 0.1 ? 0 : l < 0.9 ? 1 : 2
}
export function blindPose(id: string, initial: number): BlindPose {
  return BLIND_POSES[blindAt.get(id) ?? initial]
}
/** Steps a blind to its next pose (raised → half → down → slats shut → raised). */
export function cycleBlind(id: string, initial: number) {
  blindAt.set(id, ((blindAt.get(id) ?? initial) + 1) % BLIND_POSES.length)
  listeners.forEach((l) => l())
}
export function setBlind(id: string, pose: number) {
  blindAt.set(id, pose)
  listeners.forEach((l) => l())
}

/** Calls `listener` whenever a door opens or closes (or a blind moves); returns the unsubscribe function. */
export function onDoorsChange(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The leaf `open` of the way open (0 closed … 1 fully open; default: its current state). */
export function doorPose(o: ResolvedOpening, wall: ResolvedWall, open = doorIsOpen(o) ? 1 : 0): DoorPose {
  const fromStart = o.hinge === 'start'
  const hingeU = fromStart ? o.from : o.to
  const dirU = fromStart ? 1 : -1
  const length = o.to - o.from - 0.01
  const height = o.top - o.bottom - 0.01
  // Closed, the leaf sits in the middle of the wall; open, its hinge is on the face it swings to.
  const a = OPEN_ANGLE * open
  return {
    pivot: [hingeU, o.swingSide * (wall.thickness / 2) * open],
    dir: [dirU * Math.cos(a), o.swingSide * Math.sin(a)],
    length,
    height,
  }
}

/** Converts a wall-local (u, z) point to plan space. */
export function wallToPlan(wall: ResolvedWall, u: number, z: number): [number, number] {
  const len = Math.hypot(wall.end[0] - wall.start[0], wall.end[1] - wall.start[1])
  const dx = (wall.end[0] - wall.start[0]) / len
  const dy = (wall.end[1] - wall.start[1]) / len
  return [wall.start[0] + dx * u - dy * z, wall.start[1] + dy * u + dx * z]
}
