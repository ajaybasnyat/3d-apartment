import { useSyncExternalStore } from 'react'
import { TIMES, type TimeOfDay } from './timeOfDay'

/** Time of day and whether the lights are on: shared by the scene and the UI. */
export interface LightingState {
  time: TimeOfDay
  lightsOn: boolean
}

// ?time=morning|afternoon|evening|night (default morning, as in the video); ?lights=0 starts with
// the lights off.
const params = new URLSearchParams(window.location.search)
const t = params.get('time') as TimeOfDay | null
let state: LightingState = {
  time: t && TIMES.includes(t) ? t : 'morning',
  lightsOn: params.get('lights') !== '0',
}
const listeners = new Set<() => void>()

export function getLighting(): LightingState {
  return state
}
export function setLighting(patch: Partial<LightingState>) {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}
/** Steps to the next time of day (morning → afternoon → evening → night → morning). */
export function nextTime() {
  setLighting({ time: TIMES[(TIMES.indexOf(state.time) + 1) % TIMES.length] })
}
export function onLightingChange(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
export function useLighting(): LightingState {
  return useSyncExternalStore(onLightingChange, getLighting)
}
