import type { ApartmentModel, OpeningDef, ResolvedModel, ResolvedWall, Vec2, Direction, FixtureDef } from './types'

const TO_METERS = { ft: 0.3048, m: 1 } as const

export async function loadApartment(url: string): Promise<ResolvedModel> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Could not load ${url}: ${res.status}`)
  const model = (await res.json()) as ApartmentModel
  return resolveModel(model)
}

/** Converts an authored model to meters, applies mirroring and fills in defaults. */
export function resolveModel(model: ApartmentModel): ResolvedModel {
  const k = TO_METERS[model.units]
  if (!k) throw new Error(`Unknown units "${model.units}"`)

  const xs = model.footprint.map((p) => p[0])
  const ys = model.footprint.map((p) => p[1])
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)

  // Mirror left/right about the footprint's vertical centre line, then scale to meters.
  const mx = (x: number) => (model.mirror ? minX + maxX - x : x)
  const pt = ([x, y]: Vec2): Vec2 => [mx(x) * k, y * k]

  const ceiling = model.ceilingHeight * k
  const d = model.defaults
  const footprint = model.footprint.map(pt)

  const walls: ResolvedWall[] = model.walls.map((w) => {
    const length = Math.hypot(w.end[0] - w.start[0], w.end[1] - w.start[1])
    // The wall's left normal (-dy, dx) after mirroring; door swing sides are relative to it.
    const [sx, sy] = pt(w.start)
    const [ex, ey] = pt(w.end)
    const leftNormal: Vec2 = [-(ey - sy), ex - sx]
    const openings = model.openings
      .filter((o) => o.wallId === w.id)
      .map((o) => {
        const sill = o.type === 'window' ? (o.sillHeight ?? 2.5) : (o.sillHeight ?? 0)
        const height = o.height ?? d.doorHeight
        if (o.offset < 0 || o.offset + o.width > length + 1e-6) {
          console.warn(`Opening ${o.id} does not fit on wall ${w.id}`)
        }
        return {
          id: o.id,
          type: o.type,
          from: o.offset * k,
          to: (o.offset + o.width) * k,
          bottom: sill * k,
          top: Math.min(sill + height, model.ceilingHeight) * k,
          railing: !!o.railing,
          hinge: o.hinge ?? 'start',
          swingSide: swingSide(o.opensToward, leftNormal, !!model.mirror),
          // Doors and passages start open; glass sliders start shut.
          state: o.state ?? (o.type === 'slidingDoor' ? 'closed' : 'open'),
        }
      })
      .sort((a, b) => a.from - b.from)

    return {
      id: w.id,
      start: pt(w.start),
      end: pt(w.end),
      thickness: (w.thickness ?? d.wallThickness) * k,
      height: (w.height ?? model.ceilingHeight) * k,
      material: w.material ?? d.wallMaterial,
      exterior: isOnFootprintEdge(w.start, w.end, model.footprint),
      openings,
    }
  })

  const fixtures = model.fixtures.map((f) => {
    const [x1, y1, x2, y2] = f.rect
    const a = pt([x1, y1])
    const b = pt([x2, y2])
    return {
      id: f.id,
      rect: [
        Math.min(a[0], b[0]),
        Math.min(a[1], b[1]),
        Math.max(a[0], b[0]),
        Math.max(a[1], b[1]),
      ] as [number, number, number, number],
      z: [f.z[0] * k, f.z[1] * k] as [number, number],
      material: f.material,
      kind: f.kind,
      front: frontVector(f.front ?? '+y', !!model.mirror),
      segments: scaleSegments(f, k, !!model.mirror),
      // Numeric options are lengths in model units, except fractions like `lowered`.
      options: Object.fromEntries(
        Object.entries(f.options ?? {}).map(([key, v]) => [key, typeof v === 'number' && !UNITLESS_OPTIONS.has(key) ? v * k : v]),
      ),
      solid: f.solid ?? true,
    }
  })

  let underlay: ResolvedModel['underlay']
  if (model.source) {
    const s = model.source
    const w = s.imageSizePx[0] / s.pixelsPerUnit
    const h = s.imageSizePx[1] / s.pixelsPerUnit
    // Plan-space position of the image's top-left corner (before mirroring).
    const left = -s.originPx[0] / s.pixelsPerUnit
    const top = -s.originPx[1] / s.pixelsPerUnit
    // When mirrored, the image's left edge maps to the far side.
    const leftEdge = model.mirror ? mx(left + w) : left
    underlay = {
      url: s.floorPlanImage,
      width: w * k,
      height: h * k,
      topLeft: [leftEdge * k, top * k],
      mirrored: !!model.mirror,
    }
  }

  // Texture sizes are authored in model units; geometry UVs are in meters.
  const materials = Object.fromEntries(
    Object.entries(model.materials).map(([id, m]) => [
      id,
      m.textures ? { ...m, textures: { ...m.textures, size: m.textures.size * k } } : m,
    ]),
  )

  let surroundings: ResolvedModel['surroundings']
  const ov = model.surroundings
  const viewWall = ov && walls.find((w) => w.id === ov.wallId)
  if (ov && !viewWall) console.warn(`surroundings: no wall "${ov.wallId}"`)
  if (ov && viewWall) {
    const [sx, sy] = viewWall.start
    const [ex, ey] = viewWall.end
    const len = Math.hypot(ex - sx, ey - sy)
    const centre: Vec2 = [(sx + ex) / 2, (sy + ey) / 2]
    let outward: Vec2 = [-(ey - sy) / len, (ex - sx) / len]
    const mid = [((minX + maxX) / 2) * k, ((Math.min(...ys) + Math.max(...ys)) / 2) * k]
    if (outward[0] * (centre[0] - mid[0]) + outward[1] * (centre[1] - mid[1]) < 0) {
      outward = [-outward[0], -outward[1]]
    }
    const half = viewWall.thickness / 2
    surroundings = {
      centre: [centre[0] + outward[0] * half, centre[1] + outward[1] * half],
      outward,
      wallLength: len,
      floor: ov.floor,
      storeys: ov.storeys,
      storeyHeight: ov.storeyHeight * k,
    }
  }

  const spawn = model.spawn ?? {
    position: [(minX + maxX) / 2, (Math.min(...ys) + Math.max(...ys)) / 2] as Vec2,
    facing: 0,
  }

  return {
    name: model.name,
    ceilingHeight: ceiling,
    footprint,
    bounds: {
      minX: minX * k,
      maxX: maxX * k,
      minY: Math.min(...ys) * k,
      maxY: Math.max(...ys) * k,
    },
    walls,
    fixtures,
    materials,
    floorMaterial: d.floorMaterial,
    ceilingMaterial: d.ceilingMaterial,
    trimMaterials: {
      trim: d.trimMaterial ?? 'trim-white',
      door: d.doorMaterial ?? 'door',
      windowFrame: d.windowFrameMaterial ?? 'window-frame',
      hardware: d.hardwareMaterial ?? 'hardware-black',
    },
    underlay,
    surroundings,
    spawn: { position: pt(spawn.position), facing: model.mirror ? -spawn.facing : spawn.facing },
  }
}

/** Which side of the wall (relative to its left normal) a door swings towards. */
function swingSide(
  toward: OpeningDef['opensToward'],
  leftNormal: Vec2,
  mirror: boolean,
): 1 | -1 {
  if (!toward) return 1
  const axis = toward[1] as 'x' | 'y'
  let sign = toward[0] === '+' ? 1 : -1
  if (axis === 'x' && mirror) sign = -sign
  const dot = axis === 'x' ? leftNormal[0] * sign : leftNormal[1] * sign
  return dot >= 0 ? 1 : -1
}

/** True when the wall lies along an edge of the footprint polygon. */
function isOnFootprintEdge(a: Vec2, b: Vec2, poly: Vec2[]): boolean {
  const eps = 1e-3
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]
    const q = poly[(i + 1) % poly.length]
    if (distToLine(a, p, q) < eps && distToLine(b, p, q) < eps) return true
  }
  return false
}

function distToLine(pt: Vec2, a: Vec2, b: Vec2): number {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const len = Math.hypot(dx, dy)
  if (len === 0) return Math.hypot(pt[0] - a[0], pt[1] - a[1])
  return Math.abs(dy * (pt[0] - a[0]) - dx * (pt[1] - a[1])) / len
}

function frontVector(d: Direction, mirror: boolean): Vec2 {
  const v: Vec2 = d === '+x' ? [1, 0] : d === '-x' ? [-1, 0] : d === '+y' ? [0, 1] : [0, -1]
  return mirror ? [-v[0], v[1]] : v
}

/**
 * Segment widths in meters, stretched to the fixture's real width. Segments are authored in
 * plan order (increasing x for fixtures facing ±y, increasing y for ±x); they are returned
 * left to right as you face the fixture, which mirroring and orientation can reverse.
 */
function scaleSegments(f: FixtureDef, k: number, mirror: boolean) {
  const segs = f.segments ?? []
  if (!segs.length) return []
  const [x1, y1, x2, y2] = f.rect
  const alongX = f.front === '+y' || f.front === '-y' || !f.front
  const width = Math.abs(alongX ? x2 - x1 : y2 - y1) * k
  const total = segs.reduce((t, sg) => t + sg.width, 0) * k
  const out = segs.map((sg) => ({ type: sg.type, width: (sg.width * k * width) / total }))
  // Your right as you face the fixture is (fy, -fx); compare it with the authored direction.
  const [fx, fy] = frontVector(f.front ?? '+y', mirror)
  const authored: Vec2 = alongX ? [mirror ? -1 : 1, 0] : [0, 1]
  return fy * authored[0] - fx * authored[1] > 0 ? out : out.reverse()
}

/** Fixture options that are counts or fractions, not lengths (lengths are converted to meters). */
const UNITLESS_OPTIONS = new Set(['lowered', 'shelves', 'count'])
