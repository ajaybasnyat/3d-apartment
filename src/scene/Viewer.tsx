import { Suspense, useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { Canvas } from '@react-three/fiber'
import { Environment, Lightformer, OrbitControls } from '@react-three/drei'
import { Bloom, EffectComposer, N8AO, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import type { ResolvedModel } from '../model/types'
import { Furniture } from '../furniture/Furniture'
import { Apartment } from './Apartment'
import { CameraRig, type ViewMode, type WalkStart } from './CameraRig'
import { Exterior } from './Exterior'
import { fillUniforms, setInteriorEnv, useInteriorFill } from './fillLight'
import { useLighting } from './lighting'
import { lookFor, sunPosition, type TimeOfDay } from './timeOfDay'

interface ViewerProps {
  model: ResolvedModel
  mode: ViewMode
  walkStart: WalkStart
  cutaway: boolean
  showUnderlay: boolean
  underlayOpacity: number
  lockSelector: string
  onLockChange: (locked: boolean) => void
  onFloorDoubleClick: (point: [number, number]) => void
  /** Fixed straight-down orthographic view, for checking the model against the floor plan. */
  topView?: boolean
}

export function Viewer({
  model,
  mode,
  walkStart,
  cutaway,
  showUnderlay,
  underlayOpacity,
  lockSelector,
  onLockChange,
  onFloorDoubleClick,
  topView,
}: ViewerProps) {
  // Inside the apartment (walking or following): ceiling on, cutaway off, sky outside.
  const walking = mode !== 'dollhouse' && !topView
  const b = model.bounds
  const cx = (b.minX + b.maxX) / 2
  const cz = (b.minY + b.maxY) / 2
  const span = Math.max(b.maxX - b.minX, b.maxY - b.minY)
  const { time, lightsOn } = useLighting()
  const look = lookFor(time)
  const night = time === 'night'
  const sky = look.horizon

  return (
    <Canvas
      shadows="percentage"
      flat // tone mapping happens in post-processing
      dpr={[1, 2]}
      // Top view is orthographic so wall tops line up exactly with the plan drawing.
      orthographic={topView}
      camera={
        topView
          ? { position: [cx, 30, cz + 0.001], zoom: 70, near: 0.1, far: 200 }
          : {
              fov: 40,
              near: 0.1,
              far: 900,
              position: [cx + span * 0.9, span * 1.3, cz + span * 1.1],
            }
      }
    >
      {/* Pale sky seen through the windows while walking; soft studio backdrop otherwise. */}
      <color attach="background" args={[walking ? sky : night ? '#262a33' : '#f3ece2']} />
      {/* Soft haze on the distant scenery outside; far beyond anything indoors. */}
      {walking && <fog attach="fog" args={[sky, 90, 520]} />}
      <CozyLighting model={model} interior={walking} time={time} lightsOn={lightsOn} />
      <Suspense fallback={null}>
        <Apartment
          model={model}
          cutaway={cutaway && !walking}
          showCeiling={walking}
          showUnderlay={showUnderlay}
          underlayOpacity={underlayOpacity}
          underlayOnTop={topView}
          onFloorDoubleClick={walking ? undefined : onFloorDoubleClick}
        />
        <Furniture editable={mode === 'dollhouse' && !topView} model={model} />
        {walking && model.surroundings && <Exterior s={model.surroundings} look={look} />}
      </Suspense>
      {topView ? (
        <OrbitControls target={[cx, 0, cz]} makeDefault enableRotate={false} />
      ) : (
        <CameraRig
          model={model}
          mode={mode}
          walkStart={walkStart}
          lockSelector={lockSelector}
          onLockChange={onLockChange}
        />
      )}
      <EffectComposer multisampling={4}>
        <N8AO aoRadius={0.6} intensity={2.2} distanceFalloff={0.5} color="#3a2a1a" />
        {/* Only things brighter than white (lit lamp lenses) bloom. */}
        <Bloom luminanceThreshold={1} luminanceSmoothing={0.3} intensity={0.7} mipmapBlur />
        <ToneMapping mode={ToneMappingMode.NEUTRAL} />
      </EffectComposer>
    </Canvas>
  )
}

/** Indoor daylight at full strength near the windows (scaled by the time of day). */
const DAYLIGHT = 1.0
/** Light bounced round a room by its lamps. */
const LAMP_BOUNCE = 0.5
const LAMP_POWER = 3.2

/**
 * The sun (or moon) where it really is over Atlanta at this time of day, casting shadows over
 * the apartment and the courtyard. Indoors, soft light comes from the fill field: daylight
 * from the windows and bounce from the lamps, both fading with distance and stopped by walls
 * and shut doors, so rooms without windows are darker. The recessed cans (and the bedroom
 * fan's light kit and the bar over the mirror) are real lights; they stay mounted and only
 * change intensity, so switching them doesn't recompile shaders.
 * In the dollhouse view (no exterior) a plain sky light keeps the model easy to read.
 */
function CozyLighting({
  model,
  interior,
  time,
  lightsOn,
}: {
  model: ResolvedModel
  interior: boolean
  time: TimeOfDay
  lightsOn: boolean
}) {
  const bounds = model.bounds
  const cx = (bounds.minX + bounds.maxX) / 2
  const cz = (bounds.minY + bounds.maxY) / 2
  const span = Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY)
  const look = lookFor(time)
  const night = time === 'night'
  useInteriorFill(model)

  const lamps = useMemo(
    () =>
      model.fixtures
        .filter((f) => f.kind === 'can-light' || f.kind === 'ceiling-fan' || f.kind === 'vanity-light')
        .map((f) => {
          const [x1, y1, x2, y2] = f.rect
          // The fan's dome and the bar over the mirror glow all round (point lights); cans shine down.
          const fan = f.kind !== 'can-light'
          const bar = f.kind === 'vanity-light'
          const pos = (
            bar
              ? [(x1 + x2) / 2 + f.front[0] * 0.25, (f.z[0] + f.z[1]) / 2, (y1 + y2) / 2 + f.front[1] * 0.25]
              : [(x1 + x2) / 2, fan ? f.z[0] - 0.08 : f.z[0] - 0.03, (y1 + y2) / 2]
          ) as [number, number, number]
          const target = new THREE.Object3D()
          target.position.set(pos[0], 0, pos[2])
          return { id: f.id, fan, bar, pos, target }
        }),
    [model],
  )

  // Shadows cover the apartment and the courtyard out front, so the building shades it once
  // the sun has gone round behind (afternoon and evening).
  const out = model.surroundings?.outward ?? [0, -1]
  const reach = interior && model.surroundings ? 34 : span * 0.75
  const ahead = interior && model.surroundings ? 20 : 0
  const target = useMemo(() => new THREE.Object3D(), [])
  const sun = useMemo(() => {
    const p = sunPosition(time)
    // North is the Exterior frame's +x: 90° anticlockwise from straight out (east).
    const a = Math.atan2(out[0], out[1])
    const north = [Math.cos(a), -Math.sin(a)]
    const az = (p.azimuth * Math.PI) / 180
    const el = (Math.max(p.elevation, 2) * Math.PI) / 180
    const hx = north[0] * Math.cos(az) + out[0] * Math.sin(az)
    const hz = north[1] * Math.cos(az) + out[1] * Math.sin(az)
    const D = 90
    const tx = cx + out[0] * ahead
    const tz = cz + out[1] * ahead
    // Weaker as it nears the horizon.
    const fade = Math.min(1, Math.max(0.3, Math.sin(el) / Math.sin((12 * Math.PI) / 180)))
    return {
      pos: [tx + hx * Math.cos(el) * D, Math.sin(el) * D, tz + hz * Math.cos(el) * D] as [number, number, number],
      target: [tx, 0, tz] as [number, number, number],
      intensity: look.sunIntensity * (night ? 1 : fade),
    }
  }, [time, out, cx, cz, ahead, look, night])

  // Indoor fill and reflections.
  useEffect(() => {
    fillUniforms.uFillOn.value = interior ? 1 : 0
    fillUniforms.uSkyFill.value.set(look.fillColor).multiplyScalar(DAYLIGHT * look.fill)
    fillUniforms.uLampFill.value.set('#ffe4c8').multiplyScalar(lightsOn ? LAMP_BOUNCE : 0)
    setInteriorEnv(interior ? 0.22 : 1)
  }, [interior, look, lightsOn])

  const lampPower = lightsOn ? LAMP_POWER : 0
  return (
    <>
      {/* Dollhouse only: indoors the sky's light comes through the windows (fill field). */}
      {!interior && <hemisphereLight args={[look.skyLight, look.groundLight, 0.9 * look.outdoor]} />}
      {lamps.map((l) =>
        l.fan ? (
          <pointLight key={l.id} position={l.pos} color="#ffeedd" intensity={lampPower * (l.bar ? 0.9 : 1.4)} decay={2} />
        ) : (
          <group key={l.id}>
            <primitive object={l.target} />
            <spotLight
              position={l.pos}
              target={l.target}
              color="#ffeedd"
              intensity={lampPower * 2.2}
              angle={1.05}
              penumbra={0.85}
              decay={2}
            />
          </group>
        ),
      )}
      <primitive object={target} position={sun.target} />
      <directionalLight
        color={look.sunColor}
        intensity={sun.intensity}
        position={sun.pos}
        target={target}
        castShadow
        shadow-mapSize={[4096, 4096]}
        shadow-bias={-0.0003}
        shadow-normalBias={0.03}
        shadow-camera-left={-reach}
        shadow-camera-right={reach}
        shadow-camera-top={reach}
        shadow-camera-bottom={-reach}
        shadow-camera-far={200}
      />
      <Environment resolution={128} frames={1} environmentIntensity={look.env}>
        <Lightformer intensity={0.8} color="#fff4e6" position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[20, 20, 1]} />
        <Lightformer intensity={0.4} color="#ffd9b0" position={[0, 2, -10]} scale={[20, 6, 1]} />
      </Environment>
    </>
  )
}
