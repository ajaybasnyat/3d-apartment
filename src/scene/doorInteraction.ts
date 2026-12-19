import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { ResolvedModel } from '../model/types'
import { buildColliders } from './collision'
import { onDoorsChange } from './doors'
import type { Walker } from './movement'
import { isTyping } from '../keyboard'

/** userData key on an interactive door leaf: the function that opens or closes it. */
export const DOOR_TOGGLE = 'toggleDoor'
/** userData flag for things the "use" ray passes through (the avatar). */
export const NO_PICK = 'noPick'

/**
 * On foot: E, or a click while the mouse is captured, opens or closes the door in the middle
 * of the view if it's within `reach` meters and nothing solid is in front of it.
 */
export function useDoorKeys(reach: number) {
  const camera = useThree((s) => s.camera)
  const scene = useThree((s) => s.scene)
  useEffect(() => {
    const ray = new THREE.Raycaster()
    const centre = new THREE.Vector2()
    const use = () => {
      ray.setFromCamera(centre, camera)
      ray.far = reach
      for (const hit of ray.intersectObjects(scene.children, true)) {
        let o: THREE.Object3D | null = hit.object
        let skip = false
        while (o && !o.userData[DOOR_TOGGLE]) {
          if (o.userData[NO_PICK]) skip = true
          o = o.parent
        }
        if (o) {
          o.userData[DOOR_TOGGLE]()
          return
        }
        const mat = (hit.object as THREE.Mesh).material as THREE.Material | undefined
        if (skip || !hit.object.visible || mat?.transparent) continue // see-through: keep looking
        return // something solid that isn't a door
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyE' && !e.repeat && !isTyping(e)) use()
    }
    const onDown = (e: MouseEvent) => {
      if (e.button === 0 && document.pointerLockElement) use()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('mousedown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('mousedown', onDown)
    }
  }, [camera, scene, reach])
}

/** Keeps a walker's colliders in step with the doors as they open and close. */
export function useLiveColliders(walker: Walker, model: ResolvedModel) {
  useEffect(() => onDoorsChange(() => walker.setColliders(buildColliders(model))), [walker, model])
}
