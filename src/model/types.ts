/**
 * Apartment model as authored (JSON on disk). Plan coordinates: x right, y down the plan,
 * in the model's `units`. See SPEC.md.
 */
export type Vec2 = [number, number]

export type Units = 'ft' | 'm'

export type OpeningType = 'door' | 'window' | 'slidingDoor' | 'opening'

export interface MaterialDef {
  color: string
  roughness?: number
  metalness?: number
  /** Procedural surface pattern tinted by `color` (see src/scene/textures.ts). */
  pattern?: string
  /** Self-lit glow, e.g. a light fixture's diffuser. */
  emissive?: string
  emissiveIntensity?: number
  /**
   * Scanned PBR texture set (e.g. from Poly Haven) in public/<dir>, with files named
   * diff.jpg, nor_gl.jpg and rough.jpg. Only the maps listed are loaded; `color` tints diff.
   */
  textures?: {
    dir: string
    maps: Array<'diff' | 'nor_gl' | 'rough'>
    /** Real-world width of one tile of the texture, in model units. */
    size: number
    /** Degrees; rotates the texture on the surface (e.g. to run planks the other way). */
    rotation?: number
    normalScale?: number
  }
}

export interface WallDef {
  id: string
  start: Vec2
  end: Vec2
  thickness?: number
  height?: number
  material?: string
}

export interface OpeningDef {
  id: string
  type: OpeningType
  wallId: string
  /** Distance along the wall from its start to the near edge of the opening. */
  offset: number
  width: number
  /** Height of the opening itself (top = sillHeight + height). */
  height?: number
  sillHeight?: number
  /** Exterior railing across the opening (e.g. a Juliet balcony). */
  railing?: boolean
  /** Doors: which end of the opening (along the wall) the hinges are on. Default "start". */
  hinge?: 'start' | 'end'
  /** Doors: plan direction the door swings towards, e.g. "+x" (before mirroring). */
  opensToward?: '+x' | '-x' | '+y' | '-y'
  /** Doors: shown open (walkable) or closed (solid). Default "open". */
  state?: 'open' | 'closed'
}

export type Direction = '+x' | '-x' | '+y' | '-y'

export interface FixtureDef {
  id: string
  /** Plan-space rectangle [x1, y1, x2, y2]. */
  rect: [number, number, number, number]
  /** Bottom and top heights. */
  z: [number, number]
  material: string
  /**
   * A modelled fixture (see src/scene/fixtureModels.ts): "base-cabinets", "range", "fridge",
   * "vanity", "toilet", "tub", … Without a kind the fixture is a plain box.
   */
  kind?: string
  /** Which way the fixture's front faces, in plan directions (before mirroring). */
  front?: Direction
  /**
   * Cabinet runs: the fronts in plan order (increasing x for fixtures facing ±y, increasing y
   * for ±x), widths in model units. They are laid out left to right as you face the fixture.
   */
  segments?: Array<{ width: number; type: string }>
  /**
   * Kind-specific settings, e.g. { "top": "quartz", "surround": 7 }. Numbers are lengths in
   * model units, except fractions ("lowered" for blinds, 0–1).
   */
  options?: Record<string, string | number | boolean>
  /** Blocks walking (default true). Shelves, vents and switches set this false. */
  solid?: boolean
}

export interface ApartmentModel {
  version: 1
  name: string
  units: Units
  ceilingHeight: number
  /** The real unit is a mirror image (left/right) of the floor plan drawing. */
  mirror?: boolean
  defaults: {
    wallThickness: number
    doorHeight: number
    wallMaterial: string
    floorMaterial: string
    ceilingMaterial: string
    /** Baseboards and door/window casings. */
    trimMaterial?: string
    doorMaterial?: string
    windowFrameMaterial?: string
    hardwareMaterial?: string
  }
  source?: {
    floorPlanImage: string
    imageSizePx: Vec2
    pixelsPerUnit: number
    originPx: Vec2
  }
  footprint: Vec2[]
  walls: WallDef[]
  openings: OpeningDef[]
  fixtures: FixtureDef[]
  materials: Record<string, MaterialDef>
  /** Where walking starts. facing: degrees clockwise from plan-up. */
  spawn?: { position: Vec2; facing: number }
  /** What is outside the windows: a modelled scene placed beyond `wallId`. */
  surroundings?: {
    wallId: string
    /** Which floor the unit is on (1 = ground floor), and the building's height in storeys. */
    floor: number
    storeys: number
    /** Floor-to-floor height, in model units. */
    storeyHeight: number
  }
}

/** Model after loading: meters, mirroring applied, defaults filled in. */
export interface ResolvedOpening {
  id: string
  type: OpeningType
  /** Along-wall start and end (m), measured from the wall start. */
  from: number
  to: number
  bottom: number
  top: number
  railing: boolean
  hinge: 'start' | 'end'
  /** Wall-local side the door swings towards: +1 = the wall's left normal (-dy, dx). */
  swingSide: 1 | -1
  state: 'open' | 'closed'
}

export interface ResolvedWall {
  id: string
  start: Vec2
  end: Vec2
  thickness: number
  height: number
  material: string
  exterior: boolean
  openings: ResolvedOpening[]
}

export interface ResolvedFixture {
  id: string
  rect: [number, number, number, number]
  z: [number, number]
  material: string
  kind?: string
  /** Unit vector the front faces, in plan space (x, y), mirroring applied. */
  front: Vec2
  /** Segment widths in meters, scaled to fill the fixture's width exactly. */
  segments: Array<{ width: number; type: string }>
  options: Record<string, string | number | boolean>
  solid: boolean
}

export interface ResolvedModel {
  name: string
  ceilingHeight: number
  footprint: Vec2[]
  bounds: { minX: number; minY: number; maxX: number; maxY: number }
  walls: ResolvedWall[]
  fixtures: ResolvedFixture[]
  materials: Record<string, MaterialDef>
  floorMaterial: string
  ceilingMaterial: string
  trimMaterials: { trim: string; door: string; windowFrame: string; hardware: string }
  surroundings?: {
    /** Midpoint of the window wall's outer face and its unit normal pointing outside (plan, m). */
    centre: Vec2
    outward: Vec2
    /** Length of the window wall (m). */
    wallLength: number
    floor: number
    storeys: number
    storeyHeight: number
  }
  underlay?: {
    url: string
    /** Plane size in meters and the plan-space position of the image's top-left corner. */
    width: number
    height: number
    topLeft: Vec2
    mirrored: boolean
  }
  spawn: { position: Vec2; facing: number }
}
