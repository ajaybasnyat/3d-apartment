import * as THREE from 'three'

/**
 * Procedural surface patterns, drawn in greyscale on a canvas and tinted by the material's
 * colour. Each pattern knows its real-world size; geometry UVs are in meters, so
 * `repeat = 1 / size` keeps planks and tiles at true scale on every surface.
 */
export type PatternName = 'wood-planks' | 'subway-tile' | 'cabinet-doors' | 'marble-tile'

interface Pattern {
  /** Size in meters of one repeat of the canvas: [u, v]. */
  size: [number, number]
  /** Canvas size in pixels. */
  pixels: [number, number]
  draw(ctx: CanvasRenderingContext2D, w: number, h: number, rand: () => number): void
}

const PATTERNS: Record<PatternName, Pattern> = {
  // Luxury vinyl plank: 7" wide, 4' long boards in a random stagger, running along v.
  'wood-planks': {
    size: [8 * 0.178, 2 * 1.22],
    pixels: [768, 1280],
    draw(ctx, w, h, rand) {
      const cols = 8
      const colW = w / cols
      const boardH = h / 2 // two boards per column per repeat → seamless vertically
      for (let c = 0; c < cols; c++) {
        const offset = rand() * boardH
        for (let b = -1; b < 2; b++) {
          const y0 = offset + b * boardH
          // Board tone varies a little, like real planks.
          const tone = 224 + Math.floor((rand() - 0.5) * 18)
          ctx.fillStyle = `rgb(${tone},${tone},${tone})`
          ctx.fillRect(c * colW, y0, colW, boardH)
          drawGrain(ctx, c * colW, y0, colW, boardH, rand)
          // Joint between boards.
          ctx.fillStyle = 'rgba(40,30,20,0.35)'
          ctx.fillRect(c * colW, y0, colW, 1.5)
        }
        // Long seam between columns.
        ctx.fillStyle = 'rgba(40,30,20,0.3)'
        ctx.fillRect(c * colW, 0, 1.2, h)
      }
    },
  },
  // Slab cabinet doors, 18" wide: a thin dark seam with a soft shadow on either side.
  'cabinet-doors': {
    size: [0.457, 1],
    pixels: [256, 16],
    draw(ctx, w, h) {
      ctx.fillStyle = 'rgb(255,255,255)'
      ctx.fillRect(0, 0, w, h)
      const grad = ctx.createLinearGradient(0, 0, 10, 0)
      grad.addColorStop(0, 'rgba(0,0,0,0.18)')
      grad.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, 10, h)
      ctx.fillStyle = 'rgba(0,0,0,0.12)'
      ctx.fillRect(w - 4, 0, 4, h)
      ctx.fillStyle = 'rgba(30,25,20,0.7)'
      ctx.fillRect(0, 0, 2, h)
    },
  },
  // 12" × 24" marble-look tile, stacked, with soft grey veining (the tub surround).
  'marble-tile': {
    size: [2 * 0.61, 2 * 0.305],
    pixels: [1024, 512],
    draw(ctx, w, h, rand) {
      ctx.fillStyle = 'rgb(255,255,255)'
      ctx.fillRect(0, 0, w, h)
      ctx.lineCap = 'round'
      for (let i = 0; i < 14; i++) {
        let x = rand() * w
        let y = rand() * h
        ctx.strokeStyle = `rgba(120,120,125,${0.08 + rand() * 0.14})`
        ctx.lineWidth = 1 + rand() * 3
        ctx.beginPath()
        ctx.moveTo(x, y)
        for (let s = 0; s < 8; s++) {
          x += 30 + rand() * 50
          y += (rand() - 0.4) * 50
          ctx.lineTo(x % w, y % h)
          if (x > w) ctx.moveTo(x % w, y % h)
        }
        ctx.stroke()
      }
      ctx.fillStyle = 'rgba(150,150,150,0.55)' // thin grout lines
      for (let c = 0; c < 2; c++) ctx.fillRect((c * w) / 2, 0, 2, h)
      for (let r = 0; r < 2; r++) ctx.fillRect(0, (r * h) / 2, w, 2)
    },
  },
  // 4" × 16" white tile in running bond with light grout (matches the walkthrough video).
  'subway-tile': {
    size: [0.406, 2 * 0.102],
    pixels: [1024, 512],
    draw(ctx, w, h, rand) {
      ctx.fillStyle = 'rgb(205,203,198)' // grout
      ctx.fillRect(0, 0, w, h)
      const grout = 6
      const rowH = h / 2
      for (let r = 0; r < 2; r++) {
        const shift = r === 0 ? 0 : w / 2
        for (let i = -1; i < 2; i++) {
          const x = shift + i * w
          const tone = 250 + Math.floor(rand() * 5)
          ctx.fillStyle = `rgb(${tone},${tone},${tone})`
          ctx.fillRect(x + grout / 2, r * rowH + grout / 2, w - grout, rowH - grout)
        }
      }
    },
  },
}

function drawGrain(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  rand: () => number,
) {
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.clip()
  const lines = 26
  for (let i = 0; i < lines; i++) {
    const gx = x + rand() * w
    const amp = 1 + rand() * 3
    const freq = 0.004 + rand() * 0.01
    const phase = rand() * Math.PI * 2
    ctx.strokeStyle = `rgba(70,50,30,${0.04 + rand() * 0.07})`
    ctx.lineWidth = 0.6 + rand() * 1.4
    ctx.beginPath()
    for (let yy = y; yy <= y + h; yy += 8) {
      const px = gx + Math.sin(yy * freq + phase) * amp
      if (yy === y) ctx.moveTo(px, yy)
      else ctx.lineTo(px, yy)
    }
    ctx.stroke()
  }
  // A few soft darker streaks for figure.
  for (let i = 0; i < 3; i++) {
    const sx = x + rand() * w
    const grad = ctx.createLinearGradient(sx - 6, 0, sx + 6, 0)
    grad.addColorStop(0, 'rgba(80,55,30,0)')
    grad.addColorStop(0.5, `rgba(80,55,30,${0.05 + rand() * 0.06})`)
    grad.addColorStop(1, 'rgba(80,55,30,0)')
    ctx.fillStyle = grad
    ctx.fillRect(sx - 6, y, 12, h)
  }
  ctx.restore()
}

/** Small deterministic PRNG so patterns look the same on every load. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function isPatternName(name: string): name is PatternName {
  return name in PATTERNS
}

export function makePatternTexture(name: PatternName, anisotropy: number): THREE.Texture {
  const p = PATTERNS[name]
  const canvas = document.createElement('canvas')
  canvas.width = p.pixels[0]
  canvas.height = p.pixels[1]
  const ctx = canvas.getContext('2d')!
  p.draw(ctx, canvas.width, canvas.height, mulberry32(1234))
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(1 / p.size[0], 1 / p.size[1])
  tex.anisotropy = anisotropy
  return tex
}
