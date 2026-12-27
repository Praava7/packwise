import {
  AlertTriangle,
  ArrowLeftRight,
  BookmarkCheck,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  CloudRain,
  Compass,
  Droplets,
  Loader2,
  Luggage,
  MapPin,
  Minus,
  Plus,
  Sparkles,
  Sun,
  Thermometer,
  Trash2,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { seedDemoCloset } from '../data/demoCloset'
import {
  CATEGORY_OPTIONS,
  COLOR_PALETTE,
  createDefaultNonClothing,
  createTripId,
  deleteTrip,
  ensureEssentials,
  getGarmentImageSrc,
  getGarmentsByMode,
  getTripsByMode,
  hasDemoSeeded,
  saveTrip,
  type Essential,
  type Garment,
  type GarmentCategory,
  type PackedGarment,
  type Trip,
  type WeatherSnapshot,
  type WorkspaceMode,
} from '../db/wardrobeDb'
import { scoreOutfitComplete } from '../engine/colorHarmony'
import {
  generatePackingPlan,
  generateSuggestedOutfits,
  getSwapCandidates,
  type PackingResult,
} from '../engine/packingEngine'
import { getStyleProfile } from '../utils/settingsStore'
import {
  addDaysIsoDate,
  buildManualWeather,
  fetchTripWeather,
  getTodayIsoDate,
  MANUAL_CLIMATE_PRESETS,
  PRESET_LOCATIONS,
  searchCities,
  type CityLocation,
  type ManualClimateKey,
} from '../services/weatherService'
import { WarmthIcon } from './GarmentTagForm'

const COLOR_MAP = Object.fromEntries(
  COLOR_PALETTE.map((c) => [c.value, c]),
) as Record<string, (typeof COLOR_PALETTE)[number]>

interface DemoPreset {
  id: string
  label: string
  shortMeta: string
  tripName: string
  origin: CityLocation
  destination: CityLocation
  days: number
  fancyNights: number
  hasActiveOutdoor: boolean
  fallbackClimate: ManualClimateKey
}

const DEMO_PRESETS: readonly DemoPreset[] = [
  {
    id: 'goa',
    label: 'Goa • 4d • Beach + Fancy Night',
    shortMeta: 'From Delhi · 1 fancy night',
    tripName: 'Goa Beach Getaway',
    origin: PRESET_LOCATIONS.delhi,
    destination: PRESET_LOCATIONS.goa,
    days: 4,
    fancyNights: 1,
    hasActiveOutdoor: true,
    fallbackClimate: 'hot',
  },
  {
    id: 'manali',
    label: 'Manali • 5d • Cold Mountain',
    shortMeta: 'From Delhi · Outdoor layers',
    tripName: 'Manali Mountain Escape',
    origin: PRESET_LOCATIONS.delhi,
    destination: PRESET_LOCATIONS.manali,
    days: 5,
    fancyNights: 0,
    hasActiveOutdoor: true,
    fallbackClimate: 'cold',
  },
  {
    id: 'mumbai',
    label: 'Mumbai • 3d • Rainy Work Trip',
    shortMeta: 'From Delhi · 1 dinner night',
    tripName: 'Mumbai Work Trip',
    origin: PRESET_LOCATIONS.delhi,
    destination: PRESET_LOCATIONS.mumbai,
    days: 3,
    fancyNights: 1,
    hasActiveOutdoor: false,
    fallbackClimate: 'rainy',
  },
]

export function GarmentThumb({
  garment,
  className,
}: {
  garment: Garment | undefined
  className: string
}) {
  const imageData = garment?.imageData
  const src = useMemo(() => {
    if (!imageData) return null
    return getGarmentImageSrc(imageData)
  }, [imageData])

  useEffect(() => {
    if (!src || typeof imageData === 'string') return
    return () => {
      URL.revokeObjectURL(src)
    }
  }, [src, imageData])

  if (!src || !garment) {
    return (
      <div
        className={`flex items-center justify-center bg-slate-100 text-slate-400 ${className}`}
      >
        <Luggage className="h-4 w-4" aria-hidden="true" />
      </div>
    )
  }

  return (
    <img
      src={src}
      alt={garment.name}
      loading="lazy"
      className={`object-cover ${className}`}
    />
  )
}

interface CityInputProps {
  id: string
  label: string
  placeholder: string
  value: string
  selected: CityLocation | null
  optional?: boolean
  onTextChange: (text: string) => void
  onSelect: (city: CityLocation) => void
  onClear: () => void
}

export function CityAutocomplete({
  id,
  label,
  placeholder,
  value,
  selected,
  optional,
  onTextChange,
  onSelect,
  onClear,
}: CityInputProps) {
  const [results, setResults] = useState<CityLocation[]>([])
  const [open, setOpen] = useState(false)
  const [searching, setSearching] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const skipSearchRef = useRef(false)

  useEffect(() => {
    if (skipSearchRef.current) {
      skipSearchRef.current = false
      return
    }
    const trimmed = value.trim()
    if ((selected && selected.displayName === trimmed) || trimmed.length < 2) {
      return
    }

    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      setSearching(true)
      setErrorMsg(null)
      try {
        const hits = await searchCities(trimmed, controller.signal)
        setResults(hits)
        setOpen(true)
      } catch (err) {
        if (!controller.signal.aborted) {
          setResults([])
          setErrorMsg(err instanceof Error ? err.message : 'Search unavailable')
          setOpen(true)
        }
      } finally {
        if (!controller.signal.aborted) setSearching(false)
      }
    }, 300)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [value, selected])

  return (
    <div className="relative">
      <div className="mb-1 flex items-center justify-between">
        <label htmlFor={id} className="text-xs font-semibold text-slate-700">
          {label}
        </label>
        {optional && (
          <span className="text-[11px] text-slate-400">Optional · transit check</span>
        )}
      </div>
      <div className="relative flex items-center">
        <MapPin
          className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400"
          aria-hidden="true"
        />
        <input
          id={id}
          type="text"
          value={value}
          onChange={(e) => {
            const next = e.target.value
            onTextChange(next)
            if (next.trim().length < 2) {
              setResults([])
              setOpen(false)
              setErrorMsg(null)
            }
          }}
          onFocus={() => {
            if (results.length > 0) setOpen(true)
          }}
          onBlur={() => {
            window.setTimeout(() => setOpen(false), 160)
          }}
          placeholder={placeholder}
          autoComplete="off"
          className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
        />
        {searching ? (
          <Loader2
            className="absolute right-3 h-4 w-4 animate-spin text-slate-400"
            aria-hidden="true"
          />
        ) : value ? (
          <button
            type="button"
            onClick={() => {
              onClear()
              setResults([])
              setOpen(false)
            }}
            aria-label={`Clear ${label.toLowerCase()}`}
            className="absolute right-2.5 rounded-full p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {open && (results.length > 0 || errorMsg) && (
        <ul className="absolute z-30 mt-1 max-h-52 w-full overflow-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
          {errorMsg ? (
            <li className="px-3 py-2 text-xs text-amber-700">
              {errorMsg}. You can use Manual Climate below.
            </li>
          ) : (
            results.map((city) => (
              <li key={city.id}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    skipSearchRef.current = true
                    onSelect(city)
                    setResults([])
                    setErrorMsg(null)
                    setOpen(false)
                  }}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-slate-800 hover:bg-slate-50"
                >
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                  <span className="truncate">{city.displayName}</span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  )
}

interface PackViewProps {
  mode: WorkspaceMode
  onOpenChecklist?: (tripId: string) => void
}

export function PackView({ mode, onOpenChecklist }: PackViewProps) {
  const isDemo = mode === 'demo'

  const [garments, setGarments] = useState<Garment[]>([])
  const [essentials, setEssentials] = useState<Essential[]>([])
  const [savedTrips, setSavedTrips] = useState<Trip[]>([])
  const [loadingData, setLoadingData] = useState(true)

  // Trip form state
  const [tripName, setTripName] = useState('')
  const [originQuery, setOriginQuery] = useState('')
  const [originLoc, setOriginLoc] = useState<CityLocation | null>(null)
  const [destQuery, setDestQuery] = useState('')
  const [destLoc, setDestLoc] = useState<CityLocation | null>(null)
  const [startDate, setStartDate] = useState(() => addDaysIsoDate(getTodayIsoDate(), 1))
  const [days, setDays] = useState(4)
  const [fancyNights, setFancyNights] = useState(1)
  const [hasActiveOutdoor, setHasActiveOutdoor] = useState(false)
  const [manualClimate, setManualClimate] = useState<ManualClimateKey | null>(null)
  const [climateOpen, setClimateOpen] = useState(false)
  const [presetsOpen, setPresetsOpen] = useState(isDemo)

  // Plan & UI state
  const [activeTripId, setActiveTripId] = useState<string | null>(null)
  const [weather, setWeather] = useState<WeatherSnapshot | null>(null)
  const [plan, setPlan] = useState<PackingResult | null>(null)
  const [fetchingWeather, setFetchingWeather] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [outfitsOpen, setOutfitsOpen] = useState(true)
  const [swapTarget, setSwapTarget] = useState<PackedGarment | null>(null)
  const [savedBanner, setSavedBanner] = useState<string | null>(null)

  const resultsRef = useRef<HTMLDivElement>(null)
  const requestSeqRef = useRef(0)

  const garmentsById = useMemo(
    () => new Map(garments.map((g) => [g.id, g])),
    [garments],
  )

  useEffect(() => {
    let cancelled = false
    async function load() {
      let rows = await getGarmentsByMode(isDemo)
      if (isDemo && rows.length === 0 && !hasDemoSeeded()) {
        await seedDemoCloset()
        rows = await getGarmentsByMode(true)
      }
      const [basicRows, tripRows] = await Promise.all([
        ensureEssentials(),
        getTripsByMode(isDemo),
      ])
      if (!cancelled) {
        setGarments(rows)
        setEssentials(basicRows)
        setSavedTrips(tripRows)
        setLoadingData(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [isDemo])

  function rebuildPlan(
    nextWeather: WeatherSnapshot,
    nextDays = days,
    nextFancy = fancyNights,
    nextOutdoor = hasActiveOutdoor,
    sourceGarments = garments,
    sourceEssentials = essentials,
  ) {
    const result = generatePackingPlan({
      garments: sourceGarments,
      essentials: sourceEssentials,
      isDemo,
      days: nextDays,
      fancyNights: nextFancy,
      hasActiveOutdoor: nextOutdoor,
      weather: nextWeather,
      styleProfile: getStyleProfile(),
    })
    setWeather(nextWeather)
    setPlan(result)
    setSavedBanner(null)
  }

  async function runWeatherAndPlan(options: {
    destination: CityLocation | null
    origin: CityLocation | null
    startDate: string
    days: number
    fancyNights: number
    hasActiveOutdoor: boolean
    overrideClimate: ManualClimateKey | null
    fallbackClimate?: ManualClimateKey
    scrollToResults?: boolean
  }) {
    setFormError(null)
    setActiveTripId(null)

    if (options.overrideClimate) {
      const originMin = weather?.originMinC ?? null
      const originMax = weather?.originMaxC ?? null
      const manualSnap = buildManualWeather(options.overrideClimate, originMin, originMax)
      rebuildPlan(manualSnap, options.days, options.fancyNights, options.hasActiveOutdoor)
      if (options.scrollToResults) {
        window.setTimeout(() => {
          resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }, 60)
      }
      return
    }

    if (!options.destination) {
      setFormError('Pick a destination city or choose a Manual Climate override below.')
      setClimateOpen(true)
      return
    }

    const seq = ++requestSeqRef.current
    setFetchingWeather(true)
    try {
      const snap = await fetchTripWeather({
        destination: options.destination,
        origin: options.origin,
        startDate: options.startDate,
        days: options.days,
        fallbackClimate: options.fallbackClimate ?? 'mild',
      })
      if (seq !== requestSeqRef.current) return
      rebuildPlan(snap, options.days, options.fancyNights, options.hasActiveOutdoor)
      if (options.scrollToResults) {
        window.setTimeout(() => {
          resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }, 60)
      }
    } finally {
      if (seq === requestSeqRef.current) {
        setFetchingWeather(false)
      }
    }
  }

  function handleApplyPreset(preset: DemoPreset) {
    const nextStart = addDaysIsoDate(getTodayIsoDate(), 1)
    setTripName(preset.tripName)
    setOriginLoc(preset.origin)
    setOriginQuery(preset.origin.displayName)
    setDestLoc(preset.destination)
    setDestQuery(preset.destination.displayName)
    setStartDate(nextStart)
    setDays(preset.days)
    setFancyNights(preset.fancyNights)
    setHasActiveOutdoor(preset.hasActiveOutdoor)
    setManualClimate(null)
    void runWeatherAndPlan({
      destination: preset.destination,
      origin: preset.origin,
      startDate: nextStart,
      days: preset.days,
      fancyNights: preset.fancyNights,
      hasActiveOutdoor: preset.hasActiveOutdoor,
      overrideClimate: null,
      fallbackClimate: preset.fallbackClimate,
      scrollToResults: true,
    })
  }

  function handleSelectManualClimate(key: ManualClimateKey) {
    setManualClimate(key)
    setFormError(null)
    void runWeatherAndPlan({
      destination: destLoc,
      origin: originLoc,
      startDate,
      days,
      fancyNights,
      hasActiveOutdoor,
      overrideClimate: key,
      scrollToResults: false,
    })
  }

  function handleClearManualClimate() {
    setManualClimate(null)
    if (destLoc) {
      void runWeatherAndPlan({
        destination: destLoc,
        origin: originLoc,
        startDate,
        days,
        fancyNights,
        hasActiveOutdoor,
        overrideClimate: null,
      })
    }
  }

  function handleTogglePlanPacked(garmentId: string) {
    setPlan((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        packedGarments: prev.packedGarments.map((item) =>
          item.garmentId === garmentId
            ? { ...item, outboundPacked: !item.outboundPacked }
            : item,
        ),
      }
    })
    setSavedBanner(null)
  }

  function handleSwapGarment(oldId: string, newGarment: Garment) {
    if (!plan || !weather) return
    const nextPacked = plan.packedGarments.map((item) => {
      if (item.garmentId !== oldId) return item
      const baseRole = item.roleReason.replace(/ · Laundry$/, '')
      return {
        ...item,
        garmentId: newGarment.id,
        roleReason: newGarment.isClean ? baseRole : `${baseRole} · Laundry`,
      }
    })
    const nextOutfits = generateSuggestedOutfits(nextPacked, garmentsById, {
      days,
      fancyNights,
      hasActiveOutdoor,
      weather,
      styleProfile: getStyleProfile(),
    })
    setPlan({
      ...plan,
      packedGarments: nextPacked,
      suggestedOutfits: nextOutfits,
    })
    setSwapTarget(null)
    setSavedBanner(null)
  }

  async function handleSaveTrip() {
    if (!plan || !weather) return
    const destLabel = destQuery.trim() || (manualClimate ? `${MANUAL_CLIMATE_PRESETS.find((p) => p.key === manualClimate)?.shortLabel ?? 'Custom'} Destination` : 'Custom Trip')
    const resolvedName = tripName.trim() || `${destLabel.split(',')[0]} · ${days}d`
    const existingTrip = activeTripId
      ? savedTrips.find((t) => t.id === activeTripId)
      : undefined

    const trip: Trip = {
      id: activeTripId ?? createTripId(),
      name: resolvedName,
      originCity: originQuery.trim(),
      destinationCity: destLabel,
      startDate,
      days,
      fancyNights,
      hasActiveOutdoor,
      isDemo,
      status: existingTrip?.status ?? 'packing',
      createdAt: existingTrip?.createdAt ?? Date.now(),
      weatherSnapshot: weather,
      packedGarments: plan.packedGarments,
      packedEssentials: plan.packedEssentials,
      travelNonClothing: existingTrip?.travelNonClothing ?? createDefaultNonClothing(),
      suggestedOutfits: plan.suggestedOutfits,
      ...(existingTrip?.boughtOnTrip ? { boughtOnTrip: existingTrip.boughtOnTrip } : {}),
    }

    await saveTrip(trip)
    const refreshed = await getTripsByMode(isDemo)
    setSavedTrips(refreshed)
    setActiveTripId(trip.id)
    setSavedBanner(`Saved "${trip.name}" — opening checklist.`)
    onOpenChecklist?.(trip.id)
  }

  function handleOpenSavedTrip(trip: Trip) {
    if (onOpenChecklist) {
      onOpenChecklist(trip.id)
      return
    }
    setActiveTripId(trip.id)
    setTripName(trip.name)
    setOriginQuery(trip.originCity)
    setOriginLoc(null)
    setDestQuery(trip.destinationCity)
    setDestLoc(null)
    setStartDate(trip.startDate)
    setDays(trip.days)
    setFancyNights(trip.fancyNights)
    setHasActiveOutdoor(trip.hasActiveOutdoor)
    setManualClimate(null)
    setWeather(trip.weatherSnapshot)

    const qtyById = new Map(essentials.map((e) => [e.id, e]))
    const essentialDetails = trip.packedEssentials.map((pe) => {
      const record = qtyById.get(pe.essentialId)
      const ownedCount = record?.ownedCount ?? 0
      const cleanCount = record?.cleanCount ?? 0
      const shortage =
        !isDemo && ownedCount > 0 && cleanCount < pe.requiredQty
          ? pe.requiredQty - cleanCount
          : 0
      return {
        essentialId: pe.essentialId,
        label: pe.label,
        requiredQty: pe.requiredQty,
        ownedCount,
        cleanCount,
        shortage,
      }
    })

    const savedInsights = [
      `Loaded saved trip (${trip.status}) from ${trip.startDate}.`,
      ...essentialDetails
        .filter((e) => e.shortage > 0)
        .map((e) => `Need laundry: ${e.label} (short ${e.shortage})`),
    ]

    setPlan({
      packedGarments: trip.packedGarments,
      packedEssentials: trip.packedEssentials,
      essentialDetails,
      suggestedOutfits: trip.suggestedOutfits,
      insights: savedInsights,
      usedDirtyFallback: trip.packedGarments.some((g) => g.roleReason.includes('Laundry')),
    })
    setSavedBanner(null)
    window.setTimeout(() => {
      resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 60)
  }

  async function handleDeleteSavedTrip(id: string) {
    await deleteTrip(id)
    setSavedTrips((prev) => prev.filter((t) => t.id !== id))
    if (activeTripId === id) {
      setActiveTripId(null)
    }
  }

  const groupedPacked = useMemo(() => {
    if (!plan) return []
    const map = new Map<GarmentCategory, PackedGarment[]>()
    for (const item of plan.packedGarments) {
      const garment = garmentsById.get(item.garmentId)
      if (!garment) continue
      const list = map.get(garment.category) ?? []
      list.push(item)
      map.set(garment.category, list)
    }
    return CATEGORY_OPTIONS.filter((cat) => (map.get(cat.value)?.length ?? 0) > 0).map(
      (cat) => ({
        category: cat.value,
        label: cat.shortLabel,
        items: map.get(cat.value) ?? [],
      }),
    )
  }, [plan, garmentsById])

  const swapCandidates = useMemo(() => {
    if (!swapTarget || !plan) return []
    const currentGarment = garmentsById.get(swapTarget.garmentId)
    if (!currentGarment) return []
    const packedIds = new Set(plan.packedGarments.map((p) => p.garmentId))
    return getSwapCandidates(
      garments,
      currentGarment.category,
      packedIds,
      swapTarget.garmentId,
    ).items
  }, [swapTarget, plan, garments, garmentsById])

  if (loadingData) {
    return (
      <div className="flex flex-1 items-center justify-center py-20 text-sm text-slate-500">
        Loading wardrobe &amp; trips...
      </div>
    )
  }

  return (
    <div className="flex flex-1 flex-col space-y-4 px-4 pb-8 pt-4">
      {/* 1-Tap Demo Presets */}
      <section
        aria-label="Quick trip presets"
        className={
          isDemo
            ? 'rounded-2xl border border-indigo-200 bg-indigo-50/70 p-3.5'
            : 'rounded-2xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5'
        }
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles
              className={`h-4 w-4 ${isDemo ? 'text-indigo-600' : 'text-slate-500'}`}
              aria-hidden="true"
            />
            <h2
              className={`text-xs font-semibold uppercase tracking-wide ${isDemo ? 'text-indigo-900' : 'text-slate-600'}`}
            >
              1-Tap Trip Presets
            </h2>
          </div>
          {!isDemo && (
            <button
              type="button"
              onClick={() => setPresetsOpen((prev) => !prev)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900"
            >
              <span>{presetsOpen ? 'Hide' : 'Show'}</span>
              {presetsOpen ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          )}
        </div>

        {(isDemo || presetsOpen) && (
          <div className="mt-2.5 grid gap-2 sm:grid-cols-3">
            {DEMO_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleApplyPreset(preset)}
                disabled={fetchingWeather}
                className="flex flex-col items-start rounded-xl border border-indigo-200/80 bg-white px-3 py-2.5 text-left shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all hover:border-indigo-400 hover:shadow-sm active:scale-[0.99] disabled:opacity-60"
              >
                <span className="text-xs font-semibold text-slate-900">
                  {preset.label}
                </span>
                <span className="mt-0.5 text-[11px] text-slate-500">
                  {preset.shortMeta}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Saved Trips Strip */}
      {savedTrips.length > 0 && (
        <section aria-label="Saved trips" className="space-y-2">
          <div className="flex items-center justify-between px-0.5">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Saved Trips ({savedTrips.length})
            </h2>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {savedTrips.map((trip) => {
              const isSelected = trip.id === activeTripId
              return (
                <div
                  key={trip.id}
                  className={`flex shrink-0 items-center gap-2 rounded-xl border px-3 py-2 transition-colors ${
                    isSelected
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleOpenSavedTrip(trip)}
                    className="text-left"
                  >
                    <p className="text-xs font-semibold leading-tight">{trip.name}</p>
                    <p
                      className={`mt-0.5 text-[10px] ${
                        isSelected ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {trip.days}d · {trip.packedGarments.length} items · {trip.status}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteSavedTrip(trip.id)}
                    aria-label={`Delete ${trip.name}`}
                    className={`rounded-md p-1 transition-colors ${
                      isSelected
                        ? 'text-slate-400 hover:bg-slate-800 hover:text-white'
                        : 'text-slate-400 hover:bg-slate-100 hover:text-rose-600'
                    }`}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {/* Trip Builder Form */}
      <section
        aria-label="Trip builder"
        className="space-y-3.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Build Your Trip</h2>
            <p className="text-[11px] text-slate-500">
              Free Open-Meteo weather · zero API keys
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-slate-600">
            {garments.length} closet items
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <CityAutocomplete
            id="dest-city"
            label="Destination"
            placeholder="e.g., Goa, Manali, Tokyo"
            value={destQuery}
            selected={destLoc}
            onTextChange={(text) => {
              setDestQuery(text)
              if (destLoc && text !== destLoc.displayName) setDestLoc(null)
            }}
            onSelect={(city) => {
              setDestLoc(city)
              setDestQuery(city.displayName)
              setManualClimate(null)
              setFormError(null)
            }}
            onClear={() => {
              setDestQuery('')
              setDestLoc(null)
            }}
          />

          <CityAutocomplete
            id="origin-city"
            label="Origin City"
            placeholder="e.g., New Delhi"
            value={originQuery}
            selected={originLoc}
            optional
            onTextChange={(text) => {
              setOriginQuery(text)
              if (originLoc && text !== originLoc.displayName) setOriginLoc(null)
            }}
            onSelect={(city) => {
              setOriginLoc(city)
              setOriginQuery(city.displayName)
            }}
            onClear={() => {
              setOriginQuery('')
              setOriginLoc(null)
            }}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="start-date"
              className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-700"
            >
              <Calendar className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              <span>Start Date</span>
            </label>
            <input
              id="start-date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <span className="mb-1 block text-xs font-semibold text-slate-700">
              Trip Duration
            </span>
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-2 py-1.5">
              <button
                type="button"
                aria-label="Decrease duration"
                onClick={() => {
                  const next = Math.max(1, days - 1)
                  setDays(next)
                  setFancyNights((f) => Math.min(f, next))
                }}
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-slate-700 shadow-sm hover:bg-slate-100"
              >
                <Minus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <span className="text-sm font-semibold tabular-nums text-slate-900">
                {days} {days === 1 ? 'day' : 'days'}
              </span>
              <button
                type="button"
                aria-label="Increase duration"
                onClick={() => setDays((d) => Math.min(14, d + 1))}
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-slate-700 shadow-sm hover:bg-slate-100"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        <input
          type="range"
          min={1}
          max={14}
          value={days}
          aria-label="Trip duration slider"
          onChange={(e) => {
            const next = Number(e.target.value)
            setDays(next)
            setFancyNights((f) => Math.min(f, next))
          }}
          className="h-1.5 w-full cursor-pointer accent-slate-900"
        />

        <div className="grid grid-cols-2 gap-3">
          <div>
            <span className="mb-1 block text-xs font-semibold text-slate-700">
              Fancy / Dressy Nights
            </span>
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-2 py-1.5">
              <button
                type="button"
                aria-label="Decrease fancy nights"
                onClick={() => setFancyNights((f) => Math.max(0, f - 1))}
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-slate-700 shadow-sm hover:bg-slate-100"
              >
                <Minus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <span className="text-sm font-semibold tabular-nums text-slate-900">
                {fancyNights}
              </span>
              <button
                type="button"
                aria-label="Increase fancy nights"
                onClick={() =>
                  setFancyNights((f) => Math.min(Math.min(days, 5), f + 1))
                }
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-slate-700 shadow-sm hover:bg-slate-100"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="flex flex-col">
            <span className="mb-1 block text-xs font-semibold text-slate-700">
              Activity Style
            </span>
            <button
              type="button"
              onClick={() => setHasActiveOutdoor((v) => !v)}
              aria-pressed={hasActiveOutdoor}
              className={`flex h-[42px] items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                hasActiveOutdoor
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Active / Outdoor</span>
            </button>
          </div>
        </div>

        {/* Manual Climate Override */}
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70">
          <button
            type="button"
            onClick={() => setClimateOpen((o) => !o)}
            className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-semibold text-slate-700"
          >
            <span className="flex items-center gap-1.5">
              <Thermometer className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              <span>
                Manual Climate Override
                {manualClimate
                  ? ` · ${MANUAL_CLIMATE_PRESETS.find((p) => p.key === manualClimate)?.shortLabel}`
                  : ''}
              </span>
            </span>
            {climateOpen ? (
              <ChevronUp className="h-4 w-4 text-slate-400" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-400" aria-hidden="true" />
            )}
          </button>

          {climateOpen && (
            <div className="space-y-2 border-t border-slate-200/70 px-3 pb-3 pt-2.5">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {MANUAL_CLIMATE_PRESETS.map((preset) => {
                  const active = manualClimate === preset.key
                  return (
                    <button
                      key={preset.key}
                      type="button"
                      onClick={() => handleSelectManualClimate(preset.key)}
                      className={`rounded-lg border px-2.5 py-2 text-center text-[11px] font-semibold transition-colors ${
                        active
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      {preset.label}
                    </button>
                  )
                })}
              </div>
              {manualClimate && (
                <button
                  type="button"
                  onClick={handleClearManualClimate}
                  className="text-[11px] font-semibold text-indigo-700 underline underline-offset-2"
                >
                  Reset to live Open-Meteo forecast
                </button>
              )}
            </div>
          )}
        </div>

        {formError && (
          <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 ring-1 ring-amber-200">
            {formError}
          </p>
        )}

        <button
          type="button"
          onClick={() =>
            void runWeatherAndPlan({
              destination: destLoc,
              origin: originLoc,
              startDate,
              days,
              fancyNights,
              hasActiveOutdoor,
              overrideClimate: manualClimate,
              scrollToResults: true,
            })
          }
          disabled={fetchingWeather}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
        >
          {fetchingWeather ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Checking weather &amp; packing...</span>
            </>
          ) : (
            <>
              <Luggage className="h-4 w-4" aria-hidden="true" />
              <span>Generate Packing Plan</span>
            </>
          )}
        </button>
      </section>

      {/* Results View */}
      {plan && weather && (
        <div ref={resultsRef} className="space-y-4 scroll-mt-20">
          {/* Weather Banner */}
          <section
            aria-label="Weather summary"
            className="rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-900 to-slate-800 p-4 text-white shadow-sm"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wide text-slate-300">
                  {destQuery || 'Destination Forecast'}
                </p>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-2xl font-bold tabular-nums">
                    {weather.destMinC}°–{weather.destMaxC}°C
                  </span>
                  <span className="text-xs text-slate-300">
                    {weather.conditionSummary}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ${
                    weather.isManualOrFallback
                      ? 'bg-amber-400/20 text-amber-200'
                      : 'bg-emerald-400/20 text-emerald-200'
                  }`}
                >
                  {weather.isManualOrFallback ? 'Fallback / Manual' : 'Live Open-Meteo'}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-xs font-medium">
                  {weather.destRainProb >= 40 ? (
                    <CloudRain className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
                  ) : (
                    <Sun className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                  )}
                  <span className="tabular-nums">{weather.destRainProb}% rain</span>
                </span>
              </div>
            </div>

            {weather.originMinC !== null && weather.originMaxC !== null && (
              <div className="mt-3 flex items-center justify-between rounded-xl bg-white/10 px-3 py-2 text-xs">
                <span className="text-slate-200">
                  Origin ({originQuery.split(',')[0] || 'Departure'}):{' '}
                  <strong className="tabular-nums text-white">
                    {weather.originMinC}°–{weather.originMaxC}°C
                  </strong>
                </span>
                <span className="text-[11px] text-slate-300">
                  {weather.originMinC < weather.destMinC - 3
                    ? 'Origin colder — transit layer'
                    : weather.originMinC > weather.destMinC + 5
                      ? 'Destination much colder'
                      : 'Similar temps'}
                </span>
              </div>
            )}

            {weather.isManualOrFallback && weather.fallbackNote && (
              <div className="mt-3 flex items-start gap-2 rounded-xl bg-amber-400/20 px-3 py-2 text-[11px] text-amber-100 ring-1 ring-amber-300/30">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                <span>{weather.fallbackNote}</span>
              </div>
            )}
          </section>

          {/* Packing Insights */}
          {plan.insights.length > 0 && (
            <section
              aria-label="Packing insights"
              className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5"
            >
              <h3 className="text-xs font-semibold uppercase tracking-wide text-emerald-900">
                Capsule Insights
              </h3>
              <ul className="mt-2 space-y-1.5">
                {plan.insights.map((line) => (
                  <li
                    key={line}
                    className="flex items-start gap-2 text-xs leading-snug text-emerald-950"
                  >
                    <Check
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600"
                      aria-hidden="true"
                    />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Essentials Strip */}
          <section
            aria-label="Essentials quantities"
            className="rounded-2xl border border-slate-200 bg-white p-3.5"
          >
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Innerwear &amp; Basics
              </h3>
              <span className="text-[11px] text-slate-400">
                {days > 7 ? 'Capped for mid-trip laundry' : `${days}d + spare buffer`}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {plan.essentialDetails.map((item) => (
                <div
                  key={item.essentialId}
                  className={`rounded-xl border px-3 py-2 ${
                    item.shortage > 0
                      ? 'border-amber-200 bg-amber-50'
                      : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <p className="text-xs font-semibold text-slate-900">
                    {item.label} ×{item.requiredQty}
                  </p>
                  {item.shortage > 0 ? (
                    <p className="mt-0.5 text-[10px] font-semibold text-amber-800">
                      Need laundry · short by {item.shortage}
                    </p>
                  ) : (
                    <p className="mt-0.5 text-[10px] text-slate-500">
                      {isDemo
                        ? 'Stocked (demo)'
                        : item.ownedCount > 0
                          ? `${item.cleanCount}/${item.ownedCount} clean`
                          : 'Qty target'}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* Visual Packing List */}
          <section aria-label="Visual packing list" className="space-y-3">
            <div className="flex items-center justify-between px-0.5">
              <h3 className="text-sm font-semibold text-slate-900">
                Capsule Packing List ({plan.packedGarments.length} garments)
              </h3>
              <span className="text-[11px] text-slate-500">Tap Swap to customize</span>
            </div>

            {groupedPacked.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center text-xs text-slate-500">
                No garments in your active closet yet. Add items on the Closet tab or switch to Demo mode.
              </div>
            ) : (
              groupedPacked.map((group) => (
                <div
                  key={group.category}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-white"
                >
                  <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-3.5 py-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                      {group.label}
                    </h4>
                    <span className="text-[11px] font-medium text-slate-400">
                      {group.items.length}
                    </span>
                  </div>
                  <ul className="divide-y divide-slate-100">
                    {group.items.map((entry) => {
                      const garment = garmentsById.get(entry.garmentId)
                      if (!garment) return null
                      const colorMeta = COLOR_MAP[garment.primaryColor]
                      return (
                        <li
                          key={entry.garmentId}
                          className={`flex items-center gap-3 px-3.5 py-2.5 transition-colors ${
                            entry.outboundPacked ? 'bg-emerald-50/45' : 'bg-white'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleTogglePlanPacked(entry.garmentId)}
                            aria-pressed={entry.outboundPacked}
                            aria-label={`Mark ${garment.name} as ${
                              entry.outboundPacked ? 'unpacked' : 'packed'
                            }`}
                            className="flex min-w-0 flex-1 items-center gap-3 text-left"
                          >
                            <div
                              className={`relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border bg-slate-100 transition-opacity ${
                                entry.outboundPacked
                                  ? 'border-emerald-300'
                                  : 'border-slate-200/80'
                              }`}
                            >
                              <GarmentThumb
                                garment={garment}
                                className={`h-full w-full transition-opacity ${
                                  entry.outboundPacked ? 'opacity-55' : ''
                                }`}
                              />
                              {entry.outboundPacked && (
                                <span
                                  aria-hidden="true"
                                  className="absolute inset-0 flex items-center justify-center bg-emerald-600/20"
                                >
                                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-600 text-white shadow-md">
                                    <Check className="h-4 w-4" strokeWidth={3} />
                                  </span>
                                </span>
                              )}
                              {garment.rainSafe && !entry.outboundPacked && (
                                <span
                                  title="Rain-safe"
                                  className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-white/95 text-sky-600 shadow-sm"
                                >
                                  <Droplets className="h-2.5 w-2.5" aria-hidden="true" />
                                </span>
                              )}
                            </div>

                            <div className="min-w-0 flex-1">
                              <p
                                className={`truncate text-[13px] font-semibold transition-colors ${
                                  entry.outboundPacked
                                    ? 'text-slate-500 line-through'
                                    : 'text-slate-900'
                                }`}
                              >
                                {garment.name}
                              </p>
                              <div
                                className={`mt-1 flex flex-wrap items-center gap-1.5 transition-opacity ${
                                  entry.outboundPacked ? 'opacity-65' : ''
                                }`}
                              >
                                <span
                                  className="h-2.5 w-2.5 rounded-full"
                                  style={{
                                    backgroundColor: colorMeta?.hex ?? '#94A3B8',
                                    border: `1px solid ${colorMeta?.borderHex ?? 'rgba(15,23,42,0.18)'}`,
                                  }}
                                  title={colorMeta?.label ?? garment.primaryColor}
                                />
                                <WarmthIcon warmth={garment.warmth} className="h-3 w-3" />
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                    entry.roleReason.includes('Fancy')
                                      ? 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200'
                                      : entry.roleReason.includes('Rain')
                                        ? 'bg-sky-50 text-sky-700 ring-1 ring-sky-200'
                                        : entry.roleReason.includes('transit') ||
                                            entry.roleReason.includes('Transit')
                                          ? 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
                                          : entry.roleReason.includes('Laundry')
                                            ? 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
                                            : 'bg-slate-100 text-slate-600'
                                  }`}
                                >
                                  {entry.roleReason}
                                </span>
                                {entry.outboundPacked && (
                                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                                    Packed
                                  </span>
                                )}
                                {entry.wearingInTransit && (
                                  <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-medium text-white">
                                    Transit
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => setSwapTarget(entry)}
                            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50"
                          >
                            <ArrowLeftRight className="h-3 w-3" aria-hidden="true" />
                            <span>Swap</span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ))
            )}
          </section>

          {/* Expandable Day-by-Day Outfit Plan */}
          {plan.suggestedOutfits.length > 0 && (
            <section
              aria-label="Day-by-day outfit plan"
              className="overflow-hidden rounded-2xl border border-slate-200 bg-white"
            >
              <button
                type="button"
                onClick={() => setOutfitsOpen((o) => !o)}
                className="flex w-full items-center justify-between px-4 py-3 text-left"
              >
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Day-by-Day Outfit Plan
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {plan.suggestedOutfits.length} color-matched combos from {plan.packedGarments.length} packed pieces
                  </p>
                </div>
                {outfitsOpen ? (
                  <ChevronUp className="h-4 w-4 text-slate-400" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-400" aria-hidden="true" />
                )}
              </button>

              {outfitsOpen && (
                <ul className="divide-y divide-slate-100 border-t border-slate-100">
                  {plan.suggestedOutfits.map((outfit, idx) => (
                    <li
                      key={`${outfit.day}-${outfit.occasion}-${idx}`}
                      className="space-y-2 px-4 py-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-white">
                            Day {outfit.day}
                          </span>
                          <span
                            className={`text-xs font-semibold ${
                              outfit.occasion.startsWith('Fancy')
                                ? 'text-indigo-700'
                                : 'text-slate-800'
                            }`}
                          >
                            {outfit.occasion}
                          </span>
                        </div>
                        <span className="text-[11px] font-medium text-emerald-700">
                          {outfit.colorNote}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {outfit.garmentIds.map((gid) => {
                          const g = garmentsById.get(gid)
                          if (!g) return null
                          return (
                            <div
                              key={gid}
                              title={g.name}
                              className="flex items-center gap-1.5 rounded-lg border border-slate-200/80 bg-slate-50 pr-2"
                            >
                              <GarmentThumb
                                garment={g}
                                className="h-9 w-9 rounded-l-lg"
                              />
                              <span className="max-w-[110px] truncate text-[11px] font-medium text-slate-700">
                                {g.name}
                              </span>
                            </div>
                          )
                        })}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {/* Save Trip CTA */}
          <div className="space-y-2 pt-1">
            {savedBanner && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
                <BookmarkCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{savedBanner}</span>
              </div>
            )}
            <button
              type="button"
              onClick={() => void handleSaveTrip()}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 active:scale-[0.99]"
            >
              <BookmarkCheck className="h-4 w-4" aria-hidden="true" />
              <span>
                {activeTripId ? 'Update Saved Trip' : 'Save Trip & Start Packing'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Swap Garment Modal */}
      {swapTarget && plan && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Swap garment"
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-4"
          onClick={() => setSwapTarget(null)}
        >
          <div
            className="max-h-[80dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-4 shadow-xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Swap {garmentsById.get(swapTarget.garmentId)?.name}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Choose another piece from your closet
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSwapTarget(null)}
                aria-label="Close swap modal"
                className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {swapCandidates.length === 0 ? (
              <p className="rounded-xl bg-slate-50 px-3 py-6 text-center text-xs text-slate-500">
                No other garments in this category are available to swap.
              </p>
            ) : (
              <ul className="space-y-2">
                {swapCandidates.map((candidate) => {
                  const previewTop = plan.packedGarments
                    .map((p) => garmentsById.get(p.garmentId))
                    .find((g) => g && g.category === 'top' && g.id !== swapTarget.garmentId)
                  const harmony =
                    candidate.category === 'bottom' && previewTop
                      ? scoreOutfitComplete([previewTop, candidate], getStyleProfile())
                      : null
                  return (
                    <li key={candidate.id}>
                      <button
                        type="button"
                        onClick={() => handleSwapGarment(swapTarget.garmentId, candidate)}
                        className="flex w-full items-center gap-3 rounded-xl border border-slate-200 p-2 text-left transition-colors hover:border-slate-900 hover:bg-slate-50"
                      >
                        <GarmentThumb
                          garment={candidate}
                          className="h-12 w-12 shrink-0 rounded-lg border border-slate-200"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-slate-900">
                            {candidate.name}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {candidate.warmth} · {candidate.formality.replace('_', ' ')}
                            {candidate.rainSafe ? ' · rain-safe' : ''}
                            {!candidate.isClean ? ' · laundry' : ''}
                          </p>
                          {harmony && (
                            <p className="mt-0.5 text-[10px] font-medium text-emerald-700">
                              Style: {harmony.note} ({harmony.score})
                            </p>
                          )}
                        </div>
                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-700">
                          Use
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
