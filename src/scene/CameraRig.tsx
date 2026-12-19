import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import type { ResolvedModel } from '../model/types'
import { EYE_HEIGHT, FirstPerson } from './FirstPerson'
import { cameraYaw } from './movement'
import { followCameraPose, ThirdPerson } from './ThirdPerson'

export type ViewMode = 'dollhouse' | 'walk' | 'follow'

export interface WalkStart {
  /** Plan-space position (m). */
  position: [number, number]
  /** Radians about world Y (0 = facing plan-up). Omitted: keep the camera's current heading. */
  yaw?: number
  /** Radians to look up (+) or down (−) when starting to walk; default level. */
  pitch?: number
}

interface CameraRigProps {
  model: ResolvedModel
  mode: ViewMode
  walkStart: WalkStart
  lockSelector: string
  onLockChange: (locked: boolean) => void
}

interface Pose {
  pos: THREE.Vector3
  quat: THREE.Quaternion
}

const TRANSITION_SECONDS = 1.2
/** Vertical field of view per mode: narrow for the overview, wider and more natural indoors. */
const FOV: Record<ViewMode, number> = { dollhouse: 40, walk: 65, follow: 60 }

function setFov(camera: THREE.Camera, fov: number) {
  if (camera instanceof THREE.PerspectiveCamera && camera.fov !== fov) {
    camera.fov = fov
    camera.updateProjectionMatrix()
  }
}

function getFov(camera: THREE.Camera): number {
  return camera instanceof THREE.PerspectiveCamera ? camera.fov : 50
}

const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

/**
 * Owns the camera: glides between view modes, then hands control to the mode's controls
 * (orbit for the dollhouse, pointer-lock walking, or the third-person follow camera).
 */
export function CameraRig({ model, mode, walkStart, lockSelector, onLockChange }: CameraRigProps) {
  const camera = useThree((s) => s.camera)
  const [settled, setSettled] = useState(false)
  const [start, setStart] = useState<{ position: [number, number]; yaw: number } | null>(null)
  const tween = useRef<{ from: Pose; to: Pose; fov: [number, number]; t: number } | null>(null)
  const firstRun = useRef(true)

  const dollhouse = useMemo(() => {
    const b = model.bounds
    const cx = (b.minX + b.maxX) / 2
    const cz = (b.minY + b.maxY) / 2
    const span = Math.max(b.maxX - b.minX, b.maxY - b.minY)
    let target = new THREE.Vector3(cx, 0.6, cz)
    let pos = new THREE.Vector3(cx + span * 0.9, span * 1.3, cz + span * 1.1)
    // ?cam=x,height,y,targetX,targetHeight,targetY (feet, as shown) starts the overview from there.
    const cam = new URLSearchParams(window.location.search).get('cam')?.split(',').map((v) => Number(v) * 0.3048)
    if (cam?.length === 6 && cam.every(Number.isFinite)) {
      pos = new THREE.Vector3(cam[0], cam[1], cam[2])
      target = new THREE.Vector3(cam[3], cam[4], cam[5])
    }
    const quat = new THREE.Quaternion().setFromRotationMatrix(
      new THREE.Matrix4().lookAt(pos, target, new THREE.Vector3(0, 1, 0)),
    )
    return { pos, quat, target, span }
  }, [model])

  useLayoutEffect(() => {
    const resolved = {
      position: walkStart.position,
      yaw: walkStart.yaw ?? cameraYaw(camera),
    }
    let to: Pose
    if (mode === 'walk') {
      to = {
        pos: new THREE.Vector3(resolved.position[0], EYE_HEIGHT, resolved.position[1]),
        quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(walkStart.pitch ?? 0, resolved.yaw, 0, 'YXZ')),
      }
    } else if (mode === 'follow') {
      to = followCameraPose(resolved.position, resolved.yaw, model)
    } else {
      to = dollhouse
    }
    setStart(resolved)

    if (firstRun.current) {
      firstRun.current = false
      camera.position.copy(to.pos)
      camera.quaternion.copy(to.quat)
      setFov(camera, FOV[mode])
      setSettled(true)
      return
    }
    setSettled(false)
    tween.current = {
      from: { pos: camera.position.clone(), quat: camera.quaternion.clone() },
      fov: [getFov(camera), FOV[mode]],
      to,
      t: 0,
    }
  }, [mode, walkStart, dollhouse, camera, model])

  useFrame((_, delta) => {
    const tw = tween.current
    if (!tw) return
    tw.t = Math.min(1, tw.t + delta / TRANSITION_SECONDS)
    const e = easeInOutCubic(tw.t)
    camera.position.lerpVectors(tw.from.pos, tw.to.pos, e)
    camera.quaternion.slerpQuaternions(tw.from.quat, tw.to.quat, e)
    setFov(camera, THREE.MathUtils.lerp(tw.fov[0], tw.fov[1], e))
    if (tw.t >= 1) {
      tween.current = null
      setSettled(true)
    }
  })

  if (!settled || !start) return null
  if (mode === 'walk') {
    return <FirstPerson model={model} lockSelector={lockSelector} onLockChange={onLockChange} />
  }
  if (mode === 'follow') {
    return (
      <ThirdPerson
        model={model}
        start={start}
        lockSelector={lockSelector}
        onLockChange={onLockChange}
      />
    )
  }
  return (
    <OrbitControls
      target={dollhouse.target}
      makeDefault
      enableDamping
      maxPolarAngle={Math.PI * 0.47}
      minDistance={2}
      maxDistance={dollhouse.span * 4}
    />
  )
}
