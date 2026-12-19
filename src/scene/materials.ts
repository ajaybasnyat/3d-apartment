import { useEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { MaterialDef, ResolvedModel } from '../model/types'
import { patchInterior } from './fillLight'
import { getLighting, onLightingChange } from './lighting'
import { isPatternName, makePatternTexture } from './textures'

/** How bright a lit lamp's emissive surface is: well over 1, so it reads as a light and blooms. */
const LAMP_GLOW = 6

export interface MaterialSet {
  get(id: string): THREE.Material
  glass: THREE.Material
}

const FALLBACK = new THREE.MeshStandardMaterial({ color: '#ff00ff' })

/** One physically based material per model material id, shared by every mesh using it. */
export function useMaterials(model: ResolvedModel): MaterialSet {
  const anisotropy = useThree((s) => s.gl.capabilities.getMaxAnisotropy())
  const set = useMemo(() => {
    const mats = new Map<string, THREE.Material>()
    const textures: THREE.Texture[] = []
    for (const [id, def] of Object.entries(model.materials)) {
      let map: THREE.Texture | null = null
      if (def.pattern) {
        if (isPatternName(def.pattern)) {
          map = makePatternTexture(def.pattern, anisotropy)
          textures.push(map)
        } else {
          console.warn(`Unknown pattern "${def.pattern}" on material "${id}"`)
        }
      }
      const mat = new THREE.MeshStandardMaterial({
        name: id,
        // Patterns are drawn in greyscale and tinted by this colour.
        color: def.color,
        map,
        roughness: def.roughness ?? 0.8,
        metalness: def.metalness ?? 0,
        emissive: def.emissive ?? '#000000',
        emissiveIntensity: def.emissiveIntensity ?? 1,
      })
      if (def.textures) textures.push(...applyScannedTextures(mat, def.textures, anisotropy))
      patchInterior(mat)
      mats.set(id, mat)
    }
    // Unlit, so ceiling lights don't leave bright glare dots on the windows.
    const glass = new THREE.MeshBasicMaterial({
      name: 'glass',
      color: '#dfeef5',
      transparent: true,
      opacity: 0.07,
      depthWrite: false,
    })
    return {
      mats,
      textures,
      glass,
      get(id: string) {
        const m = mats.get(id)
        if (!m) console.warn(`Unknown material "${id}"`)
        return m ?? FALLBACK
      },
    }
  }, [model, anisotropy])

  // Lamp surfaces (materials named lamp…) glow while the lights are on and go dark when off.
  useEffect(() => {
    const update = () => {
      const on = getLighting().lightsOn
      set.mats.forEach((m, id) => {
        if (id.startsWith('lamp') && m instanceof THREE.MeshStandardMaterial) m.emissiveIntensity = on ? LAMP_GLOW : 0
      })
    }
    update()
    return onLightingChange(update)
  }, [set])

  useEffect(
    () => () => {
      set.mats.forEach((m) => m.dispose())
      set.textures.forEach((t) => t.dispose())
      set.glass.dispose()
    },
    [set],
  )
  return set
}

const loader = new THREE.TextureLoader()

/**
 * Loads a scanned PBR set onto `mat`. Loading is asynchronous: the surface shows its plain
 * colour for a moment, then the textures appear.
 */
function applyScannedTextures(
  mat: THREE.MeshStandardMaterial,
  t: NonNullable<MaterialDef['textures']>,
  anisotropy: number,
): THREE.Texture[] {
  const load = (name: string, srgb: boolean) => {
    const tex = loader.load(`${import.meta.env.BASE_URL}${t.dir}/${name}.jpg`)
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping
    tex.repeat.set(1 / t.size, 1 / t.size)
    tex.rotation = THREE.MathUtils.degToRad(t.rotation ?? 0)
    tex.anisotropy = anisotropy
    return tex
  }
  const out: THREE.Texture[] = []
  if (t.maps.includes('diff')) out.push((mat.map = load('diff', true)))
  if (t.maps.includes('nor_gl')) {
    out.push((mat.normalMap = load('nor_gl', false)))
    mat.normalScale.setScalar(t.normalScale ?? 1)
  }
  if (t.maps.includes('rough')) {
    // The map multiplies the material's roughness, so authored roughness becomes the maximum.
    out.push((mat.roughnessMap = load('rough', false)))
  }
  mat.needsUpdate = true
  return out
}
