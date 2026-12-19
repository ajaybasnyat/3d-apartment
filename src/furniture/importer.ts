import { addImportedStyle, CATALOG, furnitureType, type FurnitureStyle, type FurnitureType } from './catalog'
import { cleanParams } from './paramSpecs'

/** What the dev server's /api/furniture/import returns (Claude's structured answer). */
interface ImportAnswer {
  matched: boolean
  reason: string
  type: string
  base_style: string
  name: string
  params: { key: string; value: string }[]
  width_in: number
  depth_in: number
  height_in: number
  main_color: string
  accent_color: string
  notes: string
}

export interface ImportOutcome {
  type: FurnitureType
  style: FurnitureStyle
  base: FurnitureStyle
  matched: boolean
  reason: string
}

/** Whether the dev server can reach Claude; if not, what to do about it. */
export async function importerStatus(): Promise<{ configured: boolean; backend?: string; hint?: string }> {
  try {
    const res = await fetch('/api/furniture/import')
    if (!res.ok) return { configured: false, hint: 'The import endpoint isn’t available — run the app with npm run dev.' }
    return await res.json()
  } catch {
    return { configured: false, hint: 'The import endpoint isn’t available — run the app with npm run dev.' }
  }
}

/**
 * Sends a screenshot and/or a product link to the dev server, which asks Claude to match the item
 * to the library; the answer becomes a new style of that type, saved in this browser.
 */
export async function importFurniture(input: { image?: Blob; url?: string; note?: string }): Promise<ImportOutcome> {
  const image = input.image ? await shrink(input.image, 1568, 'image/jpeg', 0.9) : undefined
  const res = await fetch('/api/furniture/import', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      image: image && { mediaType: 'image/jpeg', data: image.split(',')[1] },
      url: input.url?.trim() || undefined,
      note: input.note,
      catalog: CATALOG.map((t) => ({
        id: t.id,
        name: t.name,
        category: t.category,
        colorNames: t.colorNames,
        params: t.params,
        styles: t.styles.map((s) => ({ id: s.id, name: s.name, size: s.size, p: s.p })),
      })),
    }),
  })
  const body = (await res.json().catch(() => ({}))) as { result?: ImportAnswer; image?: string; error?: string }
  if (!res.ok || !body.result) throw new Error(body.error ?? `Import failed (${res.status})`)

  const answer = body.result
  const type = furnitureType(answer.type)
  if (!type) throw new Error(`Claude picked an unknown type "${answer.type}"`)
  const base = type.styles.find((s) => s.id === answer.base_style) ?? type.styles[0]
  const inches = (v: number, fallback: number, min = 4) => (Number.isFinite(v) && v > 0 ? Math.min(240, Math.max(min, Math.round(v))) : fallback)
  const hex = (c: string, fallback: string) => (/^#[0-9a-f]{6}$/i.test(c.trim()) ? c.trim().toLowerCase() : fallback)
  const thumbSource = input.image ?? (body.image ? await (await fetch(body.image)).blob() : undefined)

  const style: FurnitureStyle = {
    id: `imp-${Date.now().toString(36)}`,
    name: answer.name.trim().slice(0, 60) || `Imported ${type.name.toLowerCase()}`,
    size: [
      inches(answer.width_in, base.size[0], type.flat ? 12 : 4),
      inches(answer.depth_in, base.size[1], type.flat ? 12 : 4),
      type.flat ? base.size[2] : inches(answer.height_in, base.size[2]),
    ],
    colors: [hex(answer.main_color, base.colors[0]), hex(answer.accent_color, base.colors[1])],
    finish: base.finish,
    p: { ...base.p, ...cleanParams(type.params, answer.params) },
    imported: {
      source: input.url?.trim() || 'screenshot',
      thumbnail: thumbSource ? await shrink(thumbSource, 160, 'image/jpeg', 0.8).catch(() => undefined) : undefined,
      notes: answer.notes,
    },
  }
  addImportedStyle(type.id, style)
  return { type, style, base, matched: answer.matched, reason: answer.reason }
}

/** Scales an image down to fit `max` pixels on its long side; returns a data URL. */
async function shrink(blob: Blob, max: number, type: string, quality: number): Promise<string> {
  const bitmap = await createImageBitmap(blob)
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const ctx = canvas.getContext('2d')!
  // JPEG has no transparency: put cut-out product shots on white.
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas.toDataURL(type, quality)
}
