import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { Kit } from '../scene/fixtureModels'
import { patchInterior } from '../scene/fillLight'
import { furnitureStyle, furnitureType, getImported, IN, onImportedChange, standsOnSurface, type Finish, type FurnitureType } from './catalog'
import type { ResolvedModel } from '../model/types'
import { fixtureFaces, pieceCenter, rectFaces, snapPiece, snapReach, wallFaces, type Center, type Face, type Guide } from './snap'
import {
  addPiece,
  cancelPlacing,
  dropPoint,
  getFurniture,
  selectPiece,
  startPlacing,
  toggleLamp,
  updatePiece,
  useFurniture,
  type Piece,
} from './store'
import { BULB, lampLight } from './builders'
import { DOOR_TOGGLE } from '../scene/doorInteraction'

/** Warm incandescent light. */
const LAMP_COLOR = '#ffd9a8'

export const FINISH: Record<Finish, { roughness: number; metalness: number }> = {
  fabric: { roughness: 0.95, metalness: 0 },
  wood: { roughness: 0.6, metalness: 0 },
  paint: { roughness: 0.45, metalness: 0 },
  metal: { roughness: 0.35, metalness: 0.65 },
}

/** Fixed materials shared by every piece (hardware, bedding, books, soil). */
export const FIXED_DEF: Record<string, [string, number, number]> = {
  'f-metal': ['#2a2a2a', 0.4, 0.6],
  'f-linen': ['#f6f3ee', 0.95, 0],
  'f-soil': ['#3b2a1e', 1, 0],
  'f-trunk': ['#6b4a32', 0.9, 0],
  'f-book1': ['#8c3b2e', 0.8, 0],
  'f-book2': ['#2f4a5e', 0.8, 0],
  'f-book3': ['#d9c9a3', 0.8, 0],
  'f-book4': ['#4f6a4a', 0.8, 0],
  'f-screen': ['#0b0d10', 0.15, 0.3],
}
const FIXED: Record<string, THREE.MeshStandardMaterial> = {}
function fixed(id: string): THREE.MeshStandardMaterial {
  if (!FIXED[id]) {
    const [color, roughness, metalness] = FIXED_DEF[id] ?? ['#ff00ff', 0.8, 0]
    const m = new THREE.MeshStandardMaterial({ name: id, color, roughness, metalness })
    patchInterior(m)
    FIXED[id] = m
  }
  return FIXED[id]
}

const UP = new THREE.Vector3(0, 1, 0)
const hit = new THREE.Vector3()

/** Pieces a table lamp can stand on. */
const SURFACES = new Set(['coffee-table', 'side-table', 'media', 'bookshelf', 'nightstand', 'dresser', 'dining-table', 'desk'])
/** Point lights with shadows are costly (six renders each): only this many lit lamps cast them. */
const SHADOW_LAMPS = 4

type FixedFaces = { walls: Face[]; fixtures: Face[] }

/** What a piece of `type` snaps to when moved or placed: everything but itself (`exclude`). */
/** How far apart snapping reaches at a spot on the floor, from how big a screen pixel is there. */
function reachAt(camera: THREE.Camera, x: number, y: number, z: number, heightPx: number): number {
  if (camera instanceof THREE.PerspectiveCamera) {
    const dist = camera.position.distanceTo(new THREE.Vector3(x, y, z))
    return snapReach((2 * dist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / Math.max(1, heightPx))
  }
  if (camera instanceof THREE.OrthographicCamera) return snapReach((camera.top - camera.bottom) / camera.zoom / Math.max(1, heightPx))
  return snapReach(0)
}

function snapTargets(exclude: string | null, type: FurnitureType, pieces: Piece[], fixedFaces: FixedFaces) {
  const others = pieces.filter((q) => q.id !== exclude)
  // Rugs snap to walls and other rugs; everything else to walls, fixtures and other furniture.
  // Things standing on tables (lamps, TVs, small plants) aren't snapped against.
  const solid = others.filter((q) => {
    const t = furnitureType(q.type)
    return !!t && !!t.flat === !!type.flat && !standsOnSurface(t, furnitureStyle(t, q.style))
  })
  const faces = [
    ...fixedFaces.walls,
    ...(type.flat ? [] : fixedFaces.fixtures),
    ...solid.flatMap((q) => rectFaces(q.x, q.z, q.rot, q.size[0] * IN, q.size[1] * IN, 'piece')),
  ]
  // Any other piece, rugs included, can be centred on.
  const centers = others.map((q) => pieceCenter(q.x, q.z, q.rot))
  return { faces, centers }
}

/** How high a piece stands: on the table under it if it's a surface piece (lamp, TV, small plant), else 0. */
function liftOf(p: Piece, pieces: Piece[], model: ResolvedModel): number {
  const t = furnitureType(p.type)
  return t && standsOnSurface(t, furnitureStyle(t, p.style)) ? surfaceUnder(p, pieces, model) : 0
}

/** How high a table lamp at (x, z) stands: the top of the piece or counter under it, or the floor. */
function surfaceUnder(lamp: Piece, pieces: Piece[], model: ResolvedModel): number {
  let top = 0
  for (const q of pieces) {
    if (q.id === lamp.id || !SURFACES.has(q.type)) continue
    const { c, u, v } = pieceCenter(q.x, q.z, q.rot)
    const rel = [lamp.x - c[0], lamp.z - c[1]]
    if (Math.abs(rel[0] * u[0] + rel[1] * u[1]) <= (q.size[0] * IN) / 2 && Math.abs(rel[0] * v[0] + rel[1] * v[1]) <= (q.size[1] * IN) / 2)
      top = Math.max(top, q.size[2] * IN)
  }
  for (const f of model.fixtures) {
    if (!f.solid || f.z[0] > 0.2 || f.z[1] < 0.4 || f.z[1] > 1.3) continue
    const [x1, y1, x2, y2] = f.rect
    if (lamp.x >= Math.min(x1, x2) && lamp.x <= Math.max(x1, x2) && lamp.z >= Math.min(y1, y2) && lamp.z <= Math.max(y1, y2)) top = Math.max(top, f.z[1])
  }
  return top
}

/**
 * The pieces placed in the apartment. In the dollhouse view (`editable`) a piece is selected by
 * clicking it and moved by dragging it across the floor; the orbit camera pauses meanwhile.
 * While dragging, its sides snap to walls, counters and other furniture (hold Alt to place freely).
 */
export function Furniture({ editable, model }: { editable: boolean; model: ResolvedModel }) {
  const { pieces, selected, placing } = useFurniture()
  const camera = useThree((s) => s.camera)
  // Imported styles can be removed from the library; pieces using one then redraw.
  useSyncExternalStore(onImportedChange, getImported)
  const controls = useThree((s) => s.controls) as (THREE.EventDispatcher & { enabled: boolean; target?: THREE.Vector3 }) | null
  const gl = useThree((s) => s.gl)
  // What a dragged piece can snap to that never moves; other pieces are added when a drag starts.
  const fixedFaces = useMemo(() => ({ walls: wallFaces(model), fixtures: fixtureFaces(model) }), [model])
  const [guides, setGuides] = useState<Guide[]>([])

  // New pieces go in the middle of the view.
  useFrame(() => {
    if (controls?.target) {
      dropPoint[0] = controls.target.x
      dropPoint[1] = controls.target.z
    }
  })

  // A click on anything but furniture (without dragging the view) deselects.
  // While placing, a click (not a drag of the view) puts the piece down where the preview is.
  const pressedPiece = useRef(false)
  const [ghost, setGhost] = useState<{ x: number; z: number; lift: number } | null>(null)
  const ghostRef = useRef(ghost)
  ghostRef.current = ghost
  useEffect(() => {
    if (!editable) return
    const el = gl.domElement
    let down: [number, number] = [0, 0]
    const still = (e: MouseEvent) => Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5
    const onDown = (e: PointerEvent) => {
      down = [e.clientX, e.clientY]
      pressedPiece.current = false
    }
    const onClick = (e: MouseEvent) => {
      const pl = getFurniture().placing
      if (pl) {
        const g = ghostRef.current
        if (!still(e) || !g) return
        addPiece(pl.type, pl.style, [g.x, g.z], pl.rot)
        // Shift+click keeps going with another of the same.
        if (e.shiftKey) startPlacing(pl.type, pl.style)
        else cancelPlacing()
        return
      }
      if (!pressedPiece.current && still(e)) selectPiece(null)
    }
    // A right-click (not a pan) cancels placing.
    const onMenu = (e: MouseEvent) => {
      if (getFurniture().placing && still(e)) {
        e.preventDefault()
        cancelPlacing()
      }
    }
    el.addEventListener('pointerdown', onDown, true)
    el.addEventListener('click', onClick)
    el.addEventListener('contextmenu', onMenu)
    return () => {
      el.removeEventListener('pointerdown', onDown, true)
      el.removeEventListener('click', onClick)
      el.removeEventListener('contextmenu', onMenu)
    }
  }, [editable, gl])

  // Leaving the dollhouse ends placing.
  useEffect(() => {
    if (!editable) cancelPlacing()
  }, [editable])

  // The style being placed follows the pointer over the floor (or the table under a table lamp),
  // snapping as a dragged piece does.
  const pointer = useRef<{ x: number; y: number; alt: boolean } | null>(null)
  useEffect(() => {
    const type = placing && furnitureType(placing.type)
    if (!editable || !placing || !type) {
      setGhost(null)
      setGuides([])
      return
    }
    const style = furnitureStyle(type, placing.style)
    const [w, d] = [style.size[0] * IN, style.size[1] * IN]
    const { faces, centers } = snapTargets(null, type, pieces, fixedFaces)
    const el = gl.domElement
    const ray = new THREE.Raycaster()
    const ndc = new THREE.Vector2()
    const inch = (v: number) => Math.round(v / IN) * IN
    const surface = (x: number, z: number) => (standsOnSurface(type, style) ? surfaceUnder({ id: '', x, z } as Piece, pieces, model) : 0)
    const onPlane = (y: number): [number, number] | null => (ray.ray.intersectPlane(new THREE.Plane(UP, -y), hit) ? [hit.x, hit.z] : null)
    const update = () => {
      const p = pointer.current
      if (!p) {
        setGhost(null)
        setGuides([])
        return
      }
      const r = el.getBoundingClientRect()
      ndc.set(((p.x - r.left) / r.width) * 2 - 1, -((p.y - r.top) / r.height) * 2 + 1)
      ray.setFromCamera(ndc, camera)
      let at = onPlane(0)
      if (!at) return
      // A table lamp over a table: aim at the tabletop, so it stays under the pointer.
      const top = surface(at[0], at[1])
      if (top > 0) {
        const raised = onPlane(top)
        if (raised && surface(raised[0], raised[1]) === top) at = raised
      }
      const reach = reachAt(camera, at[0], top, at[1], r.height)
      const s = p.alt ? { x: inch(at[0]), z: inch(at[1]), guides: [] } : snapPiece(inch(at[0]), inch(at[1]), placing.rot, w, d, faces, centers, reach)
      setGhost({ x: s.x, z: s.z, lift: surface(s.x, s.z) })
      setGuides(s.guides)
    }
    const onMove = (e: PointerEvent) => {
      pointer.current = { x: e.clientX, y: e.clientY, alt: e.altKey }
      update()
    }
    const onLeave = () => {
      pointer.current = null
      update()
    }
    // Zooming moves the floor under a still pointer.
    const onWheel = () => requestAnimationFrame(update)
    update() // also when R turns it
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerleave', onLeave)
    el.addEventListener('wheel', onWheel, { passive: true })
    return () => {
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerleave', onLeave)
      el.removeEventListener('wheel', onWheel)
    }
  }, [editable, placing, pieces, fixedFaces, model, camera, gl])

  const ghostPiece = useMemo<Piece | null>(() => {
    const type = placing && furnitureType(placing.type)
    if (!placing || !type || !ghost) return null
    const s = furnitureStyle(type, placing.style)
    return { id: 'placing', type: type.id, style: s.id, x: ghost.x, z: ghost.z, rot: placing.rot, size: [...s.size], colors: [...s.colors] }
  }, [placing, ghost])

  // The first few lit lamps cast shadows, so their light stops at walls.
  const shadowed = new Set(pieces.filter((p) => !p.off && furnitureType(p.type)?.light).slice(0, SHADOW_LAMPS).map((p) => p.id))
  return (
    <group>
      {pieces.map((p) => (
        <PieceMesh
          key={p.id}
          piece={p}
          lift={liftOf(p, pieces, model)}
          shadow={shadowed.has(p.id)}
          selected={editable && p.id === selected}
          editable={editable && !placing}
          onPress={() => (pressedPiece.current = true)}
          controls={controls}
          fixedFaces={fixedFaces}
          onGuides={setGuides}
        />
      ))}
      {ghostPiece && (
        <PieceMesh
          piece={ghostPiece}
          lift={ghost!.lift}
          shadow={false}
          selected
          editable={false}
          onPress={() => {}}
          controls={controls}
          fixedFaces={fixedFaces}
          onGuides={setGuides}
          ghost
        />
      )}
      {guides.length > 0 && <Guides guides={guides} />}
    </group>
  )
}

function PieceMesh({
  piece,
  lift,
  shadow,
  selected,
  editable,
  onPress,
  controls,
  fixedFaces,
  onGuides,
  ghost = false,
}: {
  piece: Piece
  lift: number
  shadow: boolean
  selected: boolean
  editable: boolean
  onPress: () => void
  controls: { enabled: boolean } | null
  fixedFaces: FixedFaces
  /** The preview of a style being placed: drawn only, not interactive. */
  ghost?: boolean
  onGuides: (g: Guide[]) => void
}) {
  const type = furnitureType(piece.type)!
  const style = furnitureStyle(type, piece.style)
  const [w, d, h] = piece.size.map((v) => Math.max(0.5, v) * IN)

  const parts = useMemo(() => {
    const k = new Kit()
    type.build(k, w, d, h, style.p)
    return k.build()
  }, [type, style, w, d, h])
  useEffect(() => () => parts.forEach((p) => p.geometry.dispose()), [parts])

  const [main, accent] = piece.colors
  const finish = style.finish ?? type.finish
  const lit = !!type.light && !piece.off
  const mats = useMemo(() => {
    const make = (color: THREE.ColorRepresentation, f: Finish) => {
      const m = new THREE.MeshStandardMaterial({ color, ...FINISH[f] })
      patchInterior(m)
      return m
    }
    const shade = new THREE.Color(main).multiplyScalar(0.72)
    const out: Record<string, THREE.MeshStandardMaterial> = {
      main: make(main, finish[0]),
      mainShade: make(shade, finish[0]),
      accent: make(accent, finish[1]),
    }
    if (type.light) {
      // A lit shade glows with the light coming through it (a metal one doesn't).
      if (lit && finish[0] !== 'metal') {
        out.main.emissive.set(main).lerp(new THREE.Color(LAMP_COLOR), 0.5)
        out.main.emissiveIntensity = 0.55
      }
      out[BULB] = new THREE.MeshStandardMaterial({ color: '#fff6e0', emissive: lit ? LAMP_COLOR : '#000000', emissiveIntensity: 2.5, roughness: 0.3 })
    }
    return out
  }, [main, accent, finish, type.light, lit])
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats])

  const drag = useRef<{ dx: number; dz: number; faces: Face[]; centers: Center[]; plane: THREE.Plane } | null>(null)
  const handlers = editable
    ? {
        onPointerDown: (e: ThreeEvent<PointerEvent>) => {
          if (e.button !== 0) return
          e.stopPropagation()
          onPress()
          selectPiece(piece.id)
          // Dragged at its own height (a table lamp stands on a table).
          const plane = new THREE.Plane(UP, -lift)
          if (!e.ray.intersectPlane(plane, hit)) return
          const { faces, centers } = snapTargets(piece.id, type, getFurniture().pieces, fixedFaces)
          drag.current = { dx: piece.x - hit.x, dz: piece.z - hit.z, faces, centers, plane }
          if (controls) controls.enabled = false
          ;(e.target as unknown as Element).setPointerCapture(e.pointerId)
        },
        onPointerMove: (e: ThreeEvent<PointerEvent>) => {
          if (!drag.current || !e.ray.intersectPlane(drag.current.plane, hit)) return
          e.stopPropagation()
          // To the nearest inch, then flush against whatever is close (unless Alt is held); "close"
          // shrinks as you zoom in, for fine adjustments.
          const inch = (v: number) => Math.round(v / IN) * IN
          const x = inch(hit.x + drag.current.dx)
          const z = inch(hit.z + drag.current.dz)
          const reach = reachAt(e.camera, x, lift, z, (e.nativeEvent.target as HTMLElement).clientHeight || window.innerHeight)
          const snapped = e.nativeEvent.altKey ? { x, z, guides: [] } : snapPiece(x, z, piece.rot, w, d, drag.current.faces, drag.current.centers, reach)
          onGuides(snapped.guides)
          updatePiece(piece.id, { x: snapped.x, z: snapped.z })
        },
        onPointerUp: (e: ThreeEvent<PointerEvent>) => {
          if (!drag.current) return
          drag.current = null
          onGuides([])
          if (controls) controls.enabled = true
          ;(e.target as unknown as Element).releasePointerCapture(e.pointerId)
        },
        onClick: (e: ThreeEvent<MouseEvent>) => e.stopPropagation(),
        onDoubleClick: (e: ThreeEvent<MouseEvent>) => e.stopPropagation(),
        onPointerOver: () => (document.body.style.cursor = 'grab'),
        onPointerOut: () => (document.body.style.cursor = ''),
      }
    : {}
  // Don't leave the camera frozen if the piece goes away mid-drag.
  useEffect(
    () => () => {
      if (drag.current && controls) controls.enabled = true
      document.body.style.cursor = ''
    },
    [controls],
  )

  const light = type.light ? lampLight(type.light, w, d, h, style.p) : null
  return (
    <group
      position={[piece.x, lift, piece.z]}
      rotation-y={(piece.rot * Math.PI) / 180}
      // On foot, E or a click switches a lamp on or off (like a door).
      userData={type.light && !ghost ? { [DOOR_TOGGLE]: () => toggleLamp(piece.id) } : {}}
      {...handlers}
    >
      {parts.map((p) => (
        <mesh
          key={p.material}
          geometry={p.geometry}
          material={mats[p.material] ?? fixed(p.material)}
          // A lamp mustn't shadow its own light (the bulb is inside the shade).
          castShadow={!type.flat && !type.light && !ghost}
          receiveShadow
          raycast={ghost ? () => null : undefined}
        />
      ))}
      {light && !ghost && (
        <pointLight
          position={light}
          color={LAMP_COLOR}
          intensity={lit ? (type.light === 'floor' ? 3.2 : 2.2) : 0}
          distance={9}
          decay={2}
          castShadow={shadow}
          shadow-mapSize={[512, 512]}
          shadow-bias={-0.002}
          shadow-camera-near={0.05}
        />
      )}
      {selected && <Selection w={w} d={d} h={type.flat ? 0.02 : h} color={ghost ? '#2f7fd0' : '#e0783a'} />}
    </group>
  )
}

/** Lines along whatever the dragged piece has snapped to. */
function Guides({ guides }: { guides: Guide[] }) {
  const geo = useMemo(() => {
    const pts: number[] = []
    for (const g of guides) pts.push(g.from[0], 0.02, g.from[1], g.to[0], 0.02, g.to[1])
    const b = new THREE.BufferGeometry()
    b.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    return b
  }, [guides])
  useEffect(() => () => geo.dispose(), [geo])
  return (
    <lineSegments geometry={geo} raycast={() => null} renderOrder={3}>
      <lineBasicMaterial color="#2f7fd0" depthTest={false} transparent />
    </lineSegments>
  )
}

/** An outline round the selected piece, plus a mark at its front. */
function Selection({ w, d, h, color }: { w: number; d: number; h: number; color: string }) {
  const geo = useMemo(() => {
    const g = new THREE.EdgesGeometry(new THREE.BoxGeometry(w + 0.04, h + 0.02, d + 0.04))
    g.translate(0, h / 2 + 0.01, 0)
    return g
  }, [w, d, h])
  const arrow = useMemo(() => {
    const s = new THREE.Shape()
    s.moveTo(-0.1, 0)
    s.lineTo(0.1, 0)
    s.lineTo(0, 0.12)
    const g = new THREE.ShapeGeometry(s)
    g.rotateX(Math.PI / 2)
    g.translate(0, 0.015, d / 2 + 0.06)
    return g
  }, [d])
  return (
    <>
      <lineSegments geometry={geo} raycast={() => null}>
        <lineBasicMaterial color={color} depthTest={false} transparent />
      </lineSegments>
      <mesh geometry={arrow} raycast={() => null} renderOrder={2}>
        <meshBasicMaterial color={color} side={THREE.DoubleSide} depthTest={false} transparent />
      </mesh>
    </>
  )
}

