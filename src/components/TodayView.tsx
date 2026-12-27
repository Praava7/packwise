import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  CloudRain,
  Loader2,
  Luggage,
  MapPin,
  RotateCcw,
  Shirt,
  Shuffle,
  Sparkles,
  Sun,
  Undo2,
  WashingMachine,
  X,
} from 'lucide-react'
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { seedDemoCloset } from '../data/demoCloset'
import {
  adjustEssentialCleanCount,
  db,
  ensureEssentials,
  FORMALITY_OPTIONS,
  getGarmentsByMode,
  getTripsByMode,
  hasDemoSeeded,
  markAllCleanInMode,
  sendGarmentsToLaundry,
  updateGarment,
  type Essential,
  type Garment,
  type Trip,
  type WeatherSnapshot,
  type WorkspaceMode,
} from '../db/wardrobeDb'
import {
  generateEverydayOutfits,
  type EverydayInsufficientReason,
  type EverydayOccasion,
  type EverydayWeather,
} from '../engine/everydayEngine'
import {
  fetchTodayWeather,
  getSavedHomeCity,
  MANUAL_CLIMATE_PRESETS,
  setSavedHomeCity,
  type CityLocation,
  type ManualClimateKey,
} from '../services/weatherService'
import {
  AiStylistError,
  getAiTodayOutfitPick,
} from '../services/aiStylistService'
import {
  getGeminiApiKey,
  getGeminiModel,
  getStyleProfile,
} from '../utils/settingsStore'
import { CityAutocomplete, GarmentThumb } from './PackView'

const ApiKeyGuideModal = lazy(() =>
  import('./ApiKeyGuideModal').then((m) => ({ default: m.ApiKeyGuideModal })),
)

interface UndoWornSnapshot {
  garmentStates: { id: string; isClean: boolean; wearCount: number }[]
  previousEssentials: Essential[]
  label: string
}

interface TodayViewProps {
  mode: WorkspaceMode
  onOpenChecklist: (tripId: string) => void
  onGoToPack: () => void
  onGoToCloset: () => void
  onOpenSettings?: () => void
}

function insufficientMessage(reason: EverydayInsufficientReason): {
  title: string
  detail: string
  showReset: boolean
} {
  switch (reason) {
    case 'no_garments':
      return {
        title: 'Your closet is empty',
        detail: 'Add garments on the Closet tab or switch to Demo Mode to try instant daily outfits.',
        showReset: false,
      }
    case 'no_clean_tops':
      return {
        title: 'No clean tops available',
        detail: 'All your tops are currently in the laundry hamper. Reset laundry to get fresh outfit picks.',
        showReset: true,
      }
    case 'no_clean_bottoms':
      return {
        title: 'No clean bottoms available',
        detail: 'All your bottoms are currently in the laundry hamper. Reset laundry to keep styling.',
        showReset: true,
      }
    case 'no_clean_footwear':
      return {
        title: 'No clean footwear available',
        detail: 'Mark footwear clean or run a quick laundry reset to generate outfits.',
        showReset: true,
      }
  }
}

export function TodayView({
  mode,
  onOpenChecklist,
  onGoToPack,
  onGoToCloset,
  onOpenSettings,
}: TodayViewProps) {
  const isDemo = mode === 'demo'

  const [garments, setGarments] = useState<Garment[]>([])
  const [trips, setTrips] = useState<Trip[]>([])
  const [essentials, setEssentials] = useState<Essential[]>([])
  const [loading, setLoading] = useState(true)

  // Weather state
  const [homeCity, setHomeCity] = useState<CityLocation | null>(() => getSavedHomeCity())
  const [cityEditorOpen, setCityEditorOpen] = useState(false)
  const [cityQuery, setCityQuery] = useState(() => getSavedHomeCity()?.displayName ?? '')
  const [cityDraft, setCityDraft] = useState<CityLocation | null>(() => getSavedHomeCity())
  const [liveWeather, setLiveWeather] = useState<{
    cityId: number
    snapshot: WeatherSnapshot
  } | null>(null)
  const [manualClimate, setManualClimate] = useState<ManualClimateKey | null>(() =>
    getSavedHomeCity() ? null : 'mild',
  )

  // Outfit state
  const [occasion, setOccasion] = useState<EverydayOccasion>('casual')
  const [lookIndex, setLookIndex] = useState(0)
  const [laundryOpen, setLaundryOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  // Optional BYOK AI pick state
  const hasAiKey = Boolean(getGeminiApiKey())
  const [aiPick, setAiPick] = useState<{
    garmentIds: string[]
    garments: Garment[]
    colorNote: string
    stylingNote: string
  } | null>(null)
  const [aiPickLoading, setAiPickLoading] = useState(false)
  const [aiPickError, setAiPickError] = useState<string | null>(null)
  const [guideOpen, setGuideOpen] = useState(false)

  // Undo toast
  const [undoState, setUndoState] = useState<UndoWornSnapshot | null>(null)
  const [statusToast, setStatusToast] = useState<string | null>(null)
  const toastTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current)
      }
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    async function load() {
      let rows = await getGarmentsByMode(isDemo)
      if (isDemo && rows.length === 0 && !hasDemoSeeded()) {
        await seedDemoCloset()
        rows = await getGarmentsByMode(true)
      }
      const [tripRows, basicRows] = await Promise.all([
        getTripsByMode(isDemo),
        ensureEssentials(),
      ])
      if (!cancelled) {
        setGarments(rows)
        setTrips(tripRows)
        setEssentials(basicRows)
        setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [isDemo])

  useEffect(() => {
    if (!homeCity) return
    const cityId = homeCity.id
    const controller = new AbortController()
    let active = true
    fetchTodayWeather(homeCity, 'mild', controller.signal)
      .then((snapshot) => {
        if (active) setLiveWeather({ cityId, snapshot })
      })
      .catch(() => {
        // Ignore aborted requests; fallback handled in fetchTodayWeather.
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [homeCity])

  const fetchingWeather = Boolean(homeCity && liveWeather?.cityId !== homeCity.id)

  const activeTrip = useMemo(() => {
    return trips.find(
      (t) =>
        t.status === 'packing' ||
        t.status === 'traveling' ||
        t.status === 'returning',
    )
  }, [trips])

  const activeWeather: EverydayWeather = useMemo(() => {
    if (manualClimate) {
      const preset =
        MANUAL_CLIMATE_PRESETS.find((p) => p.key === manualClimate) ??
        MANUAL_CLIMATE_PRESETS[1]
      return {
        tempMinC: preset.destMinC,
        tempMaxC: preset.destMaxC,
        rainProb: preset.destRainProb,
        conditionSummary: preset.shortLabel,
      }
    }
    if (liveWeather && homeCity && liveWeather.cityId === homeCity.id) {
      return {
        tempMinC: liveWeather.snapshot.destMinC,
        tempMaxC: liveWeather.snapshot.destMaxC,
        rainProb: liveWeather.snapshot.destRainProb,
        conditionSummary: liveWeather.snapshot.conditionSummary,
      }
    }
    const mild = MANUAL_CLIMATE_PRESETS[1]
    return {
      tempMinC: mild.destMinC,
      tempMaxC: mild.destMaxC,
      rainProb: mild.destRainProb,
      conditionSummary: mild.shortLabel,
    }
  }, [manualClimate, liveWeather, homeCity])

  const engineResult = useMemo(
    () =>
      generateEverydayOutfits(
        garments,
        activeWeather,
        occasion,
        getStyleProfile(),
      ),
    [garments, activeWeather, occasion],
  )

  const dirtyGarments = useMemo(
    () => garments.filter((g) => !g.isClean),
    [garments],
  )

  const currentLook =
    engineResult.suggestions.length > 0
      ? engineResult.suggestions[lookIndex % engineResult.suggestions.length]
      : null

  const displayedGarments = aiPick ? aiPick.garments : currentLook?.garments ?? []
  const displayedGarmentIds = aiPick ? aiPick.garmentIds : currentLook?.garmentIds ?? []
  const displayedBadge = aiPick
    ? `AI Pick · ${aiPick.colorNote}`
    : currentLook
      ? `${currentLook.score}/100 · ${currentLook.colorNote}`
      : ''
  const displayedNote = aiPick
    ? aiPick.stylingNote
    : currentLook
      ? `${currentLook.reasonNote} · ${engineResult.cleanCount} clean items in rotation`
      : ''

  function flashStatusToast(message: string) {
    setStatusToast(message)
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => {
      setStatusToast(null)
    }, 4500)
  }

  function handleSelectHomeCity(city: CityLocation) {
    setHomeCity(city)
    setCityDraft(city)
    setCityQuery(city.displayName)
    setSavedHomeCity(city)
    setManualClimate(null)
    setCityEditorOpen(false)
    setLookIndex(0)
  }

  function handleClearHomeCity() {
    setHomeCity(null)
    setCityDraft(null)
    setCityQuery('')
    setSavedHomeCity(null)
    setLiveWeather(null)
    setManualClimate('mild')
    setCityEditorOpen(false)
    setLookIndex(0)
  }

  function handleSelectClimatePill(key: ManualClimateKey) {
    setManualClimate(key)
    setLookIndex(0)
  }

  function handleSelectOccasion(next: EverydayOccasion) {
    setOccasion(next)
    setLookIndex(0)
    setAiPick(null)
    setAiPickError(null)
  }

  function handleShuffleLook() {
    setAiPick(null)
    setAiPickError(null)
    if (engineResult.suggestions.length <= 1) return
    setLookIndex((prev) => (prev + 1) % engineResult.suggestions.length)
  }

  async function handleAiStylistPick() {
    const apiKey = getGeminiApiKey()
    if (!apiKey || aiPickLoading) return
    const cleanGarments = garments.filter((g) => g.isClean)
    if (cleanGarments.length === 0) return
    setAiPickLoading(true)
    setAiPickError(null)
    try {
      const weatherSummary = `${activeWeather.conditionSummary}, ${activeWeather.tempMinC}-${activeWeather.tempMaxC}C, ${activeWeather.rainProb}% rain chance`
      const pick = await getAiTodayOutfitPick(
        cleanGarments,
        weatherSummary,
        occasion,
        getStyleProfile(),
        apiKey,
        getGeminiModel(),
      )
      const byId = new Map(cleanGarments.map((g) => [g.id, g]))
      const matched = pick.garmentIds
        .map((id) => byId.get(id))
        .filter((g): g is Garment => Boolean(g))
      if (matched.length < 2) {
        throw new AiStylistError('bad_response', 'AI returned incomplete items. Keeping rules outfit.')
      }
      setAiPick({
        garmentIds: matched.map((g) => g.id),
        garments: matched,
        colorNote: pick.colorNote,
        stylingNote: pick.stylingNote,
      })
    } catch (err) {
      setAiPick(null)
      setAiPickError(
        err instanceof AiStylistError
          ? err.message
          : 'AI Stylist unavailable — showing rule-based outfit.',
      )
    } finally {
      setAiPickLoading(false)
    }
  }

  async function handleWoreToday() {
    if (displayedGarments.length === 0 || busy) return
    setBusy(true)
    try {
      const priorGarments = displayedGarments.map((g) => ({
        id: g.id,
        isClean: g.isClean,
        wearCount: g.wearCount,
      }))
      await sendGarmentsToLaundry(displayedGarmentIds)

      let priorEssentials: Essential[] = []
      if (!isDemo) {
        priorEssentials = await adjustEssentialCleanCount(['boxers', 'socks'], -1)
      }

      const [nextGarments, nextEssentials] = await Promise.all([
        getGarmentsByMode(isDemo),
        ensureEssentials(),
      ])
      setGarments(nextGarments)
      setEssentials(nextEssentials)
      setLookIndex(0)
      setAiPick(null)
      setAiPickError(null)
      setStatusToast(null)
      setUndoState({
        garmentStates: priorGarments,
        previousEssentials: priorEssentials,
        label: `Logged ${displayedGarments.length} items worn today`,
      })

      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current)
      toastTimerRef.current = window.setTimeout(() => {
        setUndoState(null)
      }, 6500)
    } finally {
      setBusy(false)
    }
  }

  async function handleUndoWorn() {
    if (!undoState || busy) return
    setBusy(true)
    try {
      const snapshot = undoState
      setUndoState(null)
      await db.transaction('rw', db.garments, db.essentials, async () => {
        const ids = snapshot.garmentStates.map((s) => s.id)
        const existing = await db.garments.bulkGet(ids)
        const restores: Garment[] = []
        for (let i = 0; i < existing.length; i++) {
          const g = existing[i]
          if (!g) continue
          restores.push({
            ...g,
            isClean: snapshot.garmentStates[i].isClean,
            wearCount: snapshot.garmentStates[i].wearCount,
          })
        }
        if (restores.length > 0) {
          await db.garments.bulkPut(restores)
        }
        if (!isDemo && snapshot.previousEssentials.length > 0) {
          await db.essentials.bulkPut(snapshot.previousEssentials)
        }
      })

      const [nextGarments, nextEssentials] = await Promise.all([
        getGarmentsByMode(isDemo),
        ensureEssentials(),
      ])
      setGarments(nextGarments)
      setEssentials(nextEssentials)
      flashStatusToast('Undid today’s wear log.')
    } finally {
      setBusy(false)
    }
  }

  async function handleMarkSingleClean(id: string) {
    await updateGarment(id, { isClean: true })
    setGarments((prev) =>
      prev.map((g) => (g.id === id ? { ...g, isClean: true } : g)),
    )
  }

  async function handleDidLaundryAllClean() {
    if (busy) return
    setBusy(true)
    try {
      const { garmentsReset, essentialsReset } = await markAllCleanInMode(isDemo)
      const [nextGarments, nextEssentials] = await Promise.all([
        getGarmentsByMode(isDemo),
        ensureEssentials(),
      ])
      setGarments(nextGarments)
      setEssentials(nextEssentials)
      setLookIndex(0)
      setLaundryOpen(false)
      setUndoState(null)
      flashStatusToast(
        essentialsReset
          ? `Laundry done! ${garmentsReset} item${garmentsReset === 1 ? '' : 's'} & essentials reset to clean.`
          : `Laundry done! ${garmentsReset} demo item${garmentsReset === 1 ? '' : 's'} marked clean.`,
      )
    } finally {
      setBusy(false)
    }
  }

  const boxers = essentials.find((e) => e.id === 'boxers')
  const socks = essentials.find((e) => e.id === 'socks')
  const hasAnyDirtyEssentials =
    !isDemo &&
    essentials.some((e) => e.ownedCount > 0 && e.cleanCount < e.ownedCount)

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center py-20 text-sm text-slate-500">
        Loading today’s picks...
      </div>
    )
  }

  return (
    <div className="flex flex-1 flex-col space-y-4 px-4 pb-10 pt-4">
      {/* Active Trip Shortcut Banner */}
      {activeTrip && (
        <button
          type="button"
          onClick={() => onOpenChecklist(activeTrip.id)}
          className={`flex w-full items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition-all active:scale-[0.99] ${
            activeTrip.status === 'traveling' || activeTrip.status === 'returning'
              ? 'border-amber-300 bg-amber-50 hover:border-amber-400'
              : 'border-indigo-200 bg-indigo-50 hover:border-indigo-300'
          }`}
        >
          <div className="flex min-w-0 items-center gap-3">
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white ${
                activeTrip.status === 'traveling' || activeTrip.status === 'returning'
                  ? 'bg-amber-500'
                  : 'bg-indigo-600'
              }`}
            >
              <Luggage className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p
                className={`text-[11px] font-semibold uppercase tracking-wide ${
                  activeTrip.status === 'traveling' || activeTrip.status === 'returning'
                    ? 'text-amber-800'
                    : 'text-indigo-700'
                }`}
              >
                {activeTrip.status === 'traveling' || activeTrip.status === 'returning'
                  ? 'Active Trip · Return Audit'
                  : 'Active Trip · Packing'}
              </p>
              <p className="truncate text-sm font-bold text-slate-900">
                Active Trip: {activeTrip.name}
              </p>
            </div>
          </div>
          <span
            className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
              activeTrip.status === 'traveling' || activeTrip.status === 'returning'
                ? 'bg-amber-500 text-white'
                : 'bg-indigo-600 text-white'
            }`}
          >
            <span>
              {activeTrip.status === 'traveling' || activeTrip.status === 'returning'
                ? 'Return Audit'
                : 'Checklist'}
            </span>
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </span>
        </button>
      )}

      {/* Today's Weather Strip */}
      <section
        aria-label="Today's weather"
        className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {activeWeather.rainProb >= 50 ? (
              <CloudRain className="h-4 w-4 text-sky-600" aria-hidden="true" />
            ) : (
              <Sun className="h-4 w-4 text-amber-500" aria-hidden="true" />
            )}
            <span className="text-xs font-semibold text-slate-900">
              {manualClimate
                ? `${MANUAL_CLIMATE_PRESETS.find((p) => p.key === manualClimate)?.shortLabel} · ${activeWeather.tempMinC}°–${activeWeather.tempMaxC}°C`
                : homeCity
                  ? `${homeCity.name} · ${activeWeather.tempMinC}°–${activeWeather.tempMaxC}°C`
                  : `${activeWeather.tempMinC}°–${activeWeather.tempMaxC}°C`}
            </span>
            <span className="text-[11px] text-slate-500 tabular-nums">
              {activeWeather.rainProb}% rain
            </span>
            {fetchingWeather && (
              <Loader2
                className="h-3.5 w-3.5 animate-spin text-slate-400"
                aria-hidden="true"
              />
            )}
          </div>

          <button
            type="button"
            onClick={() => setCityEditorOpen((o) => !o)}
            className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200"
          >
            <MapPin className="h-3 w-3" aria-hidden="true" />
            <span>{homeCity ? 'Change City' : 'Home City'}</span>
          </button>
        </div>

        {/* 1-Tap Manual Climate Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {MANUAL_CLIMATE_PRESETS.map((preset) => {
            const active = manualClimate === preset.key
            return (
              <button
                key={preset.key}
                type="button"
                onClick={() => handleSelectClimatePill(preset.key)}
                aria-pressed={active}
                className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {preset.shortLabel}
              </button>
            )
          })}
          {homeCity && manualClimate && (
            <button
              type="button"
              onClick={() => {
                setManualClimate(null)
                setLookIndex(0)
              }}
              className="rounded-full px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-50"
            >
              Use {homeCity.name} live
            </button>
          )}
        </div>

        {cityEditorOpen && (
          <div className="space-y-2 border-t border-slate-100 pt-2.5">
            <CityAutocomplete
              id="home-city-input"
              label="Saved Home City"
              placeholder="e.g., Bengaluru, Mumbai, London"
              value={cityQuery}
              selected={cityDraft}
              onTextChange={(text) => {
                setCityQuery(text)
                if (cityDraft && text !== cityDraft.displayName) setCityDraft(null)
              }}
              onSelect={handleSelectHomeCity}
              onClear={() => {
                setCityQuery('')
                setCityDraft(null)
              }}
            />
            <div className="flex items-center justify-between">
              {homeCity ? (
                <button
                  type="button"
                  onClick={handleClearHomeCity}
                  className="text-[11px] font-semibold text-rose-600 hover:underline"
                >
                  Remove saved city
                </button>
              ) : (
                <span className="text-[10px] text-slate-400">
                  Saved locally · Open-Meteo free weather
                </span>
              )}
              <button
                type="button"
                onClick={() => setCityEditorOpen(false)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-800"
              >
                <X className="h-3 w-3" aria-hidden="true" />
                <span>Close</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Occasion Pills + Daily Outfit Card */}
      <section aria-label="Daily outfit suggestion" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {FORMALITY_OPTIONS.map((opt) => {
              const active = occasion === opt.value
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleSelectOccasion(opt.value)}
                  aria-pressed={active}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                  }`}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>
        </div>

        {engineResult.insufficientReason ? (
          (() => {
            const msg = insufficientMessage(engineResult.insufficientReason)
            return (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-5 py-8 text-center">
                <Shirt
                  className="mx-auto mb-2.5 h-8 w-8 text-slate-400"
                  aria-hidden="true"
                />
                <h3 className="text-sm font-semibold text-slate-900">{msg.title}</h3>
                <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-slate-500">
                  {msg.detail}
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  {msg.showReset ? (
                    <button
                      type="button"
                      onClick={() => void handleDidLaundryAllClean()}
                      disabled={busy}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                    >
                      <WashingMachine className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Did Laundry — Mark All Clean</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onGoToCloset}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      <span>Open Closet</span>
                    </button>
                  )}
                </div>
              </div>
            )
          })()
        ) : (
          currentLook && (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                  <h2 className="text-sm font-bold text-slate-900">Today’s Look</h2>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-slate-600">
                    {(lookIndex % engineResult.suggestions.length) + 1} /{' '}
                    {engineResult.suggestions.length}
                  </span>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${
                    aiPick
                      ? 'bg-indigo-50 text-indigo-700 ring-indigo-200'
                      : 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                  }`}
                >
                  {displayedBadge}
                </span>
              </div>

              <div className="space-y-3 p-4">
                <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-5">
                  {displayedGarments.map((g) => (
                    <div
                      key={g.id}
                      className="overflow-hidden rounded-xl border border-slate-200/80 bg-slate-50"
                    >
                      <div className="aspect-square w-full bg-slate-100">
                        <GarmentThumb garment={g} className="h-full w-full" />
                      </div>
                      <div className="px-2 py-1.5">
                        <p className="truncate text-[11px] font-semibold text-slate-900">
                          {g.name}
                        </p>
                        <p className="text-[10px] capitalize text-slate-500">
                          {g.category}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                <p className="text-xs text-slate-500">{displayedNote}</p>

                {aiPickError && (
                  <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                    {aiPickError}
                  </p>
                )}

                <div
                  className={`grid gap-2.5 pt-1 ${hasAiKey ? 'grid-cols-3' : 'grid-cols-2'}`}
                >
                  <button
                    type="button"
                    onClick={handleShuffleLook}
                    disabled={engineResult.suggestions.length <= 1 && !aiPick}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-3 text-xs font-semibold text-slate-800 transition-colors hover:border-slate-300 hover:bg-slate-50 disabled:opacity-45"
                  >
                    <Shuffle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">Shuffle Look</span>
                  </button>

                  {hasAiKey && (
                    <button
                      type="button"
                      onClick={() => void handleAiStylistPick()}
                      disabled={aiPickLoading}
                      className="flex items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-2.5 py-3 text-xs font-semibold text-indigo-700 transition-colors hover:bg-indigo-100 disabled:opacity-60"
                    >
                      {aiPickLoading ? (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
                      ) : (
                        <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                      )}
                      <span className="truncate">AI Stylist Pick</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleWoreToday()}
                    disabled={busy}
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-2.5 py-3 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
                  >
                    <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">Wore This Today</span>
                  </button>
                </div>

                {!hasAiKey && (
                  <p className="pt-0.5 text-center text-[11px] text-slate-500">
                    Want personalized AI Stylist picks?{' '}
                    <button
                      type="button"
                      onClick={() => setGuideOpen(true)}
                      className="font-semibold text-indigo-600 underline decoration-indigo-300 underline-offset-2 hover:text-indigo-800"
                    >
                      How to unlock free AI (2-min guide)
                    </button>
                  </p>
                )}
              </div>
            </div>
          )
        )}
      </section>

      {/* Toast / Undo Banner */}
      {undoState && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-2xl bg-slate-900 px-4 py-3 text-xs text-white shadow-md"
        >
          <span className="font-medium">{undoState.label}</span>
          <button
            type="button"
            onClick={() => void handleUndoWorn()}
            disabled={busy}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-3 py-1 text-[11px] font-bold text-slate-900 hover:bg-slate-100"
          >
            <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Undo</span>
          </button>
        </div>
      )}

      {statusToast && !undoState && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800"
        >
          <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{statusToast}</span>
        </div>
      )}

      {/* Laundry Hamper & 1-Tap Reset Card */}
      <section
        aria-label="Laundry hamper"
        className="overflow-hidden rounded-2xl border border-slate-200 bg-white"
      >
        <div className="space-y-3 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span
                className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                  dirtyGarments.length > 0
                    ? 'bg-rose-50 text-rose-600'
                    : 'bg-emerald-50 text-emerald-600'
                }`}
              >
                <WashingMachine className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {dirtyGarments.length}{' '}
                  {dirtyGarments.length === 1 ? 'item' : 'items'} in laundry
                </h3>
                <p className="text-[11px] text-slate-500">
                  {!isDemo && boxers && socks && (boxers.ownedCount > 0 || socks.ownedCount > 0)
                    ? `Boxers ${boxers.cleanCount}/${boxers.ownedCount} · Socks ${socks.cleanCount}/${socks.ownedCount} clean`
                    : dirtyGarments.length === 0
                      ? 'Everything is clean and ready to wear'
                      : 'Excluded from daily outfit picks'}
                </p>
              </div>
            </div>

            {dirtyGarments.length > 0 && (
              <button
                type="button"
                onClick={() => setLaundryOpen((o) => !o)}
                className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200"
              >
                <span>{laundryOpen ? 'Hide' : 'View'}</span>
                {laundryOpen ? (
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => void handleDidLaundryAllClean()}
            disabled={busy || (dirtyGarments.length === 0 && !hasAnyDirtyEssentials)}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:bg-slate-100 disabled:text-slate-400 disabled:shadow-none"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>Did Laundry — Mark All Clean</span>
          </button>
        </div>

        {laundryOpen && dirtyGarments.length > 0 && (
          <ul className="divide-y divide-slate-100 border-t border-slate-100">
            {dirtyGarments.map((g) => (
              <li
                key={g.id}
                className="flex items-center gap-3 px-4 py-2.5"
              >
                <GarmentThumb
                  garment={g}
                  className="h-11 w-11 shrink-0 rounded-lg border border-slate-200"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-slate-900">
                    {g.name}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {g.wearCount} {g.wearCount === 1 ? 'wear' : 'wears'} · {g.category}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleMarkSingleClean(g.id)}
                  className="shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-700 hover:bg-emerald-100"
                >
                  Mark Clean
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Subtle shortcut if no active trip */}
      {!activeTrip && (
        <button
          type="button"
          onClick={onGoToPack}
          className="flex items-center justify-between rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-3 text-left transition-colors hover:border-slate-300 hover:bg-slate-50"
        >
          <span className="text-xs font-medium text-slate-600">
            Planning a trip? Build a packing list &amp; checklist in Pack.
          </span>
          <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
        </button>
      )}

      {guideOpen && (
        <Suspense fallback={null}>
          <ApiKeyGuideModal
            onClose={() => setGuideOpen(false)}
            onGoToSettings={() => {
              setGuideOpen(false)
              onOpenSettings?.()
            }}
          />
        </Suspense>
      )}
    </div>
  )
}
