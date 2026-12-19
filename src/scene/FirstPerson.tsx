import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { PointerLockControls } from '@react-three/drei'
import * as THREE from 'three'
import type { ResolvedModel } from '../model/types'
import { buildColliders } from './collision'
import { useDoorKeys, useLiveColliders } from './doorInteraction'
import { cameraYaw, player, useHeldKeys, Walker } from './movement'

export const EYE_HEIGHT = 1.6 // m, about 5'3"
/** Mouse-look sensitivity relative to three.js's default. */
const LOOK_SENSITIVITY = 0.6

interface FirstPersonProps {
  model: ResolvedModel
  /** CSS selector for the element that captures the mouse when clicked. */
  lockSelector: string
  onLockChange: (locked: boolean) => void
}

/** WASD + mouse-look walking at eye height, sliding along walls. */
export function FirstPerson({ model, lockSelector, onLockChange }: FirstPersonProps) {
  const camera = useThree((s) => s.camera)
  const keys = useHeldKeys()
  const walker = useMemo(
    () => new Walker(camera.position.x, camera.position.z, buildColliders(model)),
    // The camera has already glided to the starting spot when this mounts.
    [model],
  )
  const scratch = useMemo(() => new THREE.Vector3(), [])
  useLiveColliders(walker, model)
  useDoorKeys(2.5)

  useEffect(
    () => () => {
      if (document.pointerLockElement) document.exitPointerLock()
    },
    [],
  )

  useFrame((_, delta) => {
    const yaw = cameraYaw(camera, scratch)
    walker.step(delta, yaw, keys.current)
    camera.position.set(walker.position.x, EYE_HEIGHT, walker.position.y)
    player.x = walker.position.x
    player.z = walker.position.y
    player.yaw = yaw
    player.valid = true
  })

  return (
    <PointerLockControls
      selector={lockSelector}
      pointerSpeed={LOOK_SENSITIVITY}
      onLock={() => onLockChange(true)}
      onUnlock={() => onLockChange(false)}
    />
  )
}
