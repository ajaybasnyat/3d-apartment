import type { Kit } from '../scene/fixtureModels'
import { bed, bookshelf, casegood, chair, floorLamp, plant, rug, sofa, table, tableLamp, tv, type Params } from './builders'
import { BED, CASEGOOD, CHAIR, LAMP, PLANT, RUG, SEATING, SHELF, TABLE, TABLE_LAMP, TV, type ParamSpecs } from './paramSpecs'

/** How a colour slot looks: fabric is matte, wood and paint a little glossy, metal shiny. */
export type Finish = 'fabric' | 'wood' | 'paint' | 'metal'

export interface FurnitureStyle {
  id: string
  name: string
  /** Default width × depth × height, in inches. */
  size: [number, number, number]
  /** Default main and accent colours. */
  colors: [string, string]
  /** Overrides the type's finishes for this style. */
  finish?: [Finish, Finish]
  p: Params
  /** Stands on whatever table or console it's placed over (overrides the type's `surface`). */
  surface?: boolean
  /** Made by the importer from a photo or link (saved in this browser). */
  imported?: { source: string; thumbnail?: string; notes?: string }
}

export interface FurnitureType {
  id: string
  name: string
  category: 'Living' | 'Bedroom' | 'Dining & work' | 'Decor'
  /** What the two colours are called in the editor. */
  colorNames: [string, string]
  finish: [Finish, Finish]
  /** Flat on the floor (rugs): drawn just above it, no shadow. */
  flat?: boolean
  /** Lamps give light: 'table' lamps stand on whatever table, nightstand or dresser is under them. */
  light?: 'floor' | 'table'
  /** Its pieces stand on whatever table, nightstand, console or counter they're placed over. */
  surface?: boolean
  build: (k: Kit, w: number, d: number, h: number, p: Params) => void
  /** The shape options its builder takes (for the importer). */
  params: ParamSpecs
  styles: FurnitureStyle[]
}

const WOOD: [Finish, Finish] = ['wood', 'wood']

export const CATALOG: FurnitureType[] = [
  // ——— Living ———
  {
    id: 'sofa',
    name: 'Sofa',
    category: 'Living',
    colorNames: ['Upholstery', 'Legs'],
    finish: ['fabric', 'wood'],
    build: sofa,
    params: SEATING,
    styles: [
      { id: 'modern', name: 'Modern track arm', size: [84, 36, 31], colors: ['#cfc6b8', '#2b2b2b'], finish: ['fabric', 'metal'], p: { arm: 'track', armW: 0.14, legs: 'metal', legH: 0.1, cushions: 3 } },
      { id: 'midcentury', name: 'Mid-century', size: [80, 34, 32], colors: ['#4f6a5a', '#8a5a3b'], p: { arm: 'track', armW: 0.09, armH: 0.6, legs: 'splay', legH: 0.17, cushions: 2, tufted: true } },
      { id: 'rolled', name: 'Classic rolled arm', size: [88, 38, 34], colors: ['#e8e2d6', '#5e3d28'], p: { arm: 'rolled', armW: 0.2, legs: 'bun', legH: 0.08, cushions: 3 } },
      { id: 'chesterfield', name: 'Chesterfield', size: [84, 38, 30], colors: ['#7a4b3a', '#3a2a20'], finish: ['wood', 'wood'], p: { arm: 'rolled', armW: 0.2, armH: 0.76, legs: 'bun', legH: 0.06, cushions: 3, tufted: true } },
      { id: 'lounge', name: 'Low lounge', size: [92, 40, 27], colors: ['#9c9a94', '#3a2a20'], p: { arm: 'round', armW: 0.24, legs: 'skirt', seatH: 0.38, cushions: 2 } },
      { id: 'sectional', name: 'Sectional with chaise', size: [110, 64, 32], colors: ['#9c9a94', '#2b2b2b'], p: { arm: 'track', armW: 0.14, legs: 'block', legH: 0.08, cushions: 3, chaise: 'right', mainD: 0.95, chaiseW: 0.85 } },
      { id: 'tuxedo', name: 'Tuxedo', size: [84, 36, 30], colors: ['#3c4a5c', '#2a2a2a'], p: { arm: 'track', armW: 0.16, armH: 0.76, legs: 'block', legH: 0.05, cushions: 2 } },
      { id: 'danish', name: 'Bench-seat Danish', size: [78, 33, 31], colors: ['#c9b79c', '#8a5a3b'], p: { arm: 'track', armW: 0.07, armH: 0.58, legs: 'tapered', legH: 0.18, cushions: 1 } },
      { id: 'cloud', name: 'Deep modular', size: [104, 42, 29], colors: ['#ece6db', '#d9d0c0'], p: { arm: 'round', armW: 0.3, armH: 0.6, legs: 'skirt', seatH: 0.4, cushions: 3 } },
      { id: 'sectional-left', name: 'Sectional, chaise left', size: [110, 64, 32], colors: ['#8c8f8a', '#2a2a2a'], p: { arm: 'track', armW: 0.14, legs: 'block', legH: 0.08, cushions: 3, chaise: 'left', mainD: 0.95, chaiseW: 0.85 } },
      { id: 'loveseat', name: 'Loveseat', size: [62, 34, 32], colors: ['#a8b5a0', '#c49a6c'], p: { arm: 'round', armW: 0.15, legs: 'tapered', legH: 0.14, cushions: 2 } },
    ],
  },
  {
    id: 'armchair',
    name: 'Armchair',
    category: 'Living',
    colorNames: ['Upholstery', 'Legs'],
    finish: ['fabric', 'wood'],
    build: sofa,
    params: SEATING,
    styles: [
      { id: 'club', name: 'Club chair', size: [34, 34, 30], colors: ['#7a4b3a', '#3a2a20'], finish: ['wood', 'wood'], p: { arm: 'round', armW: 0.2, legs: 'block', legH: 0.06, cushions: 1 } },
      { id: 'lounge', name: 'Mid-century lounge', size: [30, 32, 31], colors: ['#c99a3b', '#8a5a3b'], p: { arm: 'track', armW: 0.06, armH: 0.58, legs: 'splay', legH: 0.18, cushions: 1 } },
      { id: 'wingback', name: 'Wingback', size: [31, 34, 42], colors: ['#2f3a4f', '#5e3d28'], p: { arm: 'rolled', armW: 0.12, armH: 0.62, wings: true, legs: 'tapered', legH: 0.16, cushions: 1 } },
      { id: 'slipper', name: 'Armless slipper', size: [26, 30, 32], colors: ['#e7c9c0', '#c49a6c'], p: { arm: 'none', legs: 'tapered', legH: 0.14, cushions: 1 } },
      { id: 'boucle', name: 'Round bouclé', size: [32, 32, 28], colors: ['#f2efe9', '#c49a6c'], p: { arm: 'round', armW: 0.22, armH: 0.6, legs: 'skirt', seatH: 0.42, cushions: 1 } },
    ],
  },
  {
    id: 'coffee-table',
    name: 'Coffee table',
    category: 'Living',
    colorNames: ['Top', 'Base'],
    finish: WOOD,
    build: table,
    params: TABLE,
    styles: [
      { id: 'rect', name: 'Wood with shelf', size: [48, 24, 17], colors: ['#c49a6c', '#c49a6c'], p: { shape: 'rect', legs: 'tapered4', shelf: true, apron: false } },
      { id: 'drum', name: 'Round drum', size: [36, 36, 16], colors: ['#f2f0ea', '#f2f0ea'], finish: ['paint', 'paint'], p: { shape: 'round', legs: 'drum' } },
      { id: 'hairpin', name: 'Hairpin legs', size: [44, 22, 17], colors: ['#5e3d28', '#1d1d1d'], finish: ['wood', 'metal'], p: { shape: 'rect', legs: 'hairpin', topT: 0.04 } },
      { id: 'waterfall', name: 'Waterfall', size: [46, 24, 16], colors: ['#9a6b43', '#9a6b43'], p: { shape: 'rect', legs: 'waterfall', topT: 0.04 } },
      { id: 'pedestal', name: 'Round stone pedestal', size: [36, 36, 16], colors: ['#e8e4dc', '#e8e4dc'], finish: ['paint', 'paint'], p: { shape: 'round', legs: 'pedestal', topT: 0.05 } },
      { id: 'square', name: 'Square metal frame', size: [36, 36, 16], colors: ['#7a5a3e', '#1d1d1d'], finish: ['wood', 'metal'], p: { shape: 'rect', legs: 'metalframe', topT: 0.035 } },
      { id: 'trestle', name: 'Farmhouse trestle', size: [48, 26, 18], colors: ['#9a7350', '#9a7350'], p: { shape: 'rect', legs: 'trestle', topT: 0.05 } },
      { id: 'oval', name: 'Oval tulip', size: [48, 28, 15], colors: ['#f2f0ea', '#f2f0ea'], finish: ['paint', 'paint'], p: { shape: 'oval', legs: 'tulip' } },
    ],
  },
  {
    id: 'side-table',
    name: 'Side table',
    category: 'Living',
    colorNames: ['Top', 'Base'],
    finish: WOOD,
    build: table,
    params: TABLE,
    styles: [
      { id: 'tripod', name: 'Round tripod', size: [18, 18, 22], colors: ['#c49a6c', '#5e3d28'], p: { shape: 'round', legs: 'tripod' } },
      { id: 'drum', name: 'Drum', size: [16, 16, 20], colors: ['#b86b4b', '#b86b4b'], finish: ['paint', 'paint'], p: { shape: 'round', legs: 'drum' } },
      { id: 'square', name: 'Square with shelf', size: [18, 18, 22], colors: ['#9a6b43', '#9a6b43'], p: { shape: 'rect', legs: 'tapered4', shelf: true, apron: false } },
      { id: 'pedestal', name: 'Metal pedestal', size: [16, 16, 22], colors: ['#f2f0ea', '#b08d57'], finish: ['paint', 'metal'], p: { shape: 'round', legs: 'pedestal' } },
    ],
  },
  {
    id: 'media',
    name: 'Media console',
    category: 'Living',
    colorNames: ['Body', 'Legs & pulls'],
    finish: ['wood', 'metal'],
    build: casegood,
    params: CASEGOOD,
    styles: [
      { id: 'media', name: 'Doors + open shelves', size: [66, 17, 22], colors: ['#c49a6c', '#2b2b2b'], p: { layout: 'tv', legs: 'tapered', legH: 0.14, pull: 'none' } },
      { id: 'low', name: 'Low modern', size: [72, 16, 18], colors: ['#f2f0ea', '#c49a6c'], finish: ['paint', 'wood'], p: { layout: 'drawers', rows: 1, cols: 3, legs: 'plinth', pull: 'none' } },
      { id: 'midcentury', name: 'Mid-century credenza', size: [70, 18, 26], colors: ['#9a6b43', '#9a6b43'], p: { layout: 'tv', legs: 'splay', legH: 0.17, pull: 'none' } },
      { id: 'drawers', name: 'Six-drawer console', size: [72, 18, 24], colors: ['#f2f0ea', '#c49a6c'], finish: ['paint', 'wood'], p: { layout: 'drawers', rows: 2, cols: 3, legs: 'tapered', legH: 0.12, pull: 'bar' } },
      { id: 'compact', name: 'Compact two-door', size: [48, 16, 22], colors: ['#4f6a4a', '#c49a6c'], finish: ['paint', 'wood'], p: { layout: 'doors', doors: 2, legs: 'block', legH: 0.08, pull: 'knob' } },
      { id: 'open', name: 'Open shelf', size: [60, 16, 20], colors: ['#5e3d28', '#1d1d1d'], finish: ['wood', 'metal'], p: { layout: 'drawer-open', legs: 'metal', legH: 0.1, pull: 'groove' } },
      { id: 'slat', name: 'Slatted', size: [60, 16, 24], colors: ['#9a6b43', '#1d1d1d'], p: { layout: 'slat-doors', doors: 3, legs: 'metal', legH: 0.12, pull: 'none' } },
    ],
  },
  {
    id: 'tv',
    name: 'TV',
    category: 'Living',
    colorNames: ['Frame', 'Stand'],
    finish: ['metal', 'metal'],
    build: tv,
    params: TV,
    surface: true,
    styles: [
      { id: '50', name: '50" on feet', size: [44, 10, 27], colors: ['#1a1a1a', '#2a2a2a'], p: { kind: 'feet' } },
      { id: '55', name: '55" on feet', size: [48, 11, 30], colors: ['#1a1a1a', '#2a2a2a'], p: { kind: 'feet' } },
      { id: '65', name: '65" on a pedestal', size: [57, 13, 36], colors: ['#1a1a1a', '#3a3a3a'], p: { kind: 'pedestal' } },
      { id: '65-wall', name: '65" wall-mounted', size: [57, 4, 64], colors: ['#1a1a1a', '#1a1a1a'], surface: false, p: { kind: 'wall' } },
      { id: '75-wall', name: '75" wall-mounted', size: [66, 4, 70], colors: ['#1a1a1a', '#1a1a1a'], surface: false, p: { kind: 'wall' } },
    ],
  },
  {
    id: 'bookshelf',
    name: 'Bookshelf',
    category: 'Living',
    colorNames: ['Frame', 'Back panel'],
    finish: WOOD,
    build: bookshelf,
    params: SHELF,
    styles: [
      { id: 'classic', name: 'Classic', size: [36, 12, 72], colors: ['#f2f0ea', '#e4ddd0'], finish: ['paint', 'paint'], p: { kind: 'classic', books: true } },
      { id: 'ladder', name: 'Leaning ladder', size: [26, 16, 72], colors: ['#9a6b43', '#9a6b43'], p: { kind: 'ladder', shelves: 5, books: true } },
      { id: 'cube', name: 'Cube grid', size: [44, 15, 44], colors: ['#c49a6c', '#c49a6c'], p: { kind: 'cube', books: true } },
      { id: 'empty', name: 'Classic (empty)', size: [30, 12, 60], colors: ['#3a2a20', '#3a2a20'], p: { kind: 'classic' } },
    ],
  },
  {
    id: 'rug',
    name: 'Rug',
    category: 'Living',
    colorNames: ['Field', 'Border / pattern'],
    finish: ['fabric', 'fabric'],
    flat: true,
    build: rug,
    params: RUG,
    styles: [
      { id: 'border', name: 'Bordered', size: [96, 60, 0.5], colors: ['#e8e2d6', '#55575c'], p: { pattern: 'border' } },
      { id: 'double', name: 'Double border', size: [108, 84, 0.5], colors: ['#b86b4b', '#e8e2d6'], p: { pattern: 'double' } },
      { id: 'stripes', name: 'Striped', size: [108, 72, 0.5], colors: ['#cfc6b8', '#2f3a4f'], p: { pattern: 'stripes' } },
      { id: 'diamond', name: 'Diamond', size: [96, 60, 0.5], colors: ['#e8e2d6', '#3a2a20'], p: { pattern: 'diamond' } },
      { id: 'grid', name: 'Windowpane', size: [96, 60, 0.5], colors: ['#e8e2d6', '#5a6b7c'], p: { pattern: 'grid' } },
      { id: 'checker', name: 'Checkerboard', size: [96, 60, 0.5], colors: ['#efe8dc', '#c9a27a'], p: { pattern: 'checker' } },
      { id: 'medallion', name: 'Traditional medallion', size: [108, 84, 0.5], colors: ['#8c3b2e', '#2f3a4f'], p: { pattern: 'medallion' } },
      { id: 'solid', name: 'Solid', size: [72, 48, 0.5], colors: ['#a8b5a0', '#a8b5a0'], p: { pattern: 'solid' } },
      { id: 'round', name: 'Round', size: [72, 72, 0.5], colors: ['#e8e2d6', '#b86b4b'], p: { pattern: 'border', round: true } },
      { id: 'runner', name: 'Runner', size: [30, 96, 0.5], colors: ['#2f3a4f', '#e8e2d6'], p: { pattern: 'border' } },
    ],
  },
  {
    id: 'floor-lamp',
    name: 'Floor lamp',
    category: 'Decor',
    colorNames: ['Shade', 'Base'],
    finish: ['fabric', 'metal'],
    build: floorLamp,
    params: LAMP,
    light: 'floor',
    styles: [
      { id: 'stick', name: 'Drum shade', size: [16, 16, 62], colors: ['#f2efe9', '#b08d57'], p: { kind: 'stick' } },
      { id: 'arc', name: 'Arc', size: [16, 60, 78], colors: ['#1d1d1d', '#e8e8e8'], finish: ['metal', 'paint'], p: { kind: 'arc' } },
      { id: 'tripod', name: 'Tripod', size: [24, 24, 62], colors: ['#f2efe9', '#9a6b43'], finish: ['fabric', 'wood'], p: { kind: 'tripod' } },
    ],
  },
  {
    id: 'table-lamp',
    name: 'Table lamp',
    category: 'Decor',
    colorNames: ['Shade', 'Base'],
    finish: ['fabric', 'paint'],
    build: tableLamp,
    params: TABLE_LAMP,
    light: 'table',
    surface: true,
    styles: [
      { id: 'gourd', name: 'Ceramic gourd', size: [14, 14, 24], colors: ['#f2efe9', '#6f8f86'], p: { kind: 'gourd' } },
      { id: 'stick', name: 'Brass stick', size: [12, 12, 22], colors: ['#f2efe9', '#b08d57'], finish: ['fabric', 'metal'], p: { kind: 'stick' } },
      { id: 'mushroom', name: 'Mushroom', size: [14, 14, 15], colors: ['#e9e3d6', '#e9e3d6'], finish: ['paint', 'paint'], p: { kind: 'mushroom' } },
      { id: 'globe', name: 'Glass globe', size: [10, 10, 14], colors: ['#fbf8f2', '#1d1d1d'], finish: ['paint', 'metal'], p: { kind: 'globe' } },
    ],
  },
  {
    id: 'plant',
    name: 'Plant',
    category: 'Decor',
    colorNames: ['Pot', 'Leaves'],
    finish: ['paint', 'fabric'],
    build: plant,
    params: PLANT,
    styles: [
      { id: 'fiddle', name: 'Fiddle-leaf fig', size: [20, 20, 60], colors: ['#f2f0ea', '#3f6b3a'], p: { kind: 'fiddle' } },
      { id: 'olive', name: 'Olive tree', size: [22, 22, 54], colors: ['#b86b4b', '#7d8f5a'], p: { kind: 'olive' } },
      { id: 'snake', name: 'Snake plant', size: [14, 14, 32], colors: ['#1d1d1d', '#4a6b3a'], p: { kind: 'snake', potH: 0.25 } },
      { id: 'bush', name: 'Round bush', size: [24, 24, 30], colors: ['#c49a6c', '#5a7d48'], p: { kind: 'bush', potH: 0.22 } },
      { id: 'monstera', name: 'Monstera', size: [32, 32, 40], colors: ['#e8e2d6', '#2f5a34'], p: { kind: 'monstera', potH: 0.28 } },
      { id: 'palm', name: 'Parlor palm', size: [28, 28, 58], colors: ['#2a2a2a', '#4f7a3e'], p: { kind: 'palm', potH: 0.3 } },
      { id: 'cactus', name: 'Column cactus', size: [14, 14, 40], colors: ['#b86b4b', '#5f7d4e'], p: { kind: 'cactus', potH: 0.22 } },
      { id: 'pothos', name: 'Trailing pothos (shelf)', size: [10, 10, 10], colors: ['#f2f0ea', '#4f8a3e'], surface: true, p: { kind: 'pothos', potH: 0.13 } },
      { id: 'succulent', name: 'Succulent bowl (table)', size: [10, 10, 5], colors: ['#d9c9a3', '#7fa08a'], surface: true, p: { kind: 'succulent', potH: 0.07 } },
    ],
  },

  // ——— Bedroom ———
  {
    id: 'bed',
    name: 'Bed',
    category: 'Bedroom',
    colorNames: ['Frame', 'Bedding'],
    finish: ['fabric', 'fabric'],
    build: bed,
    params: BED,
    styles: [
      { id: 'upholstered', name: 'Upholstered (queen)', size: [66, 88, 48], colors: ['#cfc6b8', '#f2efe9'], p: { headboard: 'upholstered', base: 'platform', frameTop: 0.3 } },
      { id: 'wingback', name: 'Tufted wingback (queen)', size: [70, 90, 54], colors: ['#55575c', '#e8e2d6'], p: { headboard: 'wingback', base: 'legs', frameTop: 0.32 } },
      { id: 'channel', name: 'Channel tufted (queen)', size: [66, 88, 46], colors: ['#e7c9c0', '#f6f3ee'], p: { headboard: 'channel', base: 'platform', frameTop: 0.3 } },
      { id: 'platform', name: 'Low wood platform (queen)', size: [66, 86, 36], colors: ['#c49a6c', '#d9d2c5'], finish: ['wood', 'fabric'], p: { headboard: 'panel', base: 'platform', frameTop: 0.22 } },
      { id: 'craftsman', name: 'Craftsman slat (queen)', size: [66, 88, 50], colors: ['#5e3d28', '#e8e2d6'], finish: ['wood', 'fabric'], p: { headboard: 'slat', base: 'legs', foot: 0.6, frameTop: 0.36 } },
      { id: 'metal', name: 'Metal spindle (queen)', size: [62, 84, 52], colors: ['#f2efe9', '#a8b5a0'], p: { headboard: 'metal', base: 'metal', foot: 0.75, frameTop: 0.34 } },
      { id: 'king', name: 'Upholstered (king)', size: [82, 88, 50], colors: ['#9c9a94', '#f2efe9'], p: { headboard: 'upholstered', base: 'platform', frameTop: 0.3, tufted: true } },
      { id: 'twin', name: 'Simple twin', size: [41, 78, 40], colors: ['#f2f0ea', '#2f3a4f'], finish: ['paint', 'fabric'], p: { headboard: 'panel', base: 'legs', frameTop: 0.32 } },
    ],
  },
  {
    id: 'nightstand',
    name: 'Nightstand',
    category: 'Bedroom',
    colorNames: ['Body', 'Legs & pulls'],
    finish: ['wood', 'metal'],
    build: casegood,
    params: CASEGOOD,
    styles: [
      { id: 'two', name: 'Two-drawer', size: [22, 16, 24], colors: ['#c49a6c', '#2b2b2b'], p: { layout: 'drawers', rows: 2, cols: 1, legs: 'tapered', legH: 0.15, pull: 'knob' } },
      { id: 'open', name: 'Drawer + shelf', size: [20, 16, 24], colors: ['#f2f0ea', '#c49a6c'], finish: ['paint', 'wood'], p: { layout: 'drawer-open', legs: 'splay', legH: 0.18, pull: 'none' } },
      { id: 'block', name: 'Modern block', size: [20, 16, 22], colors: ['#3a2a20', '#b08d57'], p: { layout: 'drawers', rows: 3, legs: 'plinth', pull: 'bar' } },
    ],
  },
  {
    id: 'dresser',
    name: 'Dresser',
    category: 'Bedroom',
    colorNames: ['Body', 'Legs & pulls'],
    finish: ['wood', 'metal'],
    build: casegood,
    params: CASEGOOD,
    styles: [
      { id: 'six', name: 'Six-drawer', size: [60, 18, 32], colors: ['#c49a6c', '#2b2b2b'], p: { layout: 'drawers', rows: 3, cols: 2, legs: 'tapered', legH: 0.12, pull: 'bar' } },
      { id: 'tall', name: 'Tall chest', size: [32, 18, 48], colors: ['#f2f0ea', '#b08d57'], finish: ['paint', 'metal'], p: { layout: 'drawers', rows: 5, cols: 1, legs: 'plinth', pull: 'knob' } },
      { id: 'midcentury', name: 'Mid-century nine-drawer', size: [64, 18, 31], colors: ['#9a6b43', '#9a6b43'], finish: ['wood', 'wood'], p: { layout: 'drawers', rows: 3, cols: 3, legs: 'splay', legH: 0.17, pull: 'none' } },
      { id: 'sideboard', name: 'Slatted sideboard', size: [66, 17, 30], colors: ['#5e3d28', '#1d1d1d'], p: { layout: 'slat-doors', doors: 4, legs: 'metal', legH: 0.14, pull: 'none' } },
      { id: 'doors', name: 'Two-door cabinet', size: [36, 16, 34], colors: ['#4f6a5a', '#b08d57'], finish: ['paint', 'metal'], p: { layout: 'doors', doors: 2, legs: 'tapered', legH: 0.14, pull: 'bar' } },
    ],
  },

  // ——— Dining & work ———
  {
    id: 'dining-table',
    name: 'Dining table',
    category: 'Dining & work',
    colorNames: ['Top', 'Base'],
    finish: WOOD,
    build: table,
    params: TABLE,
    styles: [
      { id: 'farmhouse', name: 'Farmhouse trestle', size: [72, 38, 30], colors: ['#9a6b43', '#9a6b43'], p: { shape: 'rect', legs: 'trestle', topT: 0.045 } },
      { id: 'round', name: 'Round tulip', size: [44, 44, 30], colors: ['#f2f0ea', '#f2f0ea'], finish: ['paint', 'paint'], p: { shape: 'round', legs: 'tulip' } },
      { id: 'modern', name: 'Modern tapered', size: [64, 34, 30], colors: ['#c49a6c', '#c49a6c'], p: { shape: 'rect', legs: 'tapered4' } },
      { id: 'industrial', name: 'Industrial', size: [60, 32, 30], colors: ['#5e3d28', '#1d1d1d'], finish: ['wood', 'metal'], p: { shape: 'rect', legs: 'metalframe', topT: 0.045 } },
      { id: 'pedestal', name: 'Round pedestal', size: [42, 42, 30], colors: ['#3a2a20', '#3a2a20'], p: { shape: 'round', legs: 'pedestal' } },
    ],
  },
  {
    id: 'chair',
    name: 'Chair & stool',
    category: 'Dining & work',
    colorNames: ['Seat & back', 'Frame'],
    finish: WOOD,
    build: chair,
    params: CHAIR,
    styles: [
      { id: 'windsor', name: 'Windsor spindle', size: [18, 20, 36], colors: ['#c49a6c', '#c49a6c'], p: { back: 'spindle', legs: 'splay' } },
      { id: 'upholstered', name: 'Upholstered dining', size: [19, 23, 37], colors: ['#cfc6b8', '#3a2a20'], finish: ['fabric', 'wood'], p: { back: 'upholstered', legs: 'tapered' } },
      { id: 'ladder', name: 'Ladder-back', size: [18, 19, 38], colors: ['#5e3d28', '#5e3d28'], p: { back: 'ladder', legs: 'block' } },
      { id: 'cafe', name: 'Metal café', size: [17, 19, 32], colors: ['#1d1d1d', '#1d1d1d'], finish: ['metal', 'metal'], p: { back: 'cafe', legs: 'metal', round: true } },
      { id: 'shell', name: 'Molded shell', size: [18, 21, 32], colors: ['#f2f0ea', '#c49a6c'], finish: ['paint', 'wood'], p: { back: 'shell', legs: 'splay' } },
      { id: 'solid', name: 'Modern wood', size: [18, 20, 33], colors: ['#9a6b43', '#9a6b43'], p: { back: 'solid', legs: 'tapered' } },
      { id: 'counter', name: 'Counter stool', size: [17, 17, 26], colors: ['#9a6b43', '#1d1d1d'], finish: ['wood', 'metal'], p: { back: 'none', legs: 'metal', seatH: 0.66, round: true } },
      { id: 'counter-back', name: 'Counter stool with back', size: [17, 19, 36], colors: ['#1d1d1d', '#1d1d1d'], finish: ['metal', 'metal'], p: { back: 'cafe', legs: 'metal', seatH: 0.66 } },
      { id: 'bench', name: 'Dining bench', size: [48, 15, 18], colors: ['#c49a6c', '#c49a6c'], p: { back: 'none', legs: 'tapered', seatH: 0.46 } },
      { id: 'task', name: 'Office task chair', size: [25, 25, 38], colors: ['#55575c', '#1d1d1d'], finish: ['fabric', 'metal'], p: { base: 'star' } },
    ],
  },
  {
    id: 'desk',
    name: 'Desk',
    category: 'Dining & work',
    colorNames: ['Top', 'Base'],
    finish: WOOD,
    build: table,
    params: TABLE,
    styles: [
      { id: 'writing', name: 'Writing desk', size: [44, 22, 30], colors: ['#c49a6c', '#c49a6c'], p: { shape: 'rect', legs: 'tapered4', drawer: true } },
      { id: 'industrial', name: 'Industrial', size: [48, 24, 30], colors: ['#5e3d28', '#1d1d1d'], finish: ['wood', 'metal'], p: { shape: 'rect', legs: 'metalframe', topT: 0.04 } },
      { id: 'standing', name: 'Standing desk', size: [55, 28, 42], colors: ['#d9c3a0', '#2a2a2a'], finish: ['wood', 'metal'], p: { shape: 'rect', legs: 'metalframe', topT: 0.03 } },
      { id: 'compact', name: 'Compact with drawer', size: [36, 20, 30], colors: ['#c49a6c', '#c49a6c'], p: { shape: 'rect', legs: 'splay4', drawer: true } },
      { id: 'trestle', name: 'Trestle', size: [60, 28, 30], colors: ['#5e3d28', '#5e3d28'], p: { shape: 'rect', legs: 'trestle', topT: 0.045 } },
      { id: 'minimal', name: 'Minimal hairpin', size: [47, 24, 29], colors: ['#f2f0ea', '#1d1d1d'], finish: ['paint', 'metal'], p: { shape: 'rect', legs: 'hairpin' } },
      { id: 'waterfall', name: 'Waterfall', size: [50, 24, 30], colors: ['#9a6b43', '#9a6b43'], p: { shape: 'rect', legs: 'waterfall', topT: 0.04 } },
    ],
  },
]

export const CATEGORIES = ['Living', 'Bedroom', 'Dining & work', 'Decor'] as const

const byId = new Map(CATALOG.map((t) => [t.id, t]))
export function furnitureType(id: string): FurnitureType | undefined {
  return byId.get(id)
}
export function furnitureStyle(type: FurnitureType, id: string): FurnitureStyle {
  return stylesOf(type).find((s) => s.id === id) ?? type.styles[0]
}

// ——— imported styles: made from a photo or link, kept in this browser ———
const IMPORTED_KEY = 'apartment-3d:imported-styles:v1'
type Imported = Record<string, FurnitureStyle[]>
let imported: Imported = (() => {
  try {
    return JSON.parse(localStorage.getItem(IMPORTED_KEY) ?? '{}') as Imported
  } catch {
    return {}
  }
})()
const importedListeners = new Set<() => void>()
function saveImported(next: Imported) {
  imported = next
  try {
    localStorage.setItem(IMPORTED_KEY, JSON.stringify(imported))
  } catch (e) {
    console.warn('Could not save imported furniture', e)
  }
  importedListeners.forEach((l) => l())
}

/** A type's built-in styles followed by the ones imported for it. */
export function stylesOf(type: FurnitureType): FurnitureStyle[] {
  const mine = imported[type.id]
  return mine?.length ? [...type.styles, ...mine] : type.styles
}
export function importedStyles(): { type: FurnitureType; style: FurnitureStyle }[] {
  return CATALOG.flatMap((type) => (imported[type.id] ?? []).map((style) => ({ type, style })))
}
export function addImportedStyle(typeId: string, style: FurnitureStyle) {
  saveImported({ ...imported, [typeId]: [...(imported[typeId] ?? []), style] })
}
export function removeImportedStyle(typeId: string, styleId: string) {
  saveImported({ ...imported, [typeId]: (imported[typeId] ?? []).filter((s) => s.id !== styleId) })
}
export function onImportedChange(listener: () => void): () => void {
  importedListeners.add(listener)
  return () => importedListeners.delete(listener)
}
export function getImported() {
  return imported
}

/** Colours offered as swatches (fabrics, woods, paints, metals); any colour can also be picked. */
export const SWATCHES = [
  '#f2efe9', '#e8e2d6', '#cfc6b8', '#9c9a94', '#55575c', '#1d1d1d',
  '#2f3a4f', '#4f6a5a', '#a8b5a0', '#c99a3b', '#b86b4b', '#e7c9c0',
  '#e4cfa8', '#c49a6c', '#9a6b43', '#5e3d28', '#3a2a20', '#b08d57',
]

export const IN = 0.0254

/** Whether pieces of this style stand on whatever table, console or counter they're placed over. */
export function standsOnSurface(type: FurnitureType, style: FurnitureStyle): boolean {
  return style.surface ?? type.surface ?? false
}
