import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import {
  CATALOG,
  CATEGORIES,
  furnitureStyle,
  furnitureType,
  getImported,
  importedStyles,
  onImportedChange,
  removeImportedStyle,
  standsOnSurface,
  stylesOf,
  SWATCHES,
  type FurnitureStyle,
  type FurnitureType,
} from './catalog'
import { useThumbnail } from './thumbnails'
import { importerStatus, importFurniture, type ImportOutcome } from './importer'
import {
  cancelPlacing,
  clearFurniture,
  duplicatePiece,
  removePiece,
  restylePiece,
  rotatePiece,
  selectPiece,
  startPlacing,
  toggleLamp,
  updatePiece,
  useFurniture,
  type Piece,
} from './store'

/** 84 → 7'0" */
export function feetInches(inches: number): string {
  const t = Math.round(inches)
  return `${Math.floor(t / 12)}'${t % 12}"`
}

function useImported() {
  return useSyncExternalStore(onImportedChange, getImported)
}

/**
 * A size field in inches. While it's being edited it keeps its own text, so it can be cleared or
 * half-typed; each valid number is applied straight away (the piece resizes as you type), and
 * leaving it empty or invalid puts back the size it had before editing.
 */
function SizeInput({ value, min, onCommit }: { value: number; min: number; onCommit: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const before = useRef(value)
  const valid = (text: string) => text.trim() !== '' && Number.isFinite(Number(text)) && Number(text) > 0
  return (
    <input
      type="number"
      min={min}
      max={240}
      value={draft ?? value}
      onFocus={(e) => {
        before.current = value
        setDraft(e.target.value)
      }}
      onChange={(e) => {
        setDraft(e.target.value)
        if (valid(e.target.value)) onCommit(Math.min(240, Number(e.target.value)))
      }}
      onBlur={(e) => {
        if (!valid(e.target.value) && value !== before.current) onCommit(before.current)
        setDraft(null)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
      }}
    />
  )
}

/** The furniture side panel in the dollhouse view: the catalog, or the selected piece's settings. */
export function FurniturePanel() {
  const { pieces, selected, placing } = useFurniture()
  useImported()
  const piece = pieces.find((p) => p.id === selected)
  return (
    <div className="panel furniture-panel">
      {placing && <Placing type={placing.type} style={placing.style} />}
      {piece && !placing ? <Editor piece={piece} /> : <Catalog count={pieces.length} />}
    </div>
  )
}

/** Shown while a picked style follows the pointer, waiting to be put down. */
function Placing({ type: typeId, style: styleId }: { type: string; style: string }) {
  const type = furnitureType(typeId)
  if (!type) return null
  const style = furnitureStyle(type, styleId)
  return (
    <div className="placing">
      <Thumb type={type} style={style} />
      <div>
        <strong>Placing {style.name.toLowerCase().includes(type.name.toLowerCase()) ? style.name : `${style.name} ${type.name.toLowerCase()}`}</strong>
        <p className="hint">
          Click in the room to put it down · <kbd>R</kbd> rotates · <kbd>Shift</kbd>+click to place another · <kbd>Esc</kbd> or
          right-click cancels
        </p>
        <button className="link" onClick={cancelPlacing}>
          Cancel
        </button>
      </div>
    </div>
  )
}

/** A rendered preview of a style. */
function Thumb({ type, style }: { type: FurnitureType; style: FurnitureStyle }) {
  const url = useThumbnail(type, style)
  return url ? <img className="thumb" src={url} alt="" draggable={false} /> : <span className="thumb loading" />
}

const MINE = 'My imports'
type Tab = (typeof CATEGORIES)[number] | typeof MINE

function Catalog({ count }: { count: number }) {
  const [tab, setTab] = useState<Tab>('Living')
  const [open, setOpen] = useState<string | null>(null)
  const types = CATALOG.filter((t) => t.category === tab)
  const mine = importedStyles()
  return (
    <>
      <h1>Add furniture</h1>
      <Importer onDone={() => setTab(MINE)} />
      <div className="tabs">
        {[...CATEGORIES, ...(mine.length ? [MINE] : [])].map((c) => (
          <button key={c} className={c === tab ? 'active' : ''} onClick={() => setTab(c as Tab)}>
            {c}
            {c === MINE && ` (${mine.length})`}
          </button>
        ))}
      </div>
      {tab === MINE ? (
        <div className="catalog">
          {mine.map(({ type, style }) => (
            <div key={style.id} className="imported">
              <button className="imported-add" onClick={() => startPlacing(type.id, style.id)} title={style.imported?.notes}>
                <span className="imported-pics">
                  <Thumb type={type} style={style} />
                  {style.imported?.thumbnail && <img className="photo" src={style.imported.thumbnail} alt="" title="The picture it was made from" />}
                </span>
                <span>
                  <strong>{style.name}</strong>
                  <span className="muted">
                    {type.name} · {feetInches(style.size[0])} wide
                  </span>
                </span>
              </button>
              <button
                className="imported-remove"
                title="Remove from the library"
                onClick={() => {
                  if (confirm(`Remove “${style.name}” from your library? Pieces already placed switch to the first ${type.name.toLowerCase()} style.`))
                    removeImportedStyle(type.id, style.id)
                }}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="catalog">
          {types.map((t) => (
            <TypeRow key={t.id} type={t} open={open === t.id} onToggle={() => setOpen(open === t.id ? null : t.id)} />
          ))}
        </div>
      )}
      <p className="hint">
        Pick a style, then click in the room to put it down. Drag a placed piece to move it; click
        it to change it.
      </p>
      {count > 0 && (
        <p className="hint">
          {count} piece{count === 1 ? '' : 's'} placed, saved in this browser ·{' '}
          <button
            className="link"
            onClick={() => {
              if (confirm('Remove all furniture?')) clearFurniture()
            }}
          >
            clear all
          </button>
        </p>
      )}
    </>
  )
}

/** Make a library piece from a screenshot or a product link (Claude matches it to the library). */
function Importer({ onDone }: { onDone: () => void }) {
  const [expanded, setExpanded] = useState(false)
  const [image, setImage] = useState<Blob | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [url, setUrl] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<ImportOutcome | null>(null)
  const [status, setStatus] = useState<{ configured: boolean; backend?: string; hint?: string } | null>(null)
  const file = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (expanded && status === null) importerStatus().then(setStatus)
  }, [expanded, status])

  const pickImage = (blob: Blob | null) => {
    setImage(blob)
    setError(null)
    setDone(null)
    setPreview((old) => {
      if (old) URL.revokeObjectURL(old)
      return blob ? URL.createObjectURL(blob) : null
    })
  }

  // Ctrl+V anywhere pastes a screenshot (and opens the importer).
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const item = [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith('image/'))
      const blob = item?.getAsFile()
      if (!blob) return
      e.preventDefault()
      setExpanded(true)
      pickImage(blob)
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [])

  const run = async () => {
    setBusy(true)
    setError(null)
    setDone(null)
    try {
      const outcome = await importFurniture({ image: image ?? undefined, url, note })
      setDone(outcome)
      startPlacing(outcome.type.id, outcome.style.id)
      pickImage(null)
      setUrl('')
      setNote('')
      onDone()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  if (!expanded) {
    return (
      <button className="import-open" onClick={() => setExpanded(true)}>
        ＋ Import from a screenshot or link
      </button>
    )
  }
  return (
    <div className="importer">
      <div className="editor-head">
        <strong>Import a piece</strong>
        <button className="link" onClick={() => setExpanded(false)}>
          Close
        </button>
      </div>
      {status && !status.configured && <p className="import-error">{status.hint}</p>}
      <div
        className={`drop ${preview ? 'has-image' : ''}`}
        onClick={() => file.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          const f = [...e.dataTransfer.files].find((x) => x.type.startsWith('image/'))
          if (f) pickImage(f)
        }}
      >
        {preview ? (
          <>
            <img src={preview} alt="" />
            <button
              className="link"
              onClick={(e) => {
                e.stopPropagation()
                pickImage(null)
              }}
            >
              remove
            </button>
          </>
        ) : (
          <span>
            Paste a screenshot (<kbd>Ctrl</kbd>+<kbd>V</kbd>), drop an image, or click to choose one
          </span>
        )}
        <input ref={file} type="file" accept="image/*" hidden onChange={(e) => pickImage(e.target.files?.[0] ?? null)} />
      </div>
      <input className="text" placeholder="…or a product link (https://…)" value={url} onChange={(e) => setUrl(e.target.value)} />
      <input className="text" placeholder="Notes (optional): 84 in wide, velvet…" value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="modes">
        <button className="active" disabled={busy || (!image && !url.trim())} onClick={run}>
          {busy ? 'Matching… (up to a minute)' : 'Create piece'}
        </button>
      </div>
      {error && <p className="import-error">{error}</p>}
      {done && (
        <p className="hint">
          Added <strong>{done.style.name}</strong> ({done.type.name}, based on {done.base.name}) to your library —
          click in the room to place it.
          {!done.matched && <span className="import-error"> Not a close match: {done.reason}</span>}
          {done.style.imported?.notes && <> {done.style.imported.notes}</>}
        </p>
      )}
      <p className="hint">
        Sends the picture (or link) to {status?.backend === 'api' ? 'the Claude API' : 'Claude Code on this computer'} to
        match it to the library.
      </p>
    </div>
  )
}

function TypeRow({ type, open, onToggle }: { type: FurnitureType; open: boolean; onToggle: () => void }) {
  const styles = stylesOf(type)
  const { placing } = useFurniture()
  return (
    <div className={`type ${open ? 'open' : ''}`}>
      <button className="type-name" onClick={onToggle}>
        <Thumb type={type} style={styles[0]} />
        <span>{type.name}</span>
        <span className="muted">{styles.length} styles</span>
      </button>
      {open && (
        <div className="style-grid">
          {styles.map((s) => (
            <button
              key={s.id}
              className={placing?.type === type.id && placing.style === s.id ? 'active' : ''}
              onClick={() => startPlacing(type.id, s.id)}
              title={`${s.name}: ${s.size[0]}" × ${s.size[1]}"${type.flat ? '' : ` × ${s.size[2]}" high`}`}
            >
              <Thumb type={type} style={s} />
              <span className="style-name">
                {s.name}
                {s.imported && <em className="tag">imported</em>}
              </span>
              <span className="muted">
                {type.flat ? `${feetInches(s.size[0])} × ${feetInches(s.size[1])}` : `${feetInches(s.size[0])} wide`}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function Editor({ piece }: { piece: Piece }) {
  const type = furnitureType(piece.type)!
  const style = furnitureStyle(type, piece.style)
  const dims = type.flat ? (['Width', 'Length'] as const) : (['Width', 'Depth', 'Height'] as const)
  return (
    <>
      <div className="editor-head">
        <h1>{type.name}</h1>
        <button className="link" onClick={() => selectPiece(null)}>
          Done
        </button>
      </div>
      <label className="field">
        <span>Style</span>
        <select value={style.id} onChange={(e) => restylePiece(piece.id, e.target.value)}>
          {stylesOf(type).map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
              {s.imported ? ' (imported)' : ''}
            </option>
          ))}
        </select>
      </label>

      <div className="sizes">
        {dims.map((name, i) => (
          <label key={name} className="size">
            <span>{name}</span>
            <SizeInput
              min={type.flat ? 12 : 4}
              value={piece.size[i]}
              onCommit={(v) => {
                const size = [...piece.size] as Piece['size']
                size[i] = v
                updatePiece(piece.id, { size })
              }}
            />
            <span className="muted">in · {feetInches(piece.size[i])}</span>
          </label>
        ))}
      </div>

      {type.colorNames.map((name, i) =>
        // A rug drawn in one solid colour has no second colour to choose.
        type.flat && style.p.pattern === 'solid' && i === 1 ? null : (
          <div key={name} className="color-row">
            <span>{name}</span>
            <div className="swatches">
              {SWATCHES.map((c) => (
                <button
                  key={c}
                  className={piece.colors[i].toLowerCase() === c ? 'active' : ''}
                  style={{ background: c }}
                  title={c}
                  onClick={() => setColor(piece, i, c)}
                />
              ))}
              <input type="color" value={piece.colors[i]} title="Any colour" onChange={(e) => setColor(piece, i, e.target.value)} />
            </div>
          </div>
        ),
      )}

      {type.light && (
        <div className="modes">
          <button className={piece.off ? '' : 'active'} onClick={() => toggleLamp(piece.id)}>
            {piece.off ? 'Lamp is off · turn on' : 'Lamp is on · turn off'}
          </button>
        </div>
      )}
      {standsOnSurface(type, style) && <p className="hint">Drag it onto a table, nightstand, console, shelf or counter and it stands on top.</p>}
      <div className="modes">
        <button onClick={() => rotatePiece(piece.id, -45)} title="Rotate left">
          ⟲ 45°
        </button>
        <button onClick={() => rotatePiece(piece.id, 45)} title="Rotate right">
          ⟳ 45° <kbd>R</kbd>
        </button>
      </div>
      <div className="modes">
        <button onClick={() => duplicatePiece(piece.id)}>Duplicate</button>
        <button className="danger" onClick={() => removePiece(piece.id)}>
          Delete <kbd>Del</kbd>
        </button>
      </div>
      <p className="hint">
        Drag the piece to move it; it snaps to walls, counters and other furniture, and centres on other pieces (hold <kbd>Alt</kbd> to place freely) · <kbd>Shift</kbd>+<kbd>R</kbd> rotates the other way · <kbd>Esc</kbd> deselects
      </p>
    </>
  )
}

function setColor(piece: Piece, i: number, c: string) {
  const colors = [...piece.colors] as Piece['colors']
  colors[i] = c
  updatePiece(piece.id, { colors })
}
