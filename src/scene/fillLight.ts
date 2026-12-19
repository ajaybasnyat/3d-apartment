import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { ResolvedModel, ResolvedOpening, ResolvedWall } from '../model/types'
import { blindPose, doorIsOpen, initialBlind, onDoorsChange } from './doors'
import { BLIND_RAIL } from './fixtureModels'

/**
 * Soft indirect light indoors: daylight that comes in through the windows and lamp light,
 * both spreading round the rooms and through open doorways, weaker the further they get.
 *
 * Worked out on a floor grid: windows (and lamps) are sources, walls and shut doors block,
 * and light diffuses from cell to cell losing a little each step: a cheap stand-in for light
 * bouncing round the rooms. A room with no window (the bathroom) only gets what makes it
 * round through its door. The result is a small texture over the plan that interior materials
 * sample for their ambient light (see patchInterior).
 */

const CELL = 0.2 // m
/** How far light spreads before fading to about a third (m). Long: in a white-walled
 * apartment daylight bounces a long way, and the doorways are what really cut it down. */
const REACH = 7
const ALPHA = 1 - (CELL / REACH) ** 2
const ITERATIONS = 1600

interface Grid {
  nx: number
  nz: number
  x0: number
  z0: number
}

const MAX_WINDOWS = 8

/** Shared by every patched material: updating these relights the whole interior. */
export const fillUniforms = {
  uFillMap: { value: null as THREE.Texture | null },
  /** x0, z0, 1/width, 1/depth of the grid in world meters. */
  uFillXform: { value: new THREE.Vector4() },
  uSkyFill: { value: new THREE.Color(0, 0, 0) },
  uLampFill: { value: new THREE.Color(0, 0, 0) },
  uFillOn: { value: 0 },
  /** Scales the environment map's light (reflections and its soft fill) on interior surfaces. */
  uInteriorEnv: { value: 1 },
  /** The windows and glass doors in the outside walls, for letting the sun in only through
   * them: A = wall start (x, z) and along-wall direction (x, z); B = from, to, bottom, top
   * along that wall; C = inward normal (x, z), the bottom of any blind over it and how much sun
   * gets through above that. */
  uWinA: { value: Array.from({ length: MAX_WINDOWS }, () => new THREE.Vector4()) },
  uWinB: { value: Array.from({ length: MAX_WINDOWS }, () => new THREE.Vector4()) },
  uWinC: { value: Array.from({ length: MAX_WINDOWS }, () => new THREE.Vector4()) },
  uWinCount: { value: 0 },
}

/** Environment-map strength on interior surfaces: low indoors, where the sky's light only
 * arrives through the windows; full in the dollhouse view. Done in the shader because the
 * scene-wide environment intensity overrides the per-material setting. */
export function setInteriorEnv(intensity: number) {
  fillUniforms.uInteriorEnv.value = intensity
}

/** Makes a standard material take its ambient light from the fill field. */
/**
 * Indoors, sunlight only arrives through the glass: a point inside gets the sun only if the
 * line from it towards the sun passes through a window or glass door. The shadow map should
 * do this anyway, but low sun grazing past thin parts (cabinet edges, wall joints) could leak
 * through; this rules it out. Points outside the window walls (the balcony) are left to the
 * shadows.
 */
const SUN_MASK = `
float sunThroughWindows(vec3 p, vec3 toSun) {
  if (uWinCount == 0) return 1.0;
  bool inside = false;
  for (int i = 0; i < MAX_WINDOWS; i++) {
    if (i >= uWinCount) break;
    vec2 o = uWinA[i].xy;
    vec2 u = uWinA[i].zw;
    vec2 n = uWinC[i].xy;
    float d = dot(p.xz - o, n);
    if (d < -0.02) continue; // outside this wall
    inside = true;
    float facing = -dot(toSun.xz, n);
    if (facing <= 1e-4) continue; // the sun is on the inside of this wall
    vec3 h = p + toSun * (d / facing);
    float a = dot(h.xz - o, u);
    vec4 b = uWinB[i];
    if (a > b.x - 0.03 && a < b.y + 0.03 && h.y > b.z - 0.03 && h.y < b.w + 0.03) return h.y > uWinC[i].z ? uWinC[i].w : 1.0;
  }
  return inside ? 0.0 : 1.0;
}
`

export function patchInterior(mat: THREE.MeshStandardMaterial) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, fillUniforms)
    sh.vertexShader =
      'varying vec3 vFillPos;\n' +
      sh.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\n  vFillPos = (modelMatrix * vec4(transformed, 1.0)).xyz;',
      )
    sh.fragmentShader =
      '#define MAX_WINDOWS ' + MAX_WINDOWS + '\nuniform vec4 uWinA[MAX_WINDOWS];\nuniform vec4 uWinB[MAX_WINDOWS];\nuniform vec4 uWinC[MAX_WINDOWS];\nuniform int uWinCount;\n' + SUN_MASK + 'varying vec3 vFillPos;\nuniform sampler2D uFillMap;\nuniform vec4 uFillXform;\nuniform vec3 uSkyFill;\nuniform vec3 uLampFill;\nuniform float uFillOn;\nuniform float uInteriorEnv;\n' +
      sh.fragmentShader
        .replace(
          '#include <lights_fragment_begin>',
          THREE.ShaderChunk.lights_fragment_begin.replace(
            'getDirectionalLightInfo( directionalLight, directLight );',
            'getDirectionalLightInfo( directionalLight, directLight );\n\t\tif (uFillOn > 0.5) directLight.color *= sunThroughWindows(vFillPos, inverseTransformDirection(directLight.direction, viewMatrix));',
          ),
        )
        .replace(
          '#include <lights_fragment_maps>',
          `// The light reaching this spot indoors: sampled a little in front of the surface, so
  // each face of a wall takes the light of the room it faces rather than a mix of both sides.
  vec3 fillIrr = vec3(0.0);
  if (uFillOn > 0.5) {
    vec3 fillN = inverseTransformDirection(normal, viewMatrix);
    vec2 fillAt = vFillPos.xz + fillN.xz * 0.3;
    vec2 fill = texture2D(uFillMap, (fillAt - uFillXform.xy) * uFillXform.zw).rg;
    // Square root eases the falloff, so rooms far from a window are dim but still readable
    // (more bounce than a flat floor grid captures, and eyes adjust).
    fillIrr = uSkyFill * sqrt(max(fill.r, 0.0)) + uLampFill * fill.g;
  }
#include <lights_fragment_maps>
  #ifdef USE_ENVMAP
    // Indoors the environment map's soft light is replaced by the fill (it comes from a couple
    // of fixed panels, so it lit walls facing one way more than the rest), and its reflections
    // are only as bright as the room: a glossy door in a dark room stays dark.
    if (uFillOn > 0.5) {
      iblIrradiance = vec3(0.0);
      radiance *= uInteriorEnv * min(1.0, dot(fillIrr, vec3(0.3333)));
    }
  #endif`,
        )
        .replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
  reflectedLight.indirectDiffuse += fillIrr * BRDF_Lambert(material.diffuseColor);`,
        )  }
  mat.customProgramCacheKey = () => 'interior-fill'
}

function inwardNormal(w: ResolvedWall, model: ResolvedModel): [number, number] {
  const dx = w.end[0] - w.start[0]
  const dz = w.end[1] - w.start[1]
  const len = Math.hypot(dx, dz)
  let n: [number, number] = [-dz / len, dx / len]
  const b = model.bounds
  const mx = (w.start[0] + w.end[0]) / 2
  const mz = (w.start[1] + w.end[1]) / 2
  if (n[0] * ((b.minX + b.maxX) / 2 - mx) + n[1] * ((b.minY + b.maxY) / 2 - mz) < 0) n = [-n[0], -n[1]]
  return n
}

/** The blind hanging over an opening (if any): its pose, the share of the glass it covers and
 * the height (m) of its bottom edge. */
function blindOver(model: ResolvedModel, w: ResolvedWall, o: ResolvedOpening) {
  const len = Math.hypot(w.end[0] - w.start[0], w.end[1] - w.start[1])
  const ux = (w.end[0] - w.start[0]) / len
  const uz = (w.end[1] - w.start[1]) / len
  for (const f of model.fixtures) {
    if (f.kind !== 'blinds') continue
    const cx = (f.rect[0] + f.rect[2]) / 2 - w.start[0]
    const cz = (f.rect[1] + f.rect[3]) / 2 - w.start[1]
    const u = cx * ux + cz * uz
    const v = Math.abs(-cx * uz + cz * ux)
    if (u < o.from || u > o.to || v > w.thickness / 2 + 0.4) continue
    const pose = blindPose(f.id, initialBlind(f.options.lowered))
    const top = f.z[1] - BLIND_RAIL
    const bottom = top - (top - f.z[0]) * pose.lowered
    const covered = Math.max(0, Math.min(1, (o.top - Math.max(bottom, o.bottom)) / (o.top - o.bottom)))
    return { pose, covered, bottom }
  }
  return null
}

/** Solves the fill field: R = daylight from the windows, G = lamp light (all lamps on). */
function solve(model: ResolvedModel, g: Grid): Float32Array {
  const { nx, nz, x0, z0 } = g
  const N = nx * nz
  const blocked = new Uint8Array(N)
  const skySrc = new Float32Array(N)
  const lampSrc = new Float32Array(N)
  const cellOf = (x: number, z: number) => {
    const i = Math.floor((x - x0) / CELL)
    const k = Math.floor((z - z0) / CELL)
    return i < 0 || k < 0 || i >= nx || k >= nz ? -1 : k * nx + i
  }

  // Outside the footprint (its bounding box) is blocked.
  const b = model.bounds
  for (let k = 0; k < nz; k++)
    for (let i = 0; i < nx; i++) {
      const x = x0 + (i + 0.5) * CELL
      const z = z0 + (k + 0.5) * CELL
      if (x < b.minX || x > b.maxX || z < b.minY || z > b.maxY) blocked[k * nx + i] = 1
    }

  // Walls block, at least a cell thick so nothing slips through diagonally; open doorways don't.
  for (const w of model.walls) {
    const dx = w.end[0] - w.start[0]
    const dz = w.end[1] - w.start[1]
    const len = Math.hypot(dx, dz)
    const ux = dx / len
    const uz = dz / len
    const half = w.thickness / 2 + CELL * 0.75
    const passable = w.openings.filter(
      (o) => !w.exterior && (o.type === 'opening' || (o.type === 'door' && doorIsOpen(o))),
    )
    for (let k = 0; k < nz; k++)
      for (let i = 0; i < nx; i++) {
        const px = x0 + (i + 0.5) * CELL - w.start[0]
        const pz = z0 + (k + 0.5) * CELL - w.start[1]
        const u = px * ux + pz * uz
        const v = Math.abs(-px * uz + pz * ux)
        if (u < -half || u > len + half || v > half) continue
        if (passable.some((o) => u > o.from + CELL * 0.5 && u < o.to - CELL * 0.5)) continue
        blocked[k * nx + i] = 1
      }

    // Windows and glass doors in the outside walls let the daylight in, in proportion to
    // how tall the glass is.
    if (!w.exterior) continue
    const [nxw, nzw] = inwardNormal(w, model)
    for (const o of w.openings) {
      if (o.type !== 'window' && o.type !== 'slidingDoor') continue
      // A blind lets through only part of the light on the part of the glass it covers.
      const blind = blindOver(model, w, o)
      const strength = ((o.top - o.bottom) / 2) * (blind ? 1 - blind.covered * (1 - blind.pose.transmit) : 1)
      for (let u = o.from + CELL / 2; u < o.to; u += CELL / 2) {
        const off = w.thickness / 2 + CELL * 1.5
        const c = cellOf(w.start[0] + ux * u + nxw * off, w.start[1] + uz * u + nzw * off)
        if (c >= 0) skySrc[c] += strength
      }
    }
  }

  // Lamps: the cans, the fan's light and the bar over the mirror.
  for (const f of model.fixtures) {
    if (f.kind !== 'can-light' && f.kind !== 'ceiling-fan' && f.kind !== 'vanity-light') continue
    const [x1, y1, x2, y2] = f.rect
    let cx = (x1 + x2) / 2
    let cz = (y1 + y2) / 2
    if (f.kind === 'vanity-light') {
      cx += f.front[0] * 0.3
      cz += f.front[1] * 0.3
    }
    const c = cellOf(cx, cz)
    if (c >= 0 && !blocked[c]) lampSrc[c] += f.kind === 'ceiling-fan' ? 1.4 : f.kind === 'vanity-light' ? 1.2 : 1
  }

  const relax = (src: Float32Array) => {
    const v = new Float32Array(src)
    for (let it = 0; it < ITERATIONS; it++) {
      for (let k = 0; k < nz; k++)
        for (let i = 0; i < nx; i++) {
          const c = k * nx + i
          if (blocked[c]) continue
          // Average over the open neighbours: walls reflect rather than soak up the light.
          let sum = 0
          let cnt = 0
          if (i > 0 && !blocked[c - 1]) { sum += v[c - 1]; cnt++ }
          if (i < nx - 1 && !blocked[c + 1]) { sum += v[c + 1]; cnt++ }
          if (k > 0 && !blocked[c - nx]) { sum += v[c - nx]; cnt++ }
          if (k < nz - 1 && !blocked[c + nx]) { sum += v[c + nx]; cnt++ }
          v[c] = src[c] + (cnt ? (ALPHA * sum) / cnt : 0)
        }
    }
    return v
  }
  const sky = relax(skySrc)
  const lamp = relax(lampSrc)

  // Normalise: daylight 1 a couple of meters in from the middle of the window wall,
  // lamp light 1 around a typical can.
  const ref = (field: Float32Array, x: number, z: number) => {
    const c = cellOf(x, z)
    return c >= 0 && field[c] > 0 ? field[c] : 1
  }
  const s = model.surroundings
  const skyRef = s
    ? ref(sky, s.centre[0] - s.outward[0] * 2.3, s.centre[1] - s.outward[1] * 2.3)
    : Math.max(...sky)
  const can = model.fixtures.find((f) => f.kind === 'can-light')
  const lampRef = can ? ref(lamp, (can.rect[0] + can.rect[2]) / 2, (can.rect[1] + can.rect[3]) / 2) * 0.6 : 1

  // Blocked cells (inside walls) take the average of their open neighbours, so texture
  // filtering doesn't darken the edges of the floor, walls and ceiling.
  const out = new Float32Array(N * 4)
  for (let k = 0; k < nz; k++)
    for (let i = 0; i < nx; i++) {
      const c = k * nx + i
      let r = sky[c] / skyRef
      let gg = lamp[c] / lampRef
      if (blocked[c]) {
        let sr = 0
        let sg = 0
        let cnt = 0
        for (let dk = -2; dk <= 2; dk++)
          for (let di = -2; di <= 2; di++) {
            const ii = i + di
            const kk = k + dk
            if (ii < 0 || kk < 0 || ii >= nx || kk >= nz) continue
            const cc = kk * nx + ii
            if (blocked[cc]) continue
            sr += sky[cc]
            sg += lamp[cc]
            cnt++
          }
        r = cnt ? sr / cnt / skyRef : 0
        gg = cnt ? sg / cnt / lampRef : 0
      }
      // Capped so the strip right by the glass doesn't wash out.
      out[c * 4] = Math.min(r, 1.6)
      out[c * 4 + 1] = Math.min(gg, 2)
    }
  return out
}

/** Keeps the fill field up to date with the model and the doors. */
/** The windows (and their blinds) the sun may come in through; see SUN_MASK. */
function updateWindows(model: ResolvedModel) {
  let count = 0
  for (const w of model.walls) {
    if (!w.exterior) continue
    const len = Math.hypot(w.end[0] - w.start[0], w.end[1] - w.start[1])
    const ux = (w.end[0] - w.start[0]) / len
    const uz = (w.end[1] - w.start[1]) / len
    const [nxw, nzw] = inwardNormal(w, model)
    for (const o of w.openings) {
      if ((o.type !== 'window' && o.type !== 'slidingDoor') || count >= MAX_WINDOWS) continue
      const blind = blindOver(model, w, o)
      fillUniforms.uWinA.value[count].set(w.start[0], w.start[1], ux, uz)
      fillUniforms.uWinB.value[count].set(o.from, o.to, o.bottom, o.top)
      // Open slats are left to their own shadows; shut ones stop nearly all of it.
      fillUniforms.uWinC.value[count].set(nxw, nzw, blind ? blind.bottom : 99, blind && blind.pose.transmit < 0.3 ? 0.04 : 1)
      count++
    }
  }
  fillUniforms.uWinCount.value = count
}

export function useInteriorFill(model: ResolvedModel) {
  const { grid, tex } = useMemo(() => {
    const b = model.bounds
    const pad = 0.6
    const grid: Grid = {
      x0: b.minX - pad,
      z0: b.minY - pad,
      nx: Math.ceil((b.maxX - b.minX + pad * 2) / CELL),
      nz: Math.ceil((b.maxY - b.minY + pad * 2) / CELL),
    }
    const tex = new THREE.DataTexture(new Uint16Array(grid.nx * grid.nz * 4), grid.nx, grid.nz, THREE.RGBAFormat, THREE.HalfFloatType)
    tex.magFilter = THREE.LinearFilter
    tex.minFilter = THREE.LinearFilter
    return { grid, tex }
  }, [model])

  useEffect(() => {
    const update = () => {
      updateWindows(model)
      const data = solve(model, grid)
      const half = tex.image.data as Uint16Array
      for (let i = 0; i < data.length; i++) half[i] = THREE.DataUtils.toHalfFloat(data[i])
      tex.needsUpdate = true
    }
    update()
    fillUniforms.uFillMap.value = tex
    fillUniforms.uFillXform.value.set(grid.x0, grid.z0, 1 / (grid.nx * CELL), 1 / (grid.nz * CELL))
    const off = onDoorsChange(update)
    return () => {
      off()
      tex.dispose()
    }
  }, [model, grid, tex])
}
