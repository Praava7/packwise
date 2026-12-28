# PackWise

**Local-first visual wardrobe & weather-aware round-trip packing assistant.**

> **[https://packwise-olive.vercel.app/]** · **[45-Second Walkthrough Video]**

PackWise helps you pack lighter for trips, avoid leaving things behind at hotel checkout, and pick sharper daily outfits from what is actually clean in your closet — with zero accounts, zero server storage, and ₹0 hosting/runtime cost.

---

## What PackWise Solves

- **Photo-first capsule packing:** Build outfits from your own garments using real photos (or the 20 bundled demo SVGs) paired with free live weather forecasts and re-wear packing math.
- **Coming Home Hotel Checkout Audit:** A unified 5-section round-trip return checklist with a **Still Missing Only** filter so you catch forgotten chargers, layers, or footwear before closing the hotel door — plus **Bought on Trip** items that auto-add back into your Closet.
- **Laundry-aware daily outfits:** Everyday **Today** mode picks weather-matched outfits from clean inventory, tracks wear counts for freshness rotation, and gives 1-tap *Wore This* / *Did Laundry* resets.

## 30-Second Demo Experience

No photo uploads or sign-up required:

1. Tap **Try Demo Closet** to load **20 offline SVG garments** tagged with realistic colors, patterns, fits, warmth, and formality.
2. Open **Pack** and tap a 1-click weather preset (**Goa**, **Manali**, or **Mumbai**) or search any city via Open-Meteo.
3. Generate a capsule packing list, launch the checklist, and toggle **Coming Home** audit mode.

## Key Architecture & Cost Decisions

- **Local-first storage & privacy (₹0 backend):** All garments, photos, trips, laundry states, and preferences stay strictly in the browser via IndexedDB (`Dexie.js`) and `localStorage`. Uploaded photos are compressed client-side on a `<canvas>`, with offline dominant-color detection — zero images leave your device by default.
- **Deterministic Rules Engine before AI:** Free [Open-Meteo](https://open-meteo.com/) geocoding & forecasts power capsule cross-scoring, color harmony, a **visual skin-depth + hair-tone auto-contrast + undertone** style profile, pattern-clash guards, body-proportion silhouette rules, and wear-freshness rotation — zero LLM tokens burned on math.
- **Strictly optional BYOK Gemini Stylist:** Bring your own free Google AI Studio key (stored only in `localStorage`, sent via the `x-goog-api-key` header) for text-only daily styling, *What to Buy* gap analysis, and an opt-in 1-tap garment auto-tagger. Includes a built-in 4-step illustrated non-tech setup guide, plus **Copy-Paste Free Chat** and **Self-Analysis Prompt** bridges (no selfie uploads).
- **Dual-Mode single codebase & `.zip` backups:** Switch between `public` (demo-first) and `personal` (private closet-first) via `VITE_APP_MODE`. 1-click `.zip` export/import moves garments, images, essentials, trips, and non-secret settings across devices while explicitly stripping API keys.

## Tech Stack

- **Frontend:** React 19, TypeScript (strict), Vite 8, Tailwind CSS v4, `lucide-react`
- **Local Data & Backup:** Dexie.js (IndexedDB), `jszip`, `localStorage`
- **Weather:** Open-Meteo Geocoding & Forecast APIs (free, no key)
- **PWA:** `vite-plugin-pwa` (standalone manifest, raster + maskable icons, `registerType: 'prompt'` update banner, `cleanupOutdatedCaches: true`)
- **Tooling:** `oxlint`, static build ready for Vercel

## Local Development

```bash
npm install
npm run dev
```

Checks and production build:

```bash
npm run lint
npm run build
npm run preview
```

Optional mode override in `.env.local`:

```bash
# public (default): lands on Demo Closet showcase
# personal: opens directly into private IndexedDB closet with Personal Tools enabled
VITE_APP_MODE=public
```

Never commit `.env`, `.env.local`, or API keys.

## Free Vercel Dual-Deployment Guide

This repo includes [vercel.json](vercel.json) with SPA fallback rewrites and `no-cache` headers on `/sw.js` and `/manifest.webmanifest` so installed PWAs pick up new deploys reliably.

1. Push this repository to GitHub.
2. **Public Portfolio Deployment:** Import the repo in Vercel (Framework Preset: `Vite`, Build Command: `npm run build`, Output Directory: `dist`) and set `VITE_APP_MODE=public`.
3. **Private Personal Deployment (optional):** Import the same repo as a second Vercel project with `VITE_APP_MODE=personal`. Each origin keeps its own isolated IndexedDB/localStorage closet.
4. Open the deployed URL on Android Chrome or iOS Safari and tap **Add to Home Screen** to install PackWise as a standalone app.
