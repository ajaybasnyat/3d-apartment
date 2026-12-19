import { useCallback, useEffect, useRef, useState } from 'react'
import { loadApartment } from './model/load'
import type { ResolvedModel } from './model/types'
import type { ViewMode, WalkStart } from './scene/CameraRig'
import { doorIsOpen, setBlind, setSlide, toggleDoor } from './scene/doors'
import { getLighting, nextTime, setLighting, useLighting } from './scene/lighting'
import { sunPosition, TIMES } from './scene/timeOfDay'
import { player } from './scene/movement'
import { Viewer } from './scene/Viewer'
import { FurniturePanel } from './furniture/FurniturePanel'
import { getFurniture, removePiece, rotatePiece, selectPiece, cancelPlacing, rotatePlacing } from './furniture/store'

const M_TO_FT = 1 / 0.3048
const LOCK_TARGET_ID = 'walk-start'

function formatFeet(meters: number): string {
  const totalInches = Math.round(meters * M_TO_FT * 12)
  return `${Math.floor(totalInches / 12)}'${totalInches % 12}"`
}

function spawnStart(model: ResolvedModel): WalkStart {
  return {
    position: model.spawn.position,
    // facing is degrees clockwise from plan-up; camera yaw is counter-clockwise.
    yaw: (-model.spawn.facing * Math.PI) / 180,
  }
}

// URL options: ?mode=walk|follow, ?at=x,y,facing, ?plan=1, ?view=top, ?cut=0, ?ui=0, ?open=… (see README).
const params = new URLSearchParams(window.location.search)
/** ?ui=0 hides the panel and walk card, for clean screenshots. */
const showUi = params.get('ui') !== '0'

export function App() {
  const [model, setModel] = useState<ResolvedModel | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [mode, setMode] = useState<ViewMode>(initialMode())
  const [walkStart, setWalkStart] = useState<WalkStart | null>(null)
  const [locked, setLocked] = useState(false)
  const [cutaway, setCutaway] = useState(params.get('cut') !== '0')
  const [showUnderlay, setShowUnderlay] = useState(params.get('plan') === '1')
  const [underlayOpacity, setUnderlayOpacity] = useState(0.6)
  /** The last on-foot view used, so double-clicking the floor returns to it. */
  const lastOnFoot = useRef<'walk' | 'follow'>(mode === 'follow' ? 'follow' : 'walk')
  const { time, lightsOn } = useLighting()

  useEffect(() => {
    loadApartment('/apartment.json').then(
      (m) => {
        // ?open=id,id starts those doors open (e.g. the coat closet); id:left or id:right slides
        // that leaf of a bypass closet door across.
        const open = new Set(params.get('open')?.split(',') ?? [])
        for (const w of m.walls) for (const o of w.openings) if (open.has(o.id) && !doorIsOpen(o)) toggleDoor(o)
        for (const f of m.fixtures) {
          // ?open=living-blinds:0…3 starts a blind raised / half / down / slats shut.
          if (f.kind === 'blinds') {
            for (let i = 0; i < 4; i++) if (open.has(f.id + ':' + i)) setBlind(f.id, i)
            continue
          }
          if (f.kind !== 'bypass-doors') continue
          if (open.has(f.id + ':left')) setSlide(f.id, -1)
          else if (open.has(f.id + ':right')) setSlide(f.id, 1)
          else if (open.has(f.id + ':shut')) setSlide(f.id, 0)
        }
        setModel(m)
        // ?at=x,y,facing[,pitch] starts walking there (feet, as shown on screen; angles in degrees).
        const at = params.get('at')?.split(',').map(Number)
        setWalkStart(
          at && (at.length === 3 || at.length === 4) && at.every(Number.isFinite)
            ? {
                position: [at[0] / M_TO_FT, at[1] / M_TO_FT],
                yaw: (-at[2] * Math.PI) / 180,
                pitch: ((at[3] ?? 0) * Math.PI) / 180,
              }
            : spawnStart(m),
        )
      },
      (e: Error) => setError(e.message),
    )
  }, [])

  /** Walk or follow, carrying on from wherever the person last was (or the front door). */
  const goOnFoot = useCallback(
    (next: 'walk' | 'follow') => {
      if (!model) return
      setWalkStart(
        player.valid ? { position: [player.x, player.z], yaw: player.yaw } : spawnStart(model),
      )
      lastOnFoot.current = next
      setLocked(false)
      setMode(next)
    },
    [model],
  )

  const goToPoint = useCallback((point: [number, number]) => {
    setWalkStart({ position: point })
    setMode(lastOnFoot.current)
  }, [])

  const showDollhouse = useCallback(() => {
    if (document.pointerLockElement) document.exitPointerLock()
    setLocked(false)
    setMode('dollhouse')
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return
      if (e.code === 'Digit1' && mode !== 'walk') goOnFoot('walk')
      if (e.code === 'Digit2' && mode !== 'follow') goOnFoot('follow')
      if (e.code === 'Digit3' && mode !== 'dollhouse') showDollhouse()
      if (e.code === 'KeyT') nextTime()
      if (e.code === 'KeyL') setLighting({ lightsOn: !getLighting().lightsOn })
      // Furniture editing (dollhouse), unless typing in the panel.
      const sel = getFurniture().selected
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement
      if (mode === 'dollhouse' && getFurniture().placing && !typing) {
        if (e.code === 'KeyR') rotatePlacing(e.shiftKey ? -45 : 45)
        if (e.code === 'Escape') cancelPlacing()
        return
      }
      if (mode === 'dollhouse' && sel && !typing) {
        if (e.code === 'KeyR') rotatePiece(sel, e.shiftKey ? -45 : 45)
        if (e.code === 'Delete' || e.code === 'Backspace') removePiece(sel)
        if (e.code === 'Escape') selectPiece(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [mode, goOnFoot, showDollhouse])

  if (error) return <div className="message">Failed to load apartment: {error}</div>
  if (!model || !walkStart) return <div className="message">Loading…</div>

  const b = model.bounds
  const onFoot = mode !== 'dollhouse'
  return (
    <>
      <div className="viewer">
        <Viewer
          model={model}
          mode={mode}
          walkStart={walkStart}
          cutaway={cutaway}
          showUnderlay={showUnderlay}
          underlayOpacity={underlayOpacity}
          lockSelector={`#${LOCK_TARGET_ID}`}
          onLockChange={setLocked}
          onFloorDoubleClick={goToPoint}
          topView={params.get('view') === 'top'}
        />
      </div>

      {onFoot && (
        <div id={LOCK_TARGET_ID} className={`walk-overlay ${locked ? 'hidden' : ''}`}>
          {showUi && (
            <div className="walk-card">
              <strong>{mode === 'walk' ? 'Click to look around' : 'Click to steer the camera'}</strong>
              <span>
                <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> to move · <kbd>Shift</kbd> to go
                faster
                {mode === 'follow' && <> · scroll to zoom</>}
              </span>
              <span>
                <kbd>E</kbd> or click opens and closes the door you're facing
              </span>
              <span>
                <kbd>Esc</kbd> frees the mouse · <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> switch views
              </span>
              <span>
                <kbd>T</kbd> time of day · <kbd>L</kbd> lights on / off
              </span>
            </div>
          )}
        </div>
      )}
      {mode === 'walk' && locked && <div className="crosshair" />}
      {showUi && mode === 'dollhouse' && <FurniturePanel />}

      {showUi && !(onFoot && locked) && (
        <div className="panel">
          <h1>{model.name}</h1>
          <p className="muted">
            {formatFeet(b.maxX - b.minX)} × {formatFeet(b.maxY - b.minY)} · ceiling{' '}
            {formatFeet(model.ceilingHeight)}
          </p>
          <div className="modes">
            <button className={mode === 'walk' ? 'active' : ''} onClick={() => goOnFoot('walk')}>
              Walk <kbd>1</kbd>
            </button>
            <button className={mode === 'follow' ? 'active' : ''} onClick={() => goOnFoot('follow')}>
              Follow <kbd>2</kbd>
            </button>
            <button className={mode === 'dollhouse' ? 'active' : ''} onClick={showDollhouse}>
              Dollhouse <kbd>3</kbd>
            </button>
          </div>
          <div className="modes">
            {TIMES.map((t) => (
              <button key={t} className={time === t ? 'active' : ''} onClick={() => setLighting({ time: t })} title={sunPosition(t).clock}>
                {t[0].toUpperCase() + t.slice(1)}
              </button>
            ))}
          </div>
          <p className="muted">
            {sunPosition(time).clock} in Atlanta · <kbd>T</kbd> next
          </p>
          <div className="modes">
            <button className={lightsOn ? 'active' : ''} onClick={() => setLighting({ lightsOn: !lightsOn })}>
              Lights {lightsOn ? 'on' : 'off'} <kbd>L</kbd>
            </button>
          </div>
          {!onFoot && (
            <>
              <label>
                <input
                  type="checkbox"
                  checked={cutaway}
                  onChange={(e) => setCutaway(e.target.checked)}
                />
                Cut away front walls
              </label>
              {model.underlay && (
                <label>
                  <input
                    type="checkbox"
                    checked={showUnderlay}
                    onChange={(e) => setShowUnderlay(e.target.checked)}
                  />
                  Show floor plan
                </label>
              )}
              {model.underlay && showUnderlay && (
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={underlayOpacity}
                  onChange={(e) => setUnderlayOpacity(+e.target.value)}
                />
              )}
              <p className="hint">
                Drag to orbit · right-drag to pan · scroll to zoom
                <br />
                Double-click the floor to walk from there
                <br />
                Click a door to open or close it
                <br />
                Click furniture to change it
              </p>
            </>
          )}
        </div>
      )}
    </>
  )
}

function initialMode(): ViewMode {
  const m = params.get('mode')
  return m === 'walk' || m === 'follow' ? m : 'dollhouse'
}
