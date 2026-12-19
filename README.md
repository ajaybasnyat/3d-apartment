# Apartment 3D

3D walkthrough of an apartment generated from its floor plan. See [SPEC.md](SPEC.md) for the plan.

## Run

```
npm install
npm run dev
```

Then open http://localhost:5173.

Controls: `1` walk, `2` follow (third person), `3` dollhouse, `T` next time of day (morning,
afternoon, evening, night), `L` lights on / off (also buttons in the panel).

- On foot: click to capture the mouse, WASD/arrows to move, Shift to go faster, Esc to free the mouse,
  E (or a click) to open or close the door you're facing.
- Follow: walk as an 8-bit style girl (5 ft); the mouse swings the camera around her; scroll to zoom in and out.
- Dollhouse: drag to orbit, scroll to zoom, double-click the floor to walk from there, click a door to open or close it.
- Furniture (dollhouse): the right-hand panel shows a rendered picture of every style. Pick one and it follows the
  pointer over the floor (snapping, see below): click to put it down, `R` rotates it first, `Shift`+click places
  another, `Esc` or right-click cancels. Drag a placed piece to move it,
  click it to change style, size (inches), colours, rotation.
  Floor and table lamps give real light; switch one with the button in its panel, or by looking at it and pressing
  `E` (or clicking) on foot. A table lamp stands on whatever table, nightstand, dresser or counter it's dragged onto.
  While dragging, a piece's sides snap flush to walls, counters and
  other furniture, line up with neighbouring pieces and centre on other pieces up to ~20 ft away (blue guide lines; hold `Alt` to place freely); `R` / `Shift+R` rotate 45°, `Delete` removes, `Esc` deselects.
  The layout is saved in the browser (localStorage).
- Importing furniture (dev server only): in the furniture panel, **Import from a screenshot or link** — paste a
  screenshot (Ctrl+V), drop or choose an image, or give a product link, plus optional notes (size, material). The dev
  server asks Claude (Opus) to match it to the library: type, closest style, shape options, size in inches and colours.
  The result is saved as a new style under **My imports** and dropped into the room.
  By default it runs the Claude Code CLI headless (`claude -p`) with your Claude Code login — no API key needed; the
  picture goes to a temp folder that it may only Read. To use the Claude API instead, put
  `FURNITURE_IMPORT_BACKEND=api` and `ANTHROPIC_API_KEY=…` in `.env.local` (git-ignored; read only by the dev server).
  Many shop sites block automated fetches, so screenshots are the reliable route. Code: `server/furnitureImport.ts`,
  `src/furniture/importer.ts`, shape options in `src/furniture/paramSpecs.ts`.

URL options:

| Option     | Effect                                                    |
|------------|-----------------------------------------------------------|
| `plan=1`   | Show the floor plan image                                 |
| `view=top` | Straight-down orthographic view (pair with `plan=1`)       |
| `cut=0`    | Keep all walls full height                                |
| `ui=0`     | Hide the panel and walk prompt (clean screenshots)        |
| `open=a,b` | Start with those doors open (ids from the model, e.g. `coat-closet-door`, `balcony-slider`); for the sliding closet doors `bedroom-closet-doors:left`, `:right` or `:shut`; for the blind `living-blinds:0` (raised) to `:3` (slats shut) |
| `mode=walk` / `mode=follow` | Start on foot, first or third person     |
| `time=…`  | Start at `morning` (default), `afternoon`, `evening` or `night` |
| `lights=0` | Start with the lights off                                 |
| `at=x,y,f[,p]` | Start walking at x,y feet (as shown) facing f degrees, looking p degrees up (− down) |
| `furniture=demo` | A sample furnished layout (not saved over yours)            |
| `furniture=all:sofa` | Every style of one furniture type, set out in front of the building (any type id from `src/furniture/catalog.ts`) |
| `select=N` | Start with the Nth piece selected                         |
| `cam=x,h,y,tx,th,ty` | Start the dollhouse camera at x,h,y looking at tx,th,ty (feet, as shown) |

## Layout

- `public/apartment.json` — the apartment model (walls, openings, fixtures, materials), in feet.
- `public/floorplan.png` — the source floor plan, used for the overlay.
- `src/model/` — model types and loading (unit conversion, mirroring, defaults).
- `src/scene/` — 3D scene: wall/fixture geometry, materials, lighting, viewer.
- `src/furniture/` — the furniture library (parametric low-poly builders and the catalog of styles), the saved layout, the
  pieces in the scene (select / drag) and the side panel.
- `data/` — raw inputs (walkthrough videos and extracted frames are git-ignored).
