import type { Params } from './builders'

/**
 * The shape options each furniture builder understands, described so that the photo / link
 * importer can tell Claude what it may set, and so its answer can be checked before use.
 * Lengths are meters (the builders' units); sizes of whole pieces are inches elsewhere.
 */
export type ParamSpec =
  | { kind: 'enum'; values: string[]; desc: string }
  | { kind: 'number'; min: number; max: number; integer?: boolean; desc: string }
  | { kind: 'bool'; desc: string }

export type ParamSpecs = Record<string, ParamSpec>

const e = (values: string[], desc: string): ParamSpec => ({ kind: 'enum', values, desc })
const n = (min: number, max: number, desc: string, integer = false): ParamSpec => ({ kind: 'number', min, max, desc, integer })
const b = (desc: string): ParamSpec => ({ kind: 'bool', desc })

const LEGS = ['tapered', 'splay', 'block', 'metal', 'bun']

export const SEATING: ParamSpecs = {
  arm: e(['track', 'round', 'rolled', 'none'], 'arm shape: track = square/boxy, round = thick rounded, rolled = scroll/English arm, none = armless'),
  armW: n(0.04, 0.3, 'arm width, meters'),
  armH: n(0.4, 0.9, 'arm top height from the floor, meters'),
  legs: e([...LEGS, 'skirt'], 'legs: tapered round wood, splay = angled mid-century, block = short square, metal = thin square metal, bun = round turned feet, skirt = no visible legs (base to floor)'),
  legH: n(0.02, 0.25, 'visible leg height, meters'),
  seatH: n(0.33, 0.55, 'seat top height, meters'),
  cushions: n(1, 4, 'number of seat cushions', true),
  tufted: b('button tufting on the back (back becomes one tight panel instead of loose cushions)'),
  wings: b('wingback side panels at the top of the back (chairs)'),
  chaise: e(['none', 'left', 'right'], 'chaise extension and which side as you face the front'),
  mainD: n(0.8, 1.1, 'depth of the main seat section when there is a chaise, meters'),
  chaiseW: n(0.6, 1.1, 'chaise width, meters'),
}

export const BED: ParamSpecs = {
  headboard: e(['panel', 'upholstered', 'wingback', 'tufted', 'channel', 'slat', 'metal'], 'headboard: panel = flat wood, upholstered = padded with rounded top, wingback = padded with side wings, tufted = buttoned, channel = vertical padded channels, slat = wood frame with vertical slats, metal = metal rails and spindles'),
  base: e(['platform', 'legs', 'metal'], 'base: platform = solid low base, legs = rail on tapered legs, metal = thin metal frame'),
  frameTop: n(0.15, 0.45, 'height of the top of the frame (where the mattress sits), meters'),
  foot: n(0, 1.1, 'footboard height, meters (0 = no footboard)'),
  tufted: b('button tufting on an upholstered headboard'),
}

export const CASEGOOD: ParamSpecs = {
  layout: e(['drawers', 'drawer-open', 'tv', 'doors', 'slat-doors'], 'front: drawers = grid of drawers, drawer-open = one drawer above an open shelf, tv = doors at both ends with open shelves in the middle, doors = plain doors, slat-doors = doors with vertical fluting/slats'),
  rows: n(1, 6, 'drawer rows (layout drawers)', true),
  cols: n(1, 4, 'drawer columns (layout drawers)', true),
  doors: n(1, 4, 'number of doors (layouts doors / slat-doors)', true),
  legs: e(['plinth', ...LEGS], 'legs: plinth = recessed base to the floor, otherwise leg style'),
  legH: n(0.05, 0.25, 'leg height, meters'),
  pull: e(['bar', 'knob', 'groove', 'none'], 'hardware: bar pulls, round knobs, finger grooves, or none (push-to-open)'),
}

export const TABLE: ParamSpecs = {
  shape: e(['rect', 'round', 'oval'], 'top shape'),
  legs: e(['tapered4', 'splay4', 'hairpin', 'waterfall', 'trestle', 'pedestal', 'tulip', 'drum', 'tripod', 'metalframe'], 'base: tapered4 = four tapered legs, splay4 = four angled legs, hairpin = metal hairpin legs, waterfall = top continues down the sides, trestle = farmhouse trestle, pedestal = central column on a disc, tulip = flared central stem, drum = solid cylinder/box base, tripod = three angled legs, metalframe = square metal frame legs'),
  topT: n(0.02, 0.08, 'top thickness, meters'),
  shelf: b('lower shelf near the floor'),
  drawer: b('a drawer under the top (desks)'),
  apron: b('apron rail under the top between the legs'),
}

export const CHAIR: ParamSpecs = {
  back: e(['solid', 'upholstered', 'spindle', 'ladder', 'cafe', 'shell', 'none'], 'back: solid = single wood panel, upholstered = padded, spindle = Windsor spindles, ladder = horizontal rungs, cafe = bent metal hoop, shell = molded one-piece shell, none = backless (stools, benches)'),
  legs: e(LEGS.slice(0, 4), 'leg style'),
  base: e(['legs', 'star'], 'star = five-star office base on casters'),
  seatH: n(0.4, 0.8, 'seat height, meters (counter stools about 0.65, bar stools 0.75; they get a footrest)'),
  round: b('round seat'),
}

export const RUG: ParamSpecs = {
  pattern: e(['solid', 'border', 'double', 'stripes', 'diamond', 'grid', 'checker', 'medallion'], 'pattern (main colour = field, accent = border/pattern): grid = windowpane lines, checker = checkerboard, medallion = traditional/Persian with border, centre medallion and corners'),
  round: b('round rug'),
}

export const SHELF: ParamSpecs = {
  kind: e(['classic', 'ladder', 'cube'], 'classic = closed sides with shelves, ladder = leaning ladder shelf, cube = grid of cubbies'),
  shelves: n(2, 8, 'number of shelves', true),
  books: b('show books on the shelves'),
}

export const LAMP: ParamSpecs = {
  kind: e(['stick', 'arc', 'tripod'], 'stick = pole with drum shade, arc = arching arm with dome shade, tripod = three legs with shade'),
}

export const TABLE_LAMP: ParamSpecs = {
  kind: e(['gourd', 'stick', 'mushroom', 'globe'], 'gourd = round ceramic body with drum shade, stick = slim stem with tapered shade, mushroom = column under a dome, globe = glass ball on a base'),
}

export const TV: ParamSpecs = {
  kind: e(['feet', 'pedestal', 'wall'], 'feet = two slim feet near the ends, pedestal = central stand, wall = hung on the wall (the height is to the top of the screen)'),
}

export const PLANT: ParamSpecs = {
  kind: e(['bush', 'snake', 'fiddle', 'olive', 'monstera', 'palm', 'cactus', 'pothos', 'succulent'], 'bush = round leafy, snake = upright blades, fiddle = fiddle-leaf fig tree, olive = small olive tree, monstera = big split leaves, palm = canes with arching fronds, cactus = columnar cactus with arms, pothos = trailing vines over the pot rim, succulent = rosettes in a shallow bowl'),
  potH: n(0.1, 0.5, 'pot height, meters'),
}

/** Keeps the settings that are allowed and in range, converted to the builder's types. */
export function cleanParams(specs: ParamSpecs, raw: { key: string; value: string }[]): Params {
  const out: Params = {}
  for (const { key, value } of raw) {
    const spec = specs[key]
    if (!spec) continue
    const v = String(value).trim()
    if (spec.kind === 'enum') {
      if (spec.values.includes(v)) out[key] = key === 'chaise' && v === 'none' ? '' : v
    } else if (spec.kind === 'bool') {
      if (/^(true|yes|1)$/i.test(v)) out[key] = true
      else if (/^(false|no|0)$/i.test(v)) out[key] = false
    } else {
      const x = Number(v)
      if (Number.isFinite(x)) out[key] = Math.min(spec.max, Math.max(spec.min, spec.integer ? Math.round(x) : x))
    }
  }
  return out
}
