import { useSyncExternalStore } from 'react'
import { furnitureStyle, furnitureType, IN } from './catalog'

/** One placed piece. Position is world meters (floor plane), rotation degrees, size inches. */
export interface Piece {
  id: string
  type: string
  style: string
  x: number
  z: number
  /** Degrees about the vertical; 0 faces world +z. */
  rot: number
  /** Width × depth × height, inches. */
  size: [number, number, number]
  colors: [string, string]
  /** Lamps: switched off (they start on). */
  off?: boolean
}

interface State {
  pieces: Piece[]
  selected: string | null
  /** A catalog style being placed: it follows the pointer until a click puts it down. */
  placing: { type: string; style: string; rot: number } | null
}

const KEY = 'apartment-3d:furniture:v1'
const FT = 0.3048

/** A sample layout for trying things out (?furniture=demo); not saved over yours. */
function demo(): Piece[] {
  // Positions in feet as shown on screen (the same as ?at=).
  const p = (type: string, style: string, x: number, z: number, rot: number, over: Partial<Piece> = {}): Piece => {
    const t = furnitureType(type)!
    const s = furnitureStyle(t, style)
    return { id: newId(), type, style: s.id, x: x * FT, z: z * FT, rot, size: [...s.size], colors: [...s.colors], ...over }
  }
  return [
    p('rug', 'border', 6.2, 6.0, 90),
    p('media', 'media', 0.75, 6.0, 90),
    p('sofa', 'modern', 10.4, 6.0, -90),
    p('coffee-table', 'rect', 6.6, 6.0, 90),
    p('armchair', 'lounge', 4.0, 9.6, 160),
    p('side-table', 'tripod', 10.6, 10.3, 0),
    p('floor-lamp', 'arc', 10.9, 2.6, -90),
    p('plant', 'olive', 14.6, 1.4, 0),
    p('bed', 'upholstered', 3.92, 16.5, 90),
    p('nightstand', 'two', 0.95, 12.7, 90),
    p('nightstand', 'two', 0.95, 20.3, 90),
    p('table-lamp', 'gourd', 0.95, 12.7, 90),
    p('table-lamp', 'gourd', 0.95, 20.3, 90),
    p('dresser', 'six', 11.0, 15.0, -90),
    p('rug', 'stripes', 5.2, 16.5, 90),
  ]
}

/** Every style of one type in rows on open ground in front of the building (?furniture=all:sofa), for checking the models. */
function showroom(type: string): Piece[] {
  const t = furnitureType(type)
  if (!t) return []
  const out: Piece[] = []
  let x = 0
  let z = -1
  let rowDepth = 0
  for (const s of t.styles) {
    const [w, d] = [s.size[0] * IN, s.size[1] * IN]
    if (x + w > 7.5) {
      x = 0
      z -= rowDepth + 0.6
      rowDepth = 0
    }
    out.push({ id: newId(), type, style: s.id, x: x + w / 2, z: z - d / 2, rot: 180, size: [...s.size], colors: [...s.colors] })
    x += w + 0.5
    rowDepth = Math.max(rowDepth, d)
  }
  return out
}

function load(): Piece[] {
  const option = new URLSearchParams(window.location.search).get('furniture') ?? ''
  if (option === 'demo') return demo()
  if (option.startsWith('all:')) return showroom(option.slice(4))
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return []
    const list = JSON.parse(raw) as Piece[]
    return Array.isArray(list) ? list.filter((p) => furnitureType(p.type)) : []
  } catch {
    return []
  }
}
const persist = !new URLSearchParams(window.location.search).get('furniture')

let counter = 0
function newId() {
  return `f${Date.now().toString(36)}${(counter++).toString(36)}`
}

const initial = load()
// ?select=N starts with the Nth piece selected (for checking the editor).
const preselect = Number(new URLSearchParams(window.location.search).get('select'))
let state: State = { pieces: initial, selected: initial[preselect - 1]?.id ?? null, placing: null }
const listeners = new Set<() => void>()
let saveTimer = 0

function set(next: Partial<State>) {
  state = { ...state, ...next }
  listeners.forEach((l) => l())
  if (next.pieces && persist) {
    // Dragging updates many times a second: save once it settles.
    clearTimeout(saveTimer)
    saveTimer = window.setTimeout(() => localStorage.setItem(KEY, JSON.stringify(state.pieces)), 300)
  }
}

export function getFurniture() {
  return state
}
export function useFurniture(): State {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )
}

export function selectPiece(id: string | null) {
  if (state.selected !== id) set({ selected: id })
}
export function updatePiece(id: string, change: Partial<Piece>) {
  set({ pieces: state.pieces.map((p) => (p.id === id ? { ...p, ...change } : p)) })
}
export function toggleLamp(id: string) {
  set({ pieces: state.pieces.map((p) => (p.id === id ? { ...p, off: !p.off } : p)) })
}
/**
 * Picking a style from the catalog starts placing it: a preview follows the pointer over the floor
 * until a click puts it down (see Furniture.tsx). R rotates it meanwhile, Esc cancels.
 */
export function startPlacing(type: string, style: string) {
  const t = furnitureType(type)
  if (!t) return
  set({ placing: { type, style: furnitureStyle(t, style).id, rot: state.placing?.rot ?? 0 }, selected: null })
}
export function rotatePlacing(by: number) {
  if (state.placing) set({ placing: { ...state.placing, rot: (((state.placing.rot + by) % 360) + 540) % 360 - 180 } })
}
export function cancelPlacing() {
  if (state.placing) set({ placing: null })
}
let placedAt = -1e9
/** Whether a piece was just put down or is being placed (so a double-click doesn't also walk there). */
export function busyPlacing() {
  return !!state.placing || performance.now() - placedAt < 700
}
export function addPiece(type: string, style: string, at: [number, number], rot = 0) {
  placedAt = performance.now()
  const t = furnitureType(type)
  if (!t) return
  const s = furnitureStyle(t, style)
  const piece: Piece = { id: newId(), type, style: s.id, x: at[0], z: at[1], rot, size: [...s.size], colors: [...s.colors] }
  set({ pieces: [...state.pieces, piece], selected: piece.id })
}
export function removePiece(id: string) {
  set({ pieces: state.pieces.filter((p) => p.id !== id), selected: state.selected === id ? null : state.selected })
}
export function duplicatePiece(id: string) {
  const p = state.pieces.find((q) => q.id === id)
  if (!p) return
  const copy = { ...p, id: newId(), x: p.x + 0.3, z: p.z + 0.3, size: [...p.size] as Piece['size'], colors: [...p.colors] as Piece['colors'] }
  set({ pieces: [...state.pieces, copy], selected: copy.id })
}
export function rotatePiece(id: string, by: number) {
  const p = state.pieces.find((q) => q.id === id)
  if (p) updatePiece(id, { rot: (((p.rot + by) % 360) + 540) % 360 - 180 })
}
/** Switches style: the size and colours change to the new style's own only if they were left at the old style's. */
export function restylePiece(id: string, style: string) {
  const p = state.pieces.find((q) => q.id === id)
  const t = p && furnitureType(p.type)
  if (!p || !t) return
  const from = furnitureStyle(t, p.style)
  const to = furnitureStyle(t, style)
  const same = (a: readonly unknown[], b: readonly unknown[]) => a.every((v, i) => v === b[i])
  updatePiece(id, {
    style: to.id,
    size: same(p.size, from.size) ? [...to.size] : p.size,
    colors: same(p.colors, from.colors) ? [...to.colors] : p.colors,
  })
}
export function clearFurniture() {
  set({ pieces: [], selected: null })
}

/** The middle of the dollhouse view, where new pieces are dropped (kept up to date by the scene). */
export const dropPoint: [number, number] = [0, 0]
