/**
 * Times of day: where the sun is (worked out for Atlanta on today's date), and the colours
 * and brightness of the sky, sunlight and daylight coming in through the windows.
 */

export type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'night'
export const TIMES: TimeOfDay[] = ['morning', 'afternoon', 'evening', 'night']

/** Atlanta, GA. */
const LAT = 33.749
const LON = -84.388
const DEG = Math.PI / 180

export interface Look {
  /** Sky dome gradient, horizon to zenith; the horizon colour is also the haze and background. */
  horizon: string
  zenith: string
  clouds: string
  /** Direct sun (or moon). */
  sunColor: string
  sunIntensity: number
  /** Daylight inside, before falloff from the windows (multiplies the fill field). */
  fillColor: string
  fill: number
  /** Soft light on the outdoor scenery from the sky above and the ground below. */
  skyLight: string
  groundLight: string
  outdoor: number
  /** Reflections (environment map) brightness. */
  env: number
}

const LOOKS: Record<TimeOfDay, Look> = {
  morning: {
    horizon: '#f1e7da', zenith: '#8fb6da', clouds: '#fff8ef',
    sunColor: '#ffdcb0', sunIntensity: 3.6,
    fillColor: '#fff0dc', fill: 1.35,
    skyLight: '#f4f1ea', groundLight: '#c9b8a2', outdoor: 1.05,
    env: 1,
  },
  afternoon: {
    horizon: '#e2ecf2', zenith: '#7eaedb', clouds: '#ffffff',
    sunColor: '#fff6ea', sunIntensity: 2.8,
    fillColor: '#f2f5fb', fill: 1.0,
    skyLight: '#eef3f8', groundLight: '#c8bba8', outdoor: 1.1,
    env: 1,
  },
  evening: {
    horizon: '#f2b588', zenith: '#6c84b2', clouds: '#f6c3a2',
    sunColor: '#ffa45e', sunIntensity: 1.8,
    fillColor: '#ffd8b8', fill: 0.5,
    skyLight: '#e8c3ad', groundLight: '#9a7f68', outdoor: 0.6,
    env: 0.55,
  },
  night: {
    horizon: '#1b2335', zenith: '#0b1222', clouds: '#3c4458',
    sunColor: '#9fb2dc', sunIntensity: 0.22,
    fillColor: '#8094c2', fill: 0.04,
    skyLight: '#4a5878', groundLight: '#1c1712', outdoor: 0.16,
    env: 0.12,
  },
}

export function lookFor(time: TimeOfDay): Look {
  return LOOKS[time]
}

function dayOfYear(d: Date): number {
  return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 0)) / 864e5)
}

/** Hour angle (degrees, + after solar noon) chosen for each time of day on this date. */
function hourAngle(time: TimeOfDay, decl: number): number {
  const sunsetH = Math.acos((Math.sin(-0.833 * DEG) - Math.sin(LAT * DEG) * Math.sin(decl)) / (Math.cos(LAT * DEG) * Math.cos(decl))) / DEG
  switch (time) {
    case 'morning': return -68 // an hour or so after sunrise (on the equinox date, see sunPosition)
    case 'afternoon': return 40 // about two and a half hours after
    case 'evening': return sunsetH - 8 // golden hour, roughly half an hour before sunset
    case 'night': return 0
  }
}

export interface SunPosition {
  /** Degrees above the horizon. */
  elevation: number
  /** Degrees clockwise from north. */
  azimuth: number
  /** Local clock time it stands for, e.g. "9:32 AM". */
  clock: string
}

/** Where the sun is for this time of day over Atlanta (today's date, except the morning; the
 * moon, high in the south-east, at night). */
export function sunPosition(time: TimeOfDay, today = new Date()): SunPosition {
  // Morning uses a spring/autumn sun, which rises due east and shines straight into the
  // east-facing windows; in winter it rises far to the south-east and only grazes them.
  const date = time === 'morning' ? new Date(today.getFullYear(), 8, 22) : today
  const n = dayOfYear(date)
  const decl = 23.44 * DEG * Math.sin((2 * Math.PI * (284 + n)) / 365)
  const H = hourAngle(time, decl)
  if (time === 'night') return { elevation: 40, azimuth: 140, clock: '10:00 PM' }
  const sinEl = Math.sin(LAT * DEG) * Math.sin(decl) + Math.cos(LAT * DEG) * Math.cos(decl) * Math.cos(H * DEG)
  const elevation = Math.asin(sinEl) / DEG
  const az = Math.atan2(Math.sin(H * DEG), Math.cos(H * DEG) * Math.sin(LAT * DEG) - Math.tan(decl) * Math.cos(LAT * DEG)) / DEG + 180
  return { elevation, azimuth: (az + 360) % 360, clock: clockFor(H, n, date) }
}

/** Local clock time (Eastern, with daylight saving if it applies) for an hour angle. */
function clockFor(H: number, n: number, date: Date): string {
  const B = (2 * Math.PI * (n - 81)) / 364
  const eotMin = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B)
  const dst = /EDT/.test(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', timeZoneName: 'short' }).format(date))
  let h = 12 + (-75 - LON) / 15 - eotMin / 60 + H / 15 + (dst ? 1 : 0)
  h = ((h % 24) + 24) % 24
  let hh = Math.floor(h)
  let mm = Math.round((h - hh) * 60)
  if (mm === 60) { hh += 1; mm = 0 }
  // Round to 5 minutes: it's an illustration, not an almanac.
  mm = Math.round(mm / 5) * 5
  if (mm === 60) { hh += 1; mm = 0 }
  const ampm = hh >= 12 && hh < 24 ? 'PM' : 'AM'
  const h12 = hh % 12 === 0 ? 12 : hh % 12
  return `${h12}:${String(mm).padStart(2, '0')} ${ampm}`
}
