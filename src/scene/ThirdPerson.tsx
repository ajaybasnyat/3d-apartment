import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { ResolvedModel } from '../model/types'
import { buildColliders } from './collision'
import { Avatar, type AvatarMotion } from './Avatar'
import { useDoorKeys, useLiveColliders } from './doorInteraction'
import { player, useHeldKeys, Walker } from './movement'

/** The camera looks at the avatar's head (she's 5 ft) from the end of a "spring arm". */
const LOOK_HEIGHT = 1.2
const ARM_DEFAULT = { distance: 2.3, pitch: 0.32 }
const ARM_DISTANCE: [number, number] = [1.0, 3.5]
const ARM_PITCH: [number, number] = [-0.1, 1.1]
/** Radians per pixel of mouse movement. */
const MOUSE_SENSITIVITY = 0.0013
const CEILING_CLEARANCE = 0.15
const WALL_CLEARANCE = 0.2

interface Start {
  position: [number, number]
  yaw: number
}

/**
 * Where the follow camera sits for an avatar at `position` with the arm at `yaw`. The arm
 * shortens so the camera stays inside the apartment's outline (never looking in from the void
 * outside) and below the ceiling; interior walls in the way fade instead.
 */
export function followCameraPose(
  position: [number, number],
  yaw: number,
  model: ResolvedModel,
  distance = ARM_DEFAULT.distance,
  pitch = ARM_DEFAULT.pitch,
) {
  const b = model.bounds
  const look = new THREE.Vector3(position[0], LOOK_HEIGHT, position[1])
  const dir = new THREE.Vector3(
    Math.sin(yaw) * Math.cos(pitch),
    Math.sin(pitch),
    Math.cos(yaw) * Math.cos(pitch),
  )
  // Longest arm that keeps the camera inside the bounds and under the ceiling.
  const limit = (d: number, from: number, min: number, max: number) =>
    d > 1e-6 ? (max - from) / d : d < -1e-6 ? (min - from) / d : Infinity
  const reach = Math.min(
    limit(dir.x, look.x, b.minX + WALL_CLEARANCE, b.maxX - WALL_CLEARANCE),
    limit(dir.z, look.z, b.minY + WALL_CLEARANCE, b.maxY - WALL_CLEARANCE),
    limit(dir.y, look.y, 0.3, model.ceilingHeight - CEILING_CLEARANCE),
  )
  const pos = look.clone().addScaledVector(dir, Math.max(0.3, Math.min(distance, reach)))
  const quat = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(pos, look, new THREE.Vector3(0, 1, 0)),
  )
  return { pos, quat, look }
}

interface ThirdPersonProps {
  model: ResolvedModel
  start: Start
  lockSelector: string
  onLockChange: (locked: boolean) => void
}

/**
 * Third-person view: a small avatar walks with WASD while the camera trails behind it.
 * The mouse swings the camera around (pointer lock), the scroll wheel moves it closer or
 * further, and walls between the camera and the avatar fade out (see Apartment).
 */
export function ThirdPerson({ model, start, lockSelector, onLockChange }: ThirdPersonProps) {
  const camera = useThree((s) => s.camera)
  const canvas = useThree((s) => s.gl.domElement)
  const keys = useHeldKeys()
  const walker = useMemo(
    () => new Walker(start.position[0], start.position[1], buildColliders(model)),
    [model, start],
  )
  useLiveColliders(walker, model)
  useDoorKeys(5)
  const arm = useRef({ yaw: start.yaw, pitch: ARM_DEFAULT.pitch, distance: ARM_DEFAULT.distance })
  const facing = useRef(start.yaw)
  const avatar = useRef<THREE.Group>(null)
  const motion = useRef<AvatarMotion>({ stride: 0, pace: 0 })

  useEffect(() => {
    const targets = Array.from(document.querySelectorAll(lockSelector))
    const lock = () => canvas.requestPointerLock()
    const onLockChanged = () => onLockChange(document.pointerLockElement === canvas)
    const onMove = (e: MouseEvent) => {
      if (document.pointerLockElement !== canvas) return
      const a = arm.current
      a.yaw -= e.movementX * MOUSE_SENSITIVITY
      a.pitch = THREE.MathUtils.clamp(a.pitch + e.movementY * MOUSE_SENSITIVITY, ...ARM_PITCH)
    }
    const onWheel = (e: WheelEvent) => {
      const a = arm.current
      a.distance = THREE.MathUtils.clamp(a.distance + e.deltaY * 0.002, ...ARM_DISTANCE)
    }
    targets.forEach((t) => t.addEventListener('click', lock))
    document.addEventListener('pointerlockchange', onLockChanged)
    document.addEventListener('mousemove', onMove)
    window.addEventListener('wheel', onWheel, { passive: true })
    player.following = true
    return () => {
      targets.forEach((t) => t.removeEventListener('click', lock))
      document.removeEventListener('pointerlockchange', onLockChanged)
      document.removeEventListener('mousemove', onMove)
      window.removeEventListener('wheel', onWheel)
      player.following = false
      if (document.pointerLockElement) document.exitPointerLock()
    }
  }, [canvas, lockSelector, onLockChange])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    const a = arm.current
    walker.step(dt, a.yaw, keys.current)
    const { x, y: z } = walker.position

    // Turn the avatar towards where it's walking.
    const v = walker.velocity
    if (v.lengthSq() > 0.01) {
      const target = Math.atan2(-v.x, -v.y)
      const diff = THREE.MathUtils.euclideanModulo(target - facing.current + Math.PI, Math.PI * 2) - Math.PI
      facing.current += diff * (1 - Math.exp(-10 * dt))
    }
    // A shorter stride than an adult's: a little quicker steps.
    const m = motion.current
    m.stride += dt * 10 * walker.pace
    m.pace += (walker.pace - m.pace) * (1 - Math.exp(-10 * dt))
    const g = avatar.current
    if (g) {
      g.position.set(x, Math.abs(Math.sin(m.stride)) * 0.022 * m.pace, z)
      g.rotation.y = facing.current
    }

    const pose = followCameraPose([x, z], a.yaw, model, a.distance, a.pitch)
    camera.position.lerp(pose.pos, 1 - Math.exp(-12 * dt))
    camera.lookAt(pose.look)

    player.x = x
    player.z = z
    player.yaw = a.yaw
    player.valid = true
  })

  return <Avatar ref={avatar} motion={motion} />
}

