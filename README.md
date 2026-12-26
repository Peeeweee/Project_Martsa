# Martsa!™ — 3D Marching Band & Drum & Lyre Corps Choreography Studio

**Martsa!** is a real-time **3D Marching Band, Philippine Drum & Lyre Corps (DLC), and Show Choreography Studio** built with **React 19, TypeScript, Three.js, Vite, Tailwind CSS v4, and Zustand**. Designed for band directors, drill writers, choreographers, and student marchers to design formations, time choreography to music, preview full shows in 3D, and practice individual spots in first-person POV.

---

## Core Studio Workflow

### Front Door & Step 00 · Drill Blueprint
- **Interactive 3D Stadium Landing & Private Account Sign-In:** Sign in or create a private studio account backed by **Supabase Auth + Row Level Security (RLS)**, or continue locally with full offline support.
- **Band Drill Blueprint:** Configure your **Marching Band Name**, Drill Title, Purpose (`Competition`, `Fiesta / Street Parade`, `Practice`, `Halftime`, `Exhibition`, `Draft`), Venue Layout, and Field Marker Style with a live 3D arena preview.
- **Instant File & Drill Loading:** Open existing drills or import `.martsa.json` backup files directly from setup or `01 Roster`.

### 01 · Ensemble Roster
- Full instrument & section builder covering **Brass, Woodwinds, Percussion, Philippine Drum & Lyre (Bell Lyre, Tri-Tom, Bombo, Marimba, Table Lyre), Color Guard, Majorettes, Props Crew, Leadership, and Custom Instruments**.
- Live 120 BPM parade preview, quick band presets (`PH Drum & Lyre`, `Small Drumline & Guard`, `Medium Marching Band`, `Full Marching Band`), and **10-Minute Demo Showdown** loaders.
- **Spontaneous New Member Flow:** Add late-joining band members mid-show from `02 Stage` (`+ New Members`), see unplaced alerts on the field, and auto-fill them cleanly into matching instrument lines.

### 02 · 3D Stage Choreography Studio
- **True 3D HiDPI Arena Engine (`Three.js`):** Renders all venue layouts (**Football Field** mowed turf, **Indoor Gym** hardwood court, **Street Parade** asphalt, **Open Stage** deck) with selectable **Golden / Midday / Night** lighting, 360° Orbit & Tilt, and elevated double-sided yard/side markers.
- **Adaptive 3D Marchers:** Realistic uniformed figures with instrument rigs, bass drums facing sideways, per-player or group **Male / Female** 3D model toggle, and animated equipment actions (`Horns Up`, `Flag Toss`, `Baton Twirl`, `Kneel`, `360° Spin`, `Drum Feature`, `Final Salute`).
- **Precision Choreography Tools:**
  - **Follow Trail (Exact S-Path):** Players stay put until you drag the cyan Leader — followers trace the exact `S`-curve turns without taking shortcuts, with **`Connect Row`**, **`Connect Col`**, **`Selected`**, **`Whole Band`**, and **`Stop Trail & Free Band (Next Set)`**.
  - **Connected Snake Chain:** Live Head-to-Tail chain with adjustable spacing, file width, and `Keep` / `Disconnect & Return`.
  - **Straighten Line (`— Row` | `| Col` | `⟋ Line`):** One-click line dressing from the floating selection bar, Inspector Drawer, Follow Trail, or Snake dock.
  - **14 Adaptive Shapes + Spell Word**, Group Transforms (`Rotate`, `Spacing`, `Flip`), `Snap Lines`, `Ghost Onion-Skin`, **8-to-5 Step-Size Heatmap**, Mid-Transition Crossing Auto-Fix, and Multi-Move Waypoints.
- **Docked CapCut-Style Audio Track:** Toggle `Track ▾` right in the bottom bar to scrub audio waveforms, drag Set dividers onto musical hits, mark beats, and adjust audio offset with zero UI overlap.

### 03 · Show Timeline & Simulation
- **60 FPS 3D Real View & Split-Screen Playback** with full 360° Orbit/Tilt and Cinema Presentation Mode.
- **CapCut-Style Audio Waveform & Beat-Timing Editor:** Decodes uploaded `MP3 / WAV / M4A / OGG` files into interactive waveforms, supports **YouTube IFrame URL sync** and built-in offline rehearsal tracks, draggable Set boundaries, yellow Beat Cut markers (`+ Mark Beat`), `Snap Set Here`, and Start Offset trimming.
- **Custom BPM Metronome, Tap Tempo & Offline Voice Caller** (`5, 6, 7, 8!`).
- **Export & Recording:** `.webm` video recording, JSON/encrypted `.martsa.json` backups, **Master Director Drill Packet (PDF)**, and **Master Production Sheet**.

### 04 · Player POV & 3D Eye-Level Mode
- **Hero 3D Eye-Level View + PiP Blimp + 360° Quad View:** Click any visible 3D bandmate, use the dropdown/arrows, or tap a neighbor in **Who's Around You** to step smoothly into their POV.
- **Whole-Number Marching Coordinates:** Plain-English 8-to-5 step instructions (`2 steps outside L 20-yd line`, `7 steps behind Back Hash`) and neighbor distances in clean whole steps (no confusing decimals).
- **1:1 Music-Synced Practice:** Play individual moves at `0.5×`, `0.75×`, or `1×` speed with continuous **Loop** synced directly to that Set's timestamp in the show music.
- **Student Dot Book & QR Share:** Printable personal dot sheets, practice checkboxes, personal notes, and instant Student Share Links / QR Codes (`?pov=CODE`).

---

## Per-Drill Saved Music & 10-Minute Showdown Demos
- **Strict Per-Drill Audio Isolation:** Every drill stores its own music configuration (`MP3/WAV` cached locally in browser `IndexedDB`, YouTube URL, direct audio URL, or built-in rehearsal synth) plus trim offset and beat markers. Creating a new drill starts with empty audio; switching drills restores only that drill's music.
- **4 Ready-to-Run 10-Minute Showdown Demos (34 Sets each):**
  - **Persis — Championship Showdown** (choreographed to the 5 musical acts & tempo shifts of *Persis* + synced audio)
  - **Grand Championship 10-Min Showdown** (Full 132-piece Marching Band + Front Pit)
  - **Sinulog & Musikahan 10-Min DLC Showdown** (Philippine Drum & Lyre Corps + Pit)
  - **Festival Halftime 10-Min Showcase** (50-piece Collegiate Band)

---

## Architecture, Privacy & Reliability
- **High-Capacity Local Persistence:** Zustand store backed by **IndexedDB** (`src/utils/idbStorage.ts`) with automatic migration from legacy `localStorage`, preventing 5 MB browser quota errors on large 34-Set shows.
- **Private Cloud Sync & Security:** Supabase Postgres schema (`supabase/migrations/001_private_drills.sql` & `002_profiles_and_analytics.sql`) with strict Row Level Security, tamper-proof plan triggers, optional **AES-256-GCM** encrypted `.martsa.json` exports, hardened Vite production builds (`sourcemap: false`), and anti-iframe security headers (`_headers`, `vercel.json`).
- **Crash Safety & Performance:** Wrapped in `<StudioErrorBoundary />` for graceful recovery; vendor-split production bundles (`three-vendor`, `react-vendor`, `icons-vendor`) keep the main app chunk compact (`~86 kB` gzipped).
- **PWA & Mobile Ready:** Installable PWA with Martsa! Vermilion-orange brand icons (`favicon.svg`, `favicon.ico`, `apple-touch-icon.png`) and Capacitor configuration (`capacitor.config.ts`) for Android/iOS packaging.

---

## Tech Stack
- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4
- **3D Graphics:** Three.js (`BandScene3D`, `MarcherRig`)
- **State & Storage:** Zustand + IndexedDB (`idbStorage.ts`, `showAudio.ts`)
- **Backend / Cloud Auth (Optional):** Supabase Auth & Postgres RLS
- **Testing & Quality:** Vitest (`npm test`), Oxlint (`npm run lint`), TypeScript (`tsc -b`)

---

## Getting Started

### 1. Install & Run Locally
```bash
npm install
npm run dev
```

### 2. Optional Cloud Sync (Supabase)
Create a git-ignored `.env.local` in the project root:
```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```
Run the SQL migrations in `supabase/migrations/` (`001_private_drills.sql` and `002_profiles_and_analytics.sql`) in your Supabase SQL Editor.

### 3. Available Scripts
| Command | Description |
| :--- | :--- |
| `npm run dev` | Start the local Vite development server |
| `npm run build` | Type-check (`tsc -b`) and build hardened production bundle |
| `npm run lint` | Run `oxlint` across all TypeScript/React files |
| `npm test` | Run Vitest unit test suite |
| `npm run preview` | Preview the production build locally |
| `npm run app:build` | Build web assets and sync to Capacitor native mobile project |

---

## License
All Rights Reserved — see [LICENSE](./LICENSE) for details.
