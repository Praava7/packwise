# PackWise — Specification Blueprint

## Product Vision
Dual-purpose, mobile-first, local-first Progressive Web App (PWA) for visual wardrobe management and weather-aware round-trip travel packing.

- **Zero server storage:** All garments, photos, trips, laundry states, and settings stay 100% local in the browser via IndexedDB (`dexie`) and `localStorage`.
- **No backend / no auth / no hardcoded keys:** Zero user accounts, zero backend database, zero embedded API keys.
- **₹0 hosting/runtime cost:** Static PWA deployable to Vercel; deterministic rules engine runs entirely client-side with free public weather APIs.

## Two-Pronged Strategy (Single Codebase)
Controlled via `VITE_APP_MODE` (`public` | `personal`):

- **Public Portfolio Mode (`VITE_APP_MODE=public`):**
  - Lands on a portfolio-friendly entry view with a prominent 1-click **"Try Demo Closet"** action.
  - Preloads 20 bundled local SVG garments so any visitor can test weather-aware packing and return-home audits in ~20 seconds without uploading photos.
  - Runs the deterministic Rules Engine by default (zero AI cost).
- **Personal Use Mode (`VITE_APP_MODE=personal`):**
  - Opens directly into the user's private local-first closet backed by IndexedDB with client-side photo compression.
  - Unlocks optional **Personal / Beta Tools** via a Settings toggle.
  - Optional **BYOK (Bring Your Own Key)** field for the user's own free Google AI Studio key, stored strictly in `localStorage` and never sent anywhere except direct client-side calls when explicitly triggered.
  - 1-click `.zip` backup and restore so private data can move across devices safely.

## Architecture & Guardrails
- **Stack:** Vite + React 19 + TypeScript (strict) + Tailwind CSS v4 + `lucide-react` + `dexie` + `vite-plugin-pwa`.
- **Mobile-First Shell:** Designed for phone viewports first, gracefully centered inside a mobile app frame on desktop screens.
- **Data Privacy:** Never commit `.env` or `.env.local`; never hardcode secrets; never upload closet photos to a server.

## Core Planned Phases
- **Phase 1 — Local Closet Foundation:**
  - Dexie IndexedDB schema, client-side photo compression, 20 bundled local SVG demo garments, Personal Closet CRUD, and Innerwear Quantity Counters (no individual underwear photos).
- **Phase 2 — Weather & Packing Engine:**
  - Open-Meteo free weather & geocoding API integration, Trip Builder, deterministic capsule re-wear packing math, and color-harmony rules engine.
- **Phase 3 — Trip Checklists & Everyday Tracking:**
  - Visual Outbound Packing Checklist, "Wearing in Transit" split, Hotel Return Audit checklist, Everyday Mode, and 1-tap "Wore This" / "Did Laundry" bulk reset.
- **Phase 4 — Settings, BYOK AI & Backup:**
  - Settings screen, optional BYOK Gemini Flash text-only styling & "What to Buy" gap analyzer, and 1-click `.zip` Export/Import closet backup.
- **Phase 5 — PWA Polish & Delivery:**
  - Full PWA manifest & offline caching polish, Vercel config, and recruiter-ready README.

## Git Commit Convention
- Every completed phase must pass `npm run build` with zero TypeScript or Vite errors.
- Use clean Conventional Commits (`chore:`, `feat:`, `fix:`, `docs:`).
- Default branch: `main`.
