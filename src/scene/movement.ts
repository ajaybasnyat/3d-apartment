import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { resolveCollisions, type Segment } from './collision'
import { isTyping } from '../keyboard'

export const BODY_RADIUS = 0.25
const WALK_SPEED = 1.5 // m/s, a relaxed walk
const FAST_SPEED = 2.8
/** How quickly velocity eases towards the target; lower feels floatier. */
const SMOOTHING = 9

/**
 * Where the person exploring the apartment is, shared between view modes so switching
 * between walking and following continues from the same spot. Plan space (m); yaw in
 * radians about world Y, 0 = facing plan-up.
 */
export const player = {
  x: 0,
  z: 0,
  yaw: 0,
  /** Set once anyone has walked, so later mode switches resume from here. */
  valid: false,
  /** True while the third-person view is active (walls between camera and avatar fade). */
  following: false,
}

/** Currently held keys, by KeyboardEvent.code. Cleared when the window loses focus. */
export function useHeldKeys() {
  const keys = useRef(new Set<string>())
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (!isTyping(e)) keys.current.add(e.code)
    }
    const up = (e: KeyboardEvent) => keys.current.delete(e.code)
    const clear = () => keys.current.clear()
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', clear)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', clear)
    }
  }, [])
  return keys
}

/** Smoothed WASD movement on the floor plane, relative to a heading, with wall collision. */
export class Walker {
  readonly position: THREE.Vector2
  readonly velocity = new THREE.Vector2()
  private readonly wanted = new THREE.Vector2()

  constructor(
    x: number,
    z: number,
    private colliders: Segment[],
  ) {
    this.position = new THREE.Vector2(...resolveCollisions(x, z, BODY_RADIUS, colliders))
  }

  /** Swaps in new colliders (a door opened or closed), nudging out of anything now in the way. */
  setColliders(colliders: Segment[]) {
    this.colliders = colliders
    this.position.set(...resolveCollisions(this.position.x, this.position.y, BODY_RADIUS, colliders))
  }

  step(delta: number, headingYaw: number, keys: Set<string>) {
    const dt = Math.min(delta, 0.05)
    const f = Number(keys.has('KeyW') || keys.has('ArrowUp')) - Number(keys.has('KeyS') || keys.has('ArrowDown'))
    const s = Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft'))

    // Forward for a yaw is (-sin, -cos); right is (cos, -sin).
    const sin = Math.sin(headingYaw)
    const cos = Math.cos(headingYaw)
    this.wanted.set(-sin * f + cos * s, -cos * f - sin * s)
    if (this.wanted.lengthSq() > 0) {
      const fast = keys.has('ShiftLeft') || keys.has('ShiftRight')
      this.wanted.normalize().multiplyScalar(fast ? FAST_SPEED : WALK_SPEED)
    }

    const v = this.velocity
    v.x = THREE.MathUtils.damp(v.x, this.wanted.x, SMOOTHING, dt)
    v.y = THREE.MathUtils.damp(v.y, this.wanted.y, SMOOTHING, dt)

    const [x, z] = resolveCollisions(
      this.position.x + v.x * dt,
      this.position.y + v.y * dt,
      BODY_RADIUS,
      this.colliders,
    )
    this.position.set(x, z)
  }

  /** 0 when standing, 1 at walking speed. */
  get pace(): number {
    return Math.min(1, this.velocity.length() / WALK_SPEED)
  }
}

/** Yaw a camera is facing, from its world direction. */
export function cameraYaw(camera: THREE.Camera, scratch = new THREE.Vector3()): number {
  camera.getWorldDirection(scratch)
  return Math.atan2(-scratch.x, -scratch.z)
}
