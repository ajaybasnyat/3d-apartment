# Apartment 3D

A 3D walkthrough of an apartment built from its floor plan: Vite + React + React Three Fiber (three.js),
TypeScript. See [README.md](README.md) for controls and URL options, [SPEC.md](SPEC.md) for the design.

## Setting up and running (the person may be new to development)

When asked to set up, run or start the project, assume the person may not have a dev environment, and
explain each step plainly.

1. Check Node: `node -v`. The project needs **Node 20.19+ or 22.12+** (Vite 8).
   - Missing or too old on macOS: if `brew -v` works, offer `brew install node` (or `brew upgrade node`).
     Otherwise have them download and run the **LTS** installer from https://nodejs.org themselves (it is a GUI
     installer that asks for their password; you can't run it for them). Then they must open a **new**
     Terminal window (or restart Claude Code) so `node` and `npm` are found.
2. Install packages if `node_modules` is missing or `package.json` changed: `npm install`.
3. Start the dev server: `npm run dev` (run it in the background so the session stays usable), wait for the
   "ready" line, and give them http://localhost:5173. Tell them how to stop it (you stop the background task;
   from their own Terminal it's `Ctrl + C`).
   - If port 5173 is busy, another copy is probably already running: check before starting a second one.
4. Optional: the furniture panel's *Import from a screenshot or link* runs `claude -p` (Claude Code's own
   login, no API key). It works only while the dev server is running and Claude Code is installed and logged in.

Nothing needs a database, API keys or other services; `.env.local` is only for the optional API-key import mode.

## Commands

- `npm run dev`: dev server on http://localhost:5173
- `npm run build`: typecheck, then production build into `dist/`
- `npm run typecheck`: TypeScript only

## Conventions

- Units shown to the user are US customary (feet and inches); the scene works in meters internally.
- The look is stylized and low-poly (illustrated), not photoreal: no photo textures or backdrops.
- The follow-mode avatar is an 8-bit voxel girl (`src/scene/Avatar.tsx`); keep that style when changing her.
- The apartment model is `public/apartment.json` (feet); furniture lives in `src/furniture/`.
