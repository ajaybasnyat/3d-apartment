import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import * as THREE from 'three'
import type { ResolvedFixture, ResolvedModel, ResolvedOpening, ResolvedWall } from '../model/types'
import { useMaterials, type MaterialSet } from './materials'
import { player } from './movement'
import { wallBlocksView } from './occlusion'
import { blindPose, cycleBlind, initialBlind, DOOR_THICKNESS, doorIsOpen, doorPose, isSwingDoor, slideState, toggleDoor, slideLeaf, type SlideState } from './doors'
import { DOOR_TOGGLE } from './doorInteraction'
import { busyPlacing } from '../furniture/store'
import { wallTrimGeometry, windowFrameGeometry } from './trim'
import { railingGeometry, wallAngle, wallLength, wallPieces, worldUVBox } from './geometry'
import { BLIND_PITCH, BLIND_RAIL, buildBypassLeaves, buildFixture, fixtureSize, type FixturePart } from './fixtureModels'
import { patchInterior } from './fillLight'
import { Reflector } from 'three/examples/jsm/objects/Reflector.js'

export interface ApartmentProps {
  model: ResolvedModel
  /** Lower the exterior walls facing the camera (dollhouse view). */
  cutaway: boolean
  showUnderlay: boolean
  underlayOpacity: number
  /** Draw the floor plan above the walls instead of on the floor (top-down checking). */
  underlayOnTop?: boolean
  showCeiling: boolean
  /** Double-clicking the floor reports the plan-space point (m). */
  onFloorDoubleClick?: (point: [number, number]) => void
}

const CUT_HEIGHT = 0.9 // m, roughly 3 ft
const FADED_OPACITY = 0.12
const RAIL_OFFSET = 0.06 // m, Juliet railing stand-off from the outside of the wall

export function Apartment({
  model,
  cutaway,
  showUnderlay,
  underlayOpacity,
  underlayOnTop,
  showCeiling,
  onFloorDoubleClick,
}: ApartmentProps) {
  const materials = useMaterials(model)
  // Plain fixtures are boxes; modelled ones (with a kind) are built in their own local frame,
  // centred on the rect at its bottom height and turned so local +z is the fixture's front.
  const fixtures = useMemo(
    () =>
      model.fixtures.map((f) => {
        const [x1, y1, x2, y2] = f.rect
        if (f.kind) {
          return {
            id: f.id,
            parts: buildFixture(f),
            pos: [(x1 + x2) / 2, f.z[0], (y1 + y2) / 2] as [number, number, number],
            rotY: Math.atan2(f.front[0], f.front[1]),
            bypass: f.kind === 'bypass-doors' ? buildBypassLeaves(f) : undefined,
            blind: f.kind === 'blinds' ? f : undefined,
            initial: (f.options.open === 'left' ? -1 : f.options.open === 'right' ? 1 : 0) as SlideState,
          }
        }
        return {
          id: f.id,
          parts: [{ material: f.material, geometry: worldUVBox(x2 - x1, f.z[1] - f.z[0], y2 - y1) }],
          pos: [(x1 + x2) / 2, (f.z[0] + f.z[1]) / 2, (y1 + y2) / 2] as [number, number, number],
          rotY: 0,
          bypass: undefined,
          blind: undefined,
          initial: 0 as SlideState,
        }
      }),
    [model],
  )
  useEffect(
    () => () =>
      fixtures.forEach((f) => {
        f.parts.forEach((p) => p.geometry.dispose())
        if (f.bypass) [...f.bypass.left, ...f.bypass.right].forEach((p) => p.geometry.dispose())
      }),
    [fixtures],
  )
  return (
    <group>
      <Floor model={model} materials={materials} onDoubleClick={onFloorDoubleClick} />
      <Ceiling model={model} materials={materials} visible={showCeiling} />
      {model.walls.map((w) => (
        <Wall key={w.id} wall={w} model={model} materials={materials} cutaway={cutaway} />
      ))}
      {fixtures.map((f) => (
        <group key={f.id} position={f.pos} rotation={[0, f.rotY, 0]}>
          {f.parts.map((p) =>
            p.material === 'mirror' ? (
              <Mirror key={p.material} geometry={p.geometry} />
            ) : (
              <mesh key={p.material} geometry={p.geometry} material={materials.get(p.material)} castShadow receiveShadow />
            ),
          )}
          {f.blind && <BlindSlats fixture={f.blind} material={materials.get(f.blind.material)} />}
          {f.bypass &&
            ([-1, 1] as const).map((leaf) => (
              <SlidingLeaf
                key={leaf}
                id={f.id}
                leaf={leaf}
                initial={f.initial}
                parts={leaf < 0 ? f.bypass!.left : f.bypass!.right}
                travel={f.bypass!.travel}
                materials={materials}
              />
            ))}
        </group>
      ))}
      {model.underlay && showUnderlay && (
        <Underlay
          underlay={model.underlay}
          opacity={underlayOpacity}
          elevation={underlayOnTop ? model.ceilingHeight + 0.05 : 0.005}
        />
      )}
    </group>
  )
}

function Floor({
  model,
  materials,
  onDoubleClick,
}: {
  model: ResolvedModel
  materials: MaterialSet
  onDoubleClick?: (point: [number, number]) => void
}) {
  const geo = useMemo(() => {
    // Shape y is negated so that after rotating -90° about X, plan y maps to world +z
    // and the face points up.
    const shape = new THREE.Shape(model.footprint.map(([x, y]) => new THREE.Vector2(x, -y)))
    return new THREE.ShapeGeometry(shape)
  }, [model])
  return (
    <mesh
      geometry={geo}
      material={materials.get(model.floorMaterial)}
      rotation={[-Math.PI / 2, 0, 0]}
      receiveShadow
      onDoubleClick={
        onDoubleClick &&
        ((e) => {
          // Only when the floor itself was clicked, not a counter or wall standing on it.
          if (e.intersections[0]?.object !== e.object || busyPlacing()) return
          e.stopPropagation()
          onDoubleClick([e.point.x, e.point.z])
        })
      }
    />
  )
}

function Ceiling({
  model,
  materials,
  visible,
}: {
  model: ResolvedModel
  materials: MaterialSet
  visible: boolean
}) {
  const geo = useMemo(() => {
    // Rotating +90° about X maps shape y to world +z and turns the face downwards.
    const shape = new THREE.Shape(model.footprint.map(([x, y]) => new THREE.Vector2(x, y)))
    return new THREE.ShapeGeometry(shape)
  }, [model])
  return (
    <mesh
      geometry={geo}
      material={materials.get(model.ceilingMaterial)}
      rotation={[Math.PI / 2, 0, 0]}
      position={[0, model.ceilingHeight, 0]}
      visible={visible}
      castShadow
      receiveShadow
    />
  )
}

function Wall({
  wall,
  model,
  materials,
  cutaway,
}: {
  wall: ResolvedWall
  model: ResolvedModel
  materials: MaterialSet
  cutaway: boolean
}) {
  const group = useRef<THREE.Group>(null)

  const { pieces, outward, mid, railings, trim, frames, doors, sliders, outsideSign } = useMemo(() => {
    const len = wallLength(wall)
    const dx = (wall.end[0] - wall.start[0]) / len
    const dy = (wall.end[1] - wall.start[1]) / len
    const mid = new THREE.Vector2(
      (wall.start[0] + wall.end[0]) / 2,
      (wall.start[1] + wall.end[1]) / 2,
    )
    // Normal pointing away from the apartment's centre.
    const b = model.bounds
    const centre = new THREE.Vector2((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2)
    const outward = new THREE.Vector2(-dy, dx)
    if (outward.dot(mid.clone().sub(centre)) < 0) outward.negate()

    const raw = wallPieces(wall)
    const pieces = raw.map((p) => ({
      key: `${p.u0.toFixed(3)}:${p.y0.toFixed(3)}`,
      geo: worldUVBox(p.u1 - p.u0, p.y1 - p.y0, wall.thickness),
      pos: [(p.u0 + p.u1) / 2, (p.y0 + p.y1) / 2, 0] as [number, number, number],
    }))

    // The group's local +z is the wall's left normal (-dy, dx) in plan space.
    const outsideSign: 1 | -1 = -dy * outward.x + dx * outward.y > 0 ? 1 : -1
    const railings = wall.openings
      .filter((o) => o.railing)
      .map((o) => ({
        id: o.id,
        // A Juliet balcony: bolted across the outside of the opening, its posts on the wall
        // either side, standing on a shallow ledge at the threshold.
        geo: railingGeometry(o.to - o.from + 0.12, 1.07, -outsideSign * RAIL_OFFSET),
        pos: [
          (o.from + o.to) / 2,
          o.bottom,
          outsideSign * (wall.thickness / 2 + RAIL_OFFSET),
        ] as [number, number, number],
        ledge: {
          size: [o.to - o.from + 0.2, 0.08, RAIL_OFFSET + 0.06] as [number, number, number],
          pos: [
            (o.from + o.to) / 2,
            o.bottom - 0.04,
            outsideSign * (wall.thickness / 2 + (RAIL_OFFSET + 0.06) / 2),
          ] as [number, number, number],
        },
      }))

    // Exterior walls are only trimmed on the inside.
    const sides: (1 | -1)[] = wall.exterior ? [-outsideSign as 1 | -1] : [1, -1]
    const trim = wallTrimGeometry(wall, raw, sides)
    const frames = windowFrameGeometry(wall)
    const doors = wall.openings.filter(isSwingDoor)
    const sliders = wall.openings.filter((o) => o.type === 'slidingDoor')
    return { pieces, outward, mid, railings, trim, frames, doors, sliders, outsideSign }
  }, [wall, model])

  // Each wall gets its own copies of its materials so it can fade independently.
  const mats = useMemo(() => {
    const t = model.trimMaterials
    // clone() doesn't carry the shader patch over, so the copies get the indoor fill again.
    const copy = (id: string) => {
      const m = materials.get(id).clone()
      if (m instanceof THREE.MeshStandardMaterial) patchInterior(m)
      return m
    }
    return {
      wall: copy(wall.material),
      trim: copy(t.trim),
      frame: copy(t.windowFrame),
      door: copy(t.door),
      hardware: copy(t.hardware),
    }
  }, [materials, wall.material, model.trimMaterials])
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats])

  useFrame(({ camera }, delta) => {
    const g = group.current
    if (!g) return
    let target = 1
    if (cutaway && wall.exterior) {
      const toCam = new THREE.Vector2(camera.position.x - mid.x, camera.position.z - mid.y)
      if (toCam.dot(outward) > 0) target = CUT_HEIGHT / wall.height
    }
    g.scale.y = THREE.MathUtils.damp(g.scale.y, target, 8, delta)

    // Third person: fade walls standing between the camera and the avatar.
    const hidesAvatar =
      player.following &&
      wallBlocksView(wall, camera.position.x, camera.position.z, player.x, player.z)
    const opacity = THREE.MathUtils.damp(
      mats.wall.opacity,
      hidesAvatar ? FADED_OPACITY : 1,
      10,
      delta,
    )
    for (const m of Object.values(mats)) {
      m.opacity = opacity
      const transparent = opacity < 0.99
      if (m.transparent !== transparent) {
        m.transparent = transparent
        m.depthWrite = !transparent
        m.needsUpdate = true
      }
    }
  })

  return (
    <group
      ref={group}
      position={[wall.start[0], 0, wall.start[1]]}
      rotation={[0, wallAngle(wall), 0]}
    >
      {pieces.map((p) => (
        <mesh
          key={p.key}
          geometry={p.geo}
          material={mats.wall}
          position={p.pos}
          castShadow
          receiveShadow
        />
      ))}
      {trim && <mesh geometry={trim} material={mats.trim} castShadow receiveShadow />}
      {frames && <mesh geometry={frames} material={mats.frame} castShadow receiveShadow />}
      {wall.openings
        .filter((o) => o.type === 'window')
        .map((o) => (
          <mesh
            key={o.id}
            material={materials.glass}
            position={[(o.from + o.to) / 2, (o.bottom + o.top) / 2, 0]}
          >
            <boxGeometry args={[o.to - o.from, o.top - o.bottom, 0.02]} />
          </mesh>
        ))}
      {sliders.map((o) => (
        <GlassSlider key={o.id} opening={o} insideSign={-outsideSign as 1 | -1} frame={mats.frame} glass={materials.glass} hardware={mats.hardware} />
      ))}
      {doors.map((d) => (
        <DoorLeaf key={d.id} opening={d} wall={wall} door={mats.door} hardware={mats.hardware} />
      ))}
      {railings.map((r) => (
        <group key={r.id}>
          <mesh geometry={r.geo} material={materials.get('railing-black')} position={r.pos} castShadow />
          <mesh material={mats.trim} position={r.ledge.pos} castShadow receiveShadow>
            <boxGeometry args={r.ledge.size} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

/**
 * A real mirror: the fixture's 'mirror' part (a thin box facing local +z) becomes a planar
 * reflector of the same size on its front face. It renders the room only while on screen.
 */
function Mirror({ geometry }: { geometry: THREE.BufferGeometry }) {
  const reflector = useMemo(() => {
    geometry.computeBoundingBox()
    const b = geometry.boundingBox!
    const plane = new THREE.PlaneGeometry(b.max.x - b.min.x, b.max.y - b.min.y)
    const r = new Reflector(plane, {
      textureWidth: 1024,
      textureHeight: 1024,
      color: new THREE.Color('#c9cfd2'),
      clipBias: 0.003,
    })
    r.position.set((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, b.max.z)
    return r
  }, [geometry])
  useEffect(
    () => () => {
      reflector.geometry.dispose()
      reflector.dispose()
    },
    [reflector],
  )
  return <primitive object={reflector} />
}

/**
 * The moving part of a horizontal blind: its slats and bottom rail. Using it (E or a click while
 * walking, a click in the dollhouse) steps it raised → half down → down → slats shut. Raised,
 * the slats stack flat under the headrail; lowering spreads them out and tilts them open.
 */
function BlindSlats({ fixture: f, material }: { fixture: ResolvedFixture; material: THREE.Material }) {
  const { w, d, h } = fixtureSize(f)
  const initial = initialBlind(f.options.lowered)
  const top = h - BLIND_RAIL
  const count = Math.max(1, Math.floor(top / BLIND_PITCH))
  const slats = useMemo(() => {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(w - 0.01, 0.003, d * 0.85), material, count)
    mesh.castShadow = true
    mesh.receiveShadow = true
    return mesh
  }, [w, d, count, material])
  useEffect(() => () => slats.geometry.dispose(), [slats])
  const rail = useRef<THREE.Mesh>(null)
  const pose = useRef({ ...blindPose(f.id, initial) })
  const m = useMemo(() => new THREE.Matrix4(), [])
  const q = useMemo(() => new THREE.Quaternion(), [])
  const e = useMemo(() => new THREE.Euler(), [])
  const v = useMemo(() => new THREE.Vector3(), [])
  const one = useMemo(() => new THREE.Vector3(1, 1, 1), [])
  const place = () => {
    const p = pose.current
    const bottom = top - top * Math.max(p.lowered, 0.02)
    // Stacked (raised) slats lie flat; they tilt as they spread out.
    const spread = Math.min(1, (top - bottom) / (count * 0.02))
    const tilt = p.tilt * Math.min(1, Math.max(0, (spread - 0.5) * 2))
    e.set(tilt, 0, 0)
    q.setFromEuler(e)
    for (let i = 0; i < count; i++) {
      v.set(0, top - ((i + 1) / count) * (top - bottom - 0.022), 0)
      slats.setMatrixAt(i, m.compose(v, q, one))
    }
    slats.instanceMatrix.needsUpdate = true
    if (rail.current) rail.current.position.y = bottom + 0.011
  }
  useLayoutEffect(place)
  useFrame((_, delta) => {
    const want = blindPose(f.id, initial)
    const p = pose.current
    if (Math.abs(p.lowered - want.lowered) < 0.001 && Math.abs(p.tilt - want.tilt) < 0.001) return
    p.lowered = THREE.MathUtils.damp(p.lowered, want.lowered, 4, delta)
    p.tilt = THREE.MathUtils.damp(p.tilt, want.tilt, 6, delta)
    if (Math.abs(p.lowered - want.lowered) < 0.002) p.lowered = want.lowered
    if (Math.abs(p.tilt - want.tilt) < 0.002) p.tilt = want.tilt
    place()
  })
  const use = () => cycleBlind(f.id, initial)
  return (
    <group
      userData={{ [DOOR_TOGGLE]: use }}
      onClick={(ev) => {
        if (document.pointerLockElement) return
        ev.stopPropagation()
        use()
      }}
      onPointerOver={() => (document.body.style.cursor = 'pointer')}
      onPointerOut={() => (document.body.style.cursor = '')}
    >
      <primitive object={slats} />
      <mesh ref={rail} material={material} castShadow receiveShadow>
        <boxGeometry args={[w - 0.01, 0.022, d - 0.01]} />
      </mesh>
    </group>
  )
}

/**
 * A glass sliding door (the Juliet balcony): a fixed panel on the outer track and an operating
 * panel on the inner one that slides across in front of it when it's used (E or a click while
 * walking, a click in the dollhouse). The `hinge` end of the opening is the fixed side.
 */
function GlassSlider({
  opening: o,
  insideSign,
  frame,
  glass,
  hardware,
}: {
  opening: ResolvedOpening
  insideSign: 1 | -1
  frame: THREE.Material
  glass: THREE.Material
  hardware: THREE.Material
}) {
  const group = useRef<THREE.Group>(null)
  const w = o.to - o.from
  const h = o.top - o.bottom - 0.1 // inside the head and sill frame
  const pw = w / 2 + 0.025 // the panels overlap a little in the middle
  const fixedAtStart = o.hinge === 'start'
  // Panel centres (along the wall) when shut, and how far the operating one travels.
  const fixedU = fixedAtStart ? o.from + pw / 2 : o.to - pw / 2
  const moveU = fixedAtStart ? o.to - pw / 2 : o.from + pw / 2
  const travel = (fixedAtStart ? -1 : 1) * (w - pw - 0.04)
  const amount = useRef(doorIsOpen(o) ? 1 : 0)
  useFrame((_, delta) => {
    const g = group.current
    if (!g) return
    const target = doorIsOpen(o) ? 1 : 0
    if (Math.abs(amount.current - target) > 0.001) {
      amount.current = THREE.MathUtils.damp(amount.current, target, 5, delta)
      if (Math.abs(amount.current - target) < 0.002) amount.current = target
    }
    g.position.x = moveU + travel * amount.current
  })
  const y = o.bottom + 0.05 + h / 2
  const st = 0.06 // stile / rail width
  const depth = 0.035
  const panel = (handle: boolean) => (
    <>
      <mesh material={glass} position={[0, 0, 0]}>
        <boxGeometry args={[pw - st, h - st, 0.008]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={'s' + s} material={frame} position={[(s * (pw - st)) / 2, 0, 0]} castShadow receiveShadow>
          <boxGeometry args={[st, h, depth]} />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <mesh key={'r' + s} material={frame} position={[0, (s * (h - st)) / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[pw - st * 2, st, depth]} />
        </mesh>
      ))}
      {handle && (
        // A slim pull on the room side of the stile at the jamb.
        <mesh material={hardware} position={[(fixedAtStart ? 1 : -1) * (pw / 2 - st / 2), 0.0, insideSign * (depth / 2 + 0.02)]} castShadow>
          <boxGeometry args={[0.018, 0.3, 0.025]} />
        </mesh>
      )}
    </>
  )
  return (
    <>
      <group position={[fixedU, y, -insideSign * 0.022]}>{panel(false)}</group>
      <group
        ref={group}
        position={[moveU + travel * amount.current, y, insideSign * 0.022]}
        userData={{ [DOOR_TOGGLE]: () => toggleDoor(o) }}
        onClick={(e) => {
          if (document.pointerLockElement) return
          e.stopPropagation()
          toggleDoor(o)
        }}
        onPointerOver={() => (document.body.style.cursor = 'pointer')}
        onPointerOut={() => (document.body.style.cursor = '')}
      >
        {panel(true)}
      </group>
    </>
  )
}

/**
 * One leaf of a bypass closet door, sliding along its track when it's used (E or a click while
 * walking, a click in the dollhouse). The left leaf slides right to open the left half, the
 * right leaf slides left; using one while the other is open sends the other one home.
 */
function SlidingLeaf({
  id,
  leaf,
  initial,
  parts,
  travel,
  materials,
}: {
  id: string
  leaf: -1 | 1
  initial: SlideState
  parts: FixturePart[]
  travel: number
  materials: MaterialSet
}) {
  const group = useRef<THREE.Group>(null)
  const offset = (s: SlideState) => (s === leaf ? -leaf * travel : 0)
  const x = useRef(offset(slideState(id, initial)))
  useFrame((_, delta) => {
    const g = group.current
    if (!g) return
    const target = offset(slideState(id, initial))
    if (Math.abs(x.current - target) > 0.0005) {
      x.current = THREE.MathUtils.damp(x.current, target, 6, delta)
      if (Math.abs(x.current - target) < 0.001) x.current = target
    }
    g.position.x = x.current
  })
  const use = () => slideLeaf(id, leaf, initial)
  return (
    <group
      ref={group}
      position-x={x.current}
      userData={{ [DOOR_TOGGLE]: use }}
      onClick={(e) => {
        if (document.pointerLockElement) return
        e.stopPropagation()
        use()
      }}
      onPointerOver={() => (document.body.style.cursor = 'pointer')}
      onPointerOut={() => (document.body.style.cursor = '')}
    >
      {parts.map((p) => (
        <mesh key={p.material} geometry={p.geometry} material={materials.get(p.material)} castShadow receiveShadow />
      ))}
    </group>
  )
}

/**
 * A simple shaker-style door with black lever handles, swinging smoothly open or shut when
 * it's used (E or a click while walking, a click in the dollhouse). The front door stays shut:
 * there's nothing modelled in the corridor outside.
 */
function DoorLeaf({
  opening,
  wall,
  door,
  hardware,
}: {
  opening: ResolvedOpening
  wall: ResolvedWall
  door: THREE.Material
  hardware: THREE.Material
}) {
  const group = useRef<THREE.Group>(null)
  const amount = useRef(doorIsOpen(opening) ? 1 : 0)
  const interactive = !wall.exterior
  const { length, height } = doorPose(opening, wall)
  const place = (g: THREE.Group, t: number) => {
    const { pivot, dir } = doorPose(opening, wall, t)
    g.position.set(pivot[0], 0, pivot[1])
    g.rotation.set(0, Math.atan2(-dir[1], dir[0]), 0)
  }
  useLayoutEffect(() => {
    if (group.current) place(group.current, amount.current)
  })
  useFrame((_, delta) => {
    const g = group.current
    if (!g) return
    const target = doorIsOpen(opening) ? 1 : 0
    if (Math.abs(amount.current - target) < 0.001) return
    amount.current = THREE.MathUtils.damp(amount.current, target, 7, delta)
    if (Math.abs(amount.current - target) < 0.002) amount.current = target
    place(g, amount.current)
  })
  const roseOffset = DOOR_THICKNESS / 2 + 0.005
  const leverOffset = DOOR_THICKNESS / 2 + 0.05
  return (
    <group
      ref={group}
      userData={interactive ? { [DOOR_TOGGLE]: () => toggleDoor(opening) } : {}}
      onClick={(e) => {
        // Dollhouse / mouse-free clicks; while walking, E or a captured click is handled elsewhere.
        if (!interactive || document.pointerLockElement) return
        e.stopPropagation()
        toggleDoor(opening)
      }}
      onPointerOver={() => {
        if (interactive) document.body.style.cursor = 'pointer'
      }}
      onPointerOut={() => (document.body.style.cursor = '')}
    >
      <mesh material={door} position={[length / 2, height / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[length, height, DOOR_THICKNESS]} />
      </mesh>
      {/* Raised centre panel on both faces; the edges catch ambient occlusion like a shaker door. */}
      <mesh material={door} position={[length / 2, height / 2 + 0.05, 0]} castShadow receiveShadow>
        <boxGeometry args={[length - 0.24, height - 0.42, DOOR_THICKNESS + 0.008]} />
      </mesh>
      {/* Round rose, a short neck and a lever pointing back towards the hinge, on both faces. */}
      {[1, -1].map((s) => (
        <group key={s}>
          <mesh material={hardware} position={[length - 0.07, 0.95, s * roseOffset]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.032, 0.032, 0.01, 20]} />
          </mesh>
          <mesh material={hardware} position={[length - 0.07, 0.95, s * (roseOffset + leverOffset) / 2]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.011, 0.011, leverOffset - roseOffset, 10]} />
          </mesh>
          <mesh material={hardware} position={[length - 0.13, 0.95, s * leverOffset]}>
            <boxGeometry args={[0.13, 0.016, 0.022]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function Underlay({
  underlay,
  opacity,
  elevation,
}: {
  underlay: NonNullable<ResolvedModel['underlay']>
  opacity: number
  elevation: number
}) {
  const texture = useTexture(underlay.url)
  texture.colorSpace = THREE.SRGBColorSpace
  const { width, height, topLeft, mirrored } = underlay
  return (
    <mesh
      position={[topLeft[0] + width / 2, elevation, topLeft[1] + height / 2]}
      rotation={[-Math.PI / 2, 0, 0]}
      scale={[mirrored ? -1 : 1, 1, 1]}
      renderOrder={1}
    >
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial
        map={texture}
        transparent
        opacity={opacity}
        depthWrite={false}
        toneMapped={false}
        side={THREE.DoubleSide}
      />
    </mesh>
  )
}
