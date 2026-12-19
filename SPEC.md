# Apartment 3D — Spec

## Vision

Users provide data about an apartment — primarily a floor plan, optionally photos and walkthrough
videos — and get a 3D space they can walk through to get a feel for what it's like to be there.
The experience should feel **natural, cozy and relaxing**.

Future (not v0): furniture placement, time-of-day dynamic lighting, photo-realistic rendering,
reconstruction from video, accounts, deployment.

## Prototype (v0) goals

- Runs locally (`npm run dev`). No backend, accounts or deployment.
- Built around one real apartment (the owner's), from a floor plan screenshot with measurements.
- Three camera modes: **first person**, **third person (cutaway)**, **dollhouse**.
- Minimal but warm visuals, built on a foundation that scales to realism.

### Out of scope for v0

Automatic wall detection from images, video/photogrammetry reconstruction, furniture,
dynamic lighting, multiple apartments, server-side uploads.

## Architecture

```
Floor plan image ─┐
Photos ───────────┼──▶  Apartment model (JSON)  ──▶  Scene builder  ──▶  Viewer (3 camera modes)
Video (later) ────┘
```

All inputs are converted into one **canonical apartment model**. The renderer only knows
about the model, never the raw inputs. New input types (video, auto-detection) or features
(furniture, lighting) extend the model rather than the pipeline.

### Apartment model (draft v1)

All units in **meters**. 2D plan coordinates: `x` right, `y` down the plan (maps to 3D `x` / `z`).

```jsonc
{
  "version": 1,
  "name": "My apartment",
  "ceilingHeight": 2.6,
  "source": {
    "floorPlanImage": "plan.png",
    "pixelsPerMeter": 85.3,          // from 2-point calibration
    "origin": [120, 64]              // image pixel that maps to (0,0)
  },
  "walls": [
    { "id": "w1", "start": [0, 0], "end": [5.2, 0], "thickness": 0.15 }
  ],
  "openings": [
    // offset = distance along the wall from its start to the opening's near edge
    { "id": "d1", "type": "door",   "wallId": "w1", "offset": 1.2, "width": 0.9, "height": 2.1 },
    { "id": "n1", "type": "window", "wallId": "w1", "offset": 3.0, "width": 1.4, "height": 1.3, "sillHeight": 0.9 }
  ],
  "rooms": [
    {
      "id": "living",
      "name": "Living room",
      "polygon": [[0, 0], [5.2, 0], [5.2, 4.0], [0, 4.0]],
      "floorMaterial": "oak",
      "wallMaterial": "warm-white"
    }
  ],
  "materials": {
    "oak":        { "color": "#b08a5a", "roughness": 0.6 },
    "warm-white": { "color": "#f3ede4", "roughness": 0.9 }
    // later: "map": "textures/oak.jpg", "normalMap": ..., "repeat": [1, 1]
  },
  "spawn": { "position": [2.0, 2.0], "facing": 90 }
}
```

## Tech stack

| Layer      | Choice                                   |
|------------|------------------------------------------|
| Build      | Vite + TypeScript                        |
| 3D         | Three.js via React Three Fiber + drei    |
| Openings   | Wall segments built around openings (or `three-bvh-csg` if needed) |
| Collision  | Simple 2D segment collision against walls (upgrade to physics later if needed) |
| State      | Zustand (camera mode, loaded model)      |

## Rendering foundation (do now, so realism is an upgrade not a rewrite)

- Real-world meter scale everywhere.
- Physically based materials (`MeshStandardMaterial`), sRGB color management, ACES/AgX tone mapping.
- Proper UVs on walls/floors in world units (1 UV unit = 1 m) so textures drop in later.
- Materials defined by ID in the model, separate from geometry.

### "Cozy" baseline (cheap, included in v0)

- Warm hemisphere + ambient light, soft directional "window" light.
- Ambient occlusion (SSAO/N8AO postprocessing).
- Gentle tone mapping, slightly warm white balance.
- Smooth, eased camera movement; comfortable speed and eye height (~1.6 m).

### Deferred upgrades

Photo textures, HDRI environment lighting, baked lightmaps, soft shadows, reflections,
time-of-day sun.

## Camera modes

1. **First person** — WASD + mouse look (pointer lock), eye height 1.6 m, collides with walls,
   passes through door openings.
2. **Third person** — small avatar, camera follows behind on a spring arm; walls between
   camera and avatar fade/hide so the interior stays visible.
3. **Dollhouse** — orbit camera around the whole apartment, ceilings hidden, camera-facing
   walls cut down to a low height. Click a room to jump into first person there.

Switch modes with keys `1` / `2` / `3` and an on-screen toggle; transitions are animated.

## Milestones

- **M0 — Scaffold:** Vite + R3F app, model types, load a model JSON from `public/`.
- **M1 — Geometry:** hand-authored JSON for the real apartment → walls (with door/window
  openings), floors, ceilings; viewed in dollhouse mode. *First visual check against the plan.*
- **M2 — First person:** pointer-lock controls, wall collision, spawn point.
- **M3 — Third person + cutaway:** avatar, follow camera, wall fading; dollhouse wall cut-down.
- **M4 — Cozy pass:** lighting, AO, tone mapping, materials/colors chosen to match photos.
- **M5 — Tracing tool:** 2D editor over the floor plan image — scale calibration, draw walls,
  place doors/windows, outline rooms, export model JSON. *This is the first step towards
  user-provided data.*

## Video input (post-v0 roadmap)

Principle: **the floor plan is the source of truth for geometry; video supplies appearance.**
Phone-video reconstruction is not accurate enough to be the source of measurements, but it
captures what the space looks like far better than a plan.

1. **Frames → appearance (easy):** extract sharp, well-spaced frames with ffmpeg; use a vision
   model to tag room, floor type, wall color, door/window style, rough ceiling height; write the
   results into the model's `materials` / room assignments.
2. **Gaussian splat "photo mode" (moderate):** reconstruct the video into a Gaussian splat
   (COLMAP/GLOMAP poses + gsplat/Nerfstudio, or an external app such as Polycam, Luma or
   Postshot), render it in Three.js (e.g. Spark), aligned to the floor-plan model. The plan model
   stays invisible underneath for collision and navigation.
3. **Automatic geometry from video (research-grade):** VGGT / MASt3R point cloud → layout
   model such as SpatialLM → walls/doors/windows → apartment model JSON. Fragile; a
   fallback when no floor plan exists, not the main path.

## Decisions / defaults

- Units: models are authored in **feet** (`"units": "ft"`); the engine converts to meters on load
  and the UI shows feet/inches.
- Ceiling height: **9 ft** for this unit (estimated from the walkthrough video), editable per model.
- Doors: hinge side and swing direction traced from the plan's door arcs. Bedroom and bath doors
  are shown open; closets and the front door closed (closed doors are solid).
- The real unit is a **mirror image** of the S1 floor plan (kitchen/fridge sides in the video are
  flipped). The model is traced from the plan as drawn and `"mirror": true` flips it on load.
- Plan calibration for S1: 17.3 px/ft, origin at pixel (362, 237), from the room dimensions on the plan.

## Status

- [x] M0 — Scaffold
- [x] M1 — Geometry, dollhouse view, floor-plan overlay (`?plan=1&view=top&cut=0` checks alignment)
- [x] M2 — First person: WASD + mouse look, wall collision, ceiling, animated mode transitions,
  double-click the floor in the dollhouse to walk from there, Juliet balcony railing
- [x] M3 — Third person ("Follow", key 2): avatar, spring-arm camera kept inside the apartment,
  walls between camera and avatar fade; walk/follow switch in place; wider FOV on foot
  - Avatar (src/scene/Avatar.tsx): an 8-bit style girl made of blocks (a voxel grid, 29 blocks tall), 5 ft
    (1.52 m), brown skin, slim proportions. Small 6×7×6 head (about a quarter of her height) with the hair painted onto
    its voxels like a sprite, so it adds no bulk: one very dark brown (almost black), a straight fringe, strands
    framing a 4-wide face; only the ends below the jaw are a thin extra layer, flush and even, cut straight at the
    shoulders. Pixel
    eyes with a glint, blush, a little mouth; short neck; plain t-shirt, jeans, white sneakers. Flat palette, flat
    shading; each body part is one merged mesh with vertex colours. Stiff toy-like stride, a little waddle, sway,
    blinking. The follow camera looks at 1.2 m.
- [x] M4 — Cozy pass: procedural oak planks, subway tile and cabinet-door seams; baseboards,
  door/window casings and sills; window frames; shaker doors with black knobs (open/closed per
  door, with collision); recessed lights; colours tuned against the walkthrough video
## Roadmap (from 2026-12-15): make this one apartment as good as possible

User uploads (tracing tool, video/photo ingestion) are **postponed**. Each step is done on its
own and tested by the user before the next starts.

- [x] R1 — Quick wins: modelled, low-poly view out of the windows (`surroundings` in the model:
  unit 477, 4th floor of a 5-storey block; U-shaped courtyard garden (pergola, lawns,
  birches) between 6-storey wings; a paver motor court looping round a planted island with a
  boardwalk; then the street, two-storey parking deck, tree line. Layout measured off the leasing site
  map (1 map px ≈ 0.4 ft), style and planting from the architect's courtyard rendering; see
  src/scene/Exterior.tsx); accuracy pass: lighter oak base cabinets, 4"×16" backsplash tile,
  cleaner white walls. Scanned photo textures and a photo backdrop were tried and rejected:
  the look stays illustrated (flat colours, procedural patterns, low-poly models).
- [x] R2 — Real fixtures, low-poly and built in code (src/scene/fixtureModels.ts; fixtures take a
  `kind`, `front`, `segments` and `options` in the model): kitchen cabinet runs with drawers,
  dishwasher, sink + gooseneck faucet, slide-in range, over-range microwave, side-by-side fridge
  with dispenser, pantry; stacked washer/dryer; vanity with a real (planar-reflector) mirror,
  toilet, towel bar, alcove tub with marble-look surround, niche, black trim and curved rod;
  bedroom ceiling fan, wire closet shelf + rod, mud nook with hooks, living-room blinds, ceiling
  vents, outlets, switches, thermostat; door levers instead of knobs. All matched to the video.
  Second pass (1 fps through both videos): recessed stainless kitchen bowl and vanity bowl
  (counters are cut around them), centred vanity sink and mirror, toilet centred between vanity
  and tub with the towel bar over it, black-glass microwave with keypad, centred cooktop rings,
  grey open-shelf niches in the bedroom and behind the bath door, robe hooks, bypass closet
  doors with a white melamine tower/rod system, wire shelf moved to the coat closet.
  Third pass: living window sill raised to 3'3" so its trim clears the counter (as in the video);
  Juliet railing bolted to the outside of the wall on brackets over a threshold ledge (and the
  same on the neighbours' facades).
  Surroundings from a Google Maps aerial (data/site-aerial.png, registered to the site map by
  the deck): a line of tall pines along the deck's east side, a clay/pine-straw bank down to a
  lower two-lane road with utility poles, a band of autumn woods across it (not a forest right
  behind the deck), Embassy Row NE to the north, the drive and small white building to the south.
  No hills: a wider aerial (data/site-aerial-wide.png) shows woods running deep across
  Peachtree Dunwoody Rd, but from the window (video) it reads as one tall line of treetops over
  the deck with sky straight above: so it is a single shallow, tall band (pines 21-27 m), no deep
  forest, no hills, and no distant buildings (the few nearby ones hide behind that tree line).
- [ ] R3 — Lighting: progressive path-traced "photo mode" when idle; first day/night toggle
  - [x] Real lights and day/night (src/scene/lighting.ts store; N / L keys, panel buttons,
    ?time=night, ?lights=0). Recessed cans are `can-light` fixtures, placed from the user's screenshots:
    a bigger one where the hall opens to the kitchen/living room, four small ones evenly down the
    hall, one in the middle of the living room (off in the video), plus laundry and closets; the
    bathroom has no ceiling can but a `vanity-light` bar over the mirror: trim ring + lens that glows (lamp material, bloom) and
    a downward spot light each; the bedroom fan's dome is a point light. Day: low ESE morning sun
    through the east windows (floor patches as in the video). Night: deep-blue sky and haze,
    faint moonlight, the room lit by its own lights. Long thin exterior strips are now built in
    20 m lengths (a 600 m road line was smearing a dotted line across rooms).
  - [x] Times of day and window-driven daylight (src/scene/timeOfDay.ts, fillLight.ts): morning,
    afternoon, evening, night (T, panel, ?time=). The sun is placed for Atlanta (33.75°N) on
    today's date, except morning, which uses a spring/autumn sun about an hour after sunrise (due
    east, low, straight into the east-facing windows and across to the back wall), afternoon
    ≈ 2.5 h after (sun behind the building, courtyard in its shade), evening ≈ half an hour
    before sunset (golden sky); the panel shows the local clock time. Indoor ambient light is
    no longer uniform: a floor-grid diffusion (windows and lamps as sources, walls and shut doors
    blocking, light fading as it spreads) gives each spot its daylight and lamp bounce, so the
    windowless bedroom, hall and bathroom are darker than the living room unless their lights
    are on; it re-solves when doors open or close. Interior materials sample it in a shader
    patch (each face of a wall samples the room it faces; indoors the environment map adds no soft light, so walls and ceilings match whichever way they face, and reflections are scaled to the room's light); the scenery has its own sky/ground
    light and now casts and receives sun shadows (4096 map over the apartment and courtyard).
  - [x] Sun only indoors through the glass: interior shaders test whether the line to the sun
    passes through a window or glass door, so low sun can't leak past thin geometry.
  - [ ] Path-traced photo mode
- [ ] R4 — Interactivity: clickable doors, light switches, blinds; time of day (windows face east)
  - [x] Swing doors (pulled forward after R2 review): E or a captured click opens/closes the door
    in view within reach; a click in the dollhouse. Leaves swing smoothly; collision follows
    (src/scene/doors.ts store, doorInteraction.ts). The front door stays shut (nothing outside).
  - [x] Bypass closet doors: each leaf slides along its track when used (E / click, as for swing
    doors); using one while the other is open sends the other home first. State in doors.ts
    (slideState / slideLeaf); ?open=bedroom-closet-doors:left|right|shut.
  - [x] Time of day (done with R3 lighting: morning, afternoon, evening, night)
  - [x] Juliet balcony slider: a fixed glass panel on the outer track and an operating one on
    the inner track (pull on the jamb side) that slides across in front of it when used; starts
    shut (sliders default to closed). ?open=balcony-slider starts it open.
  - [x] Blinds: E / click steps the living-room blind raised → half down → down → slats shut,
    animating the slats (instanced; stacked flat when raised). Daylight through that window scales
    with how much it covers and the slat setting; shut slats also stop the direct sun (sun mask).
    ?open=living-blinds:0…3. (Individual light switches dropped for now.)
- [ ] R5 — Furniture: people furnish and decorate the space themselves
  - [x] Step 1: built-in library — 14 types (sofa, armchair, coffee / side / dining table, media
    console, bookshelf, rug, floor lamp, plant, bed, nightstand, dresser, chair, desk) with 3–8
    styles each, built in code in the same low-poly style (src/furniture/builders.ts, catalog.ts).
    Two colours per piece (swatches or any colour); size in inches. Dollhouse editing: add from the
    panel, click to select, drag on the floor (1" snap), rotate 45°, restyle, duplicate, delete.
    Saved in localStorage. Pieces cast shadows and take the interior fill light.
  - [x] Step 2a: snapping (src/furniture/snap.ts) — while dragging, sides parallel to a wall face (doorways
    excluded), a solid floor fixture or another piece snap flush when close, and line up with matching sides of
    nearby furniture, and its centre snaps onto another piece's centre lines (up to 6 m apart — a sofa
    facing the TV console, a table on a rug); rugs only snap flush to walls and rugs. Blue guide lines; Alt to place freely.
    "Close" is 8 screen pixels, between ½" and 3" on the floor, so zooming in allows fine adjustments.
  - [ ] Step 2b: show distances, warn about doors / walkways
  - [x] Library v2 (~120 styles): sofas 11, coffee tables 8, media consoles 7, new TV type (feet / pedestal / wall), rugs 10
    (windowpane, checkerboard, medallion), dining tables 8, chairs & stools 10 (counter stools with footrest, dining
    bench via back 'none'), desks 7, plants 9 (monstera, palm, cactus, trailing pothos, succulent bowl). A type or style
    can be `surface` (stands on the table / console / shelf under it): table lamps, TVs on stands, the two small plants.
  - [x] Catalog previews (src/furniture/thumbnails.ts): each style rendered from its real model by a small offscreen
    WebGLRenderer, one per frame, cached by type/style/colours/size; shown as a picture grid.
  - [x] Click-to-place: picking a style sets `placing` in the store; a ghost (blue outline, no light, not pickable)
    follows the pointer with the same snapping as a drag (table lamps aim at the tabletop under them). Click places,
    R / Shift+R rotate, Shift+click places another, Esc or right-click cancels; leaving the dollhouse cancels.
  - [x] Lamps as light sources: floor lamps and a new Table lamp type (gourd, stick, mushroom, globe) carry a warm
    point light (intensity 0 when off, so the light count never changes); the first 4 lit lamps cast shadows so light
    stops at walls; lamps don't cast shadows themselves. Lit fabric/paint shades and the bulb glow. Per-piece `off`
    flag; toggled in the editor or with E / click on foot (same hook as doors). Table lamps rise to the top of the
    surface piece (tables, nightstand, dresser, media, bookshelf, desk) or counter under them.
  - [ ] Step 3: walk mode — collide with furniture; move pieces while walking
  - [ ] Step 4: more decor and styles (wall art, curtains, lamps on tables, shelves of decor)
  - [x] Import from a screenshot or product link (local dev; default route is the local Claude Code CLI,
    `claude -p` with --json-schema and only the Read tool; FURNITURE_IMPORT_BACKEND=api uses the Claude API): a Vite dev-server endpoint sends the picture
    (or the page's product image + title/description/product data) and the library's types, styles and
    shape options to Claude, which answers in a fixed JSON shape (structured output): type, base style,
    shape options, size, colours, name. The browser validates it and saves a new style (localStorage,
    "My imports"). Approximate by design: pieces are drawn by the library's builders, not modelled from
    the photo. Shop links often block fetching — screenshots work best.
- [ ] Later — the tracing tool and user uploads

## Open questions

- None blocking. Dimensions not on the plan (ceiling, sills, cabinet heights) are best guesses
  from the video; the user can't measure on site.

## Dev machine

Ryzen 5 5600X, 32 GB RAM, RTX 3070 (8 GB VRAM). Local splat training is feasible later
(apartment scale, possibly with downscaled frames to fit 8 GB).
