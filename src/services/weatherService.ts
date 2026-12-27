import type { WeatherSnapshot } from '../db/wardrobeDb'

export interface CityLocation {
  id: number
  name: string
  admin1?: string
  country: string
  latitude: number
  longitude: number
  displayName: string
}

export type ManualClimateKey = 'hot' | 'mild' | 'cold' | 'rainy'

export interface ManualClimatePreset {
  key: ManualClimateKey
  label: string
  shortLabel: string
  summary: string
  destMinC: number
  destMaxC: number
  destRainProb: number
}

export const MANUAL_CLIMATE_PRESETS: readonly ManualClimatePreset[] = [
  {
    key: 'hot',
    label: 'Hot / Tropical',
    shortLabel: 'Hot',
    summary: 'Hot & tropical (manual)',
    destMinC: 26,
    destMaxC: 33,
    destRainProb: 20,
  },
  {
    key: 'mild',
    label: 'Mild / Pleasant',
    shortLabel: 'Mild',
    summary: 'Mild & pleasant (manual)',
    destMinC: 16,
    destMaxC: 24,
    destRainProb: 15,
  },
  {
    key: 'cold',
    label: 'Cold / Winter',
    shortLabel: 'Cold',
    summary: 'Cold & winter (manual)',
    destMinC: 2,
    destMaxC: 10,
    destRainProb: 20,
  },
  {
    key: 'rainy',
    label: 'Rainy',
    shortLabel: 'Rainy',
    summary: 'Rainy & humid (manual)',
    destMinC: 23,
    destMaxC: 28,
    destRainProb: 80,
  },
]

export const PRESET_LOCATIONS: Record<string, CityLocation> = {
  goa: {
    id: 1271157,
    name: 'Goa',
    admin1: 'Goa',
    country: 'India',
    latitude: 15.4909,
    longitude: 73.8278,
    displayName: 'Goa, India',
  },
  manali: {
    id: 1263969,
    name: 'Manali',
    admin1: 'Himachal Pradesh',
    country: 'India',
    latitude: 32.2396,
    longitude: 77.1887,
    displayName: 'Manali, Himachal Pradesh, India',
  },
  mumbai: {
    id: 1275339,
    name: 'Mumbai',
    admin1: 'Maharashtra',
    country: 'India',
    latitude: 19.076,
    longitude: 72.8777,
    displayName: 'Mumbai, Maharashtra, India',
  },
  delhi: {
    id: 1273294,
    name: 'New Delhi',
    admin1: 'Delhi',
    country: 'India',
    latitude: 28.6139,
    longitude: 77.209,
    displayName: 'New Delhi, India',
  },
}

interface GeocodingResult {
  id: number
  name: string
  admin1?: string
  country?: string
  latitude: number
  longitude: number
}

interface ForecastDaily {
  time: string[]
  temperature_2m_max: (number | null)[]
  temperature_2m_min: (number | null)[]
  precipitation_probability_max: (number | null)[]
  weather_code: (number | null)[]
}

interface ForecastResponse {
  daily?: ForecastDaily
}

const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search'
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast'

export function buildManualWeather(
  key: ManualClimateKey,
  originMinC: number | null = null,
  originMaxC: number | null = null,
): WeatherSnapshot {
  const preset =
    MANUAL_CLIMATE_PRESETS.find((p) => p.key === key) ?? MANUAL_CLIMATE_PRESETS[1]
  return {
    originMinC,
    originMaxC,
    destMinC: preset.destMinC,
    destMaxC: preset.destMaxC,
    destRainProb: preset.destRainProb,
    conditionSummary: preset.summary,
    isManualOrFallback: true,
    fallbackNote: `Manual climate override active: ${preset.label}`,
  }
}

export function describeWeatherCode(code: number): string {
  if (code === 0) return 'Clear skies'
  if (code <= 2) return 'Partly cloudy'
  if (code === 3) return 'Overcast'
  if (code === 45 || code === 48) return 'Foggy'
  if (code >= 51 && code <= 57) return 'Light drizzle'
  if (code >= 61 && code <= 67) return 'Rain'
  if (code >= 71 && code <= 77) return 'Snow'
  if (code >= 80 && code <= 82) return 'Rain showers'
  if (code >= 85 && code <= 86) return 'Snow showers'
  if (code >= 95) return 'Thunderstorms'
  return 'Mixed conditions'
}

export async function searchCities(
  query: string,
  signal?: AbortSignal,
): Promise<CityLocation[]> {
  const trimmed = query.trim()
  if (trimmed.length < 2) return []

  const url = `${GEOCODING_URL}?name=${encodeURIComponent(trimmed)}&count=5&language=en&format=json`
  const res = await fetch(url, { signal })
  if (!res.ok) {
    throw new Error(`City search failed (${res.status})`)
  }
  const data = (await res.json()) as { results?: GeocodingResult[] }
  return (data.results ?? []).map((item) => {
    const parts = [item.name]
    if (item.admin1 && item.admin1 !== item.name) parts.push(item.admin1)
    if (item.country) parts.push(item.country)
    return {
      id: item.id,
      name: item.name,
      admin1: item.admin1,
      country: item.country ?? '',
      latitude: item.latitude,
      longitude: item.longitude,
      displayName: parts.join(', '),
    }
  })
}

function parseLocalDate(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

export function getTodayIsoDate(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function addDaysIsoDate(baseIso: string, deltaDays: number): string {
  const d = parseLocalDate(baseIso)
  d.setDate(d.getDate() + deltaDays)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function daysFromToday(startDate: string): number {
  const today = parseLocalDate(getTodayIsoDate())
  const target = parseLocalDate(startDate)
  return Math.round((target.getTime() - today.getTime()) / 86_400_000)
}

async function fetchForecastDaily(
  lat: number,
  lon: number,
  signal?: AbortSignal,
): Promise<ForecastDaily> {
  const url = `${FORECAST_URL}?latitude=${lat}&longitude=${lon}&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&timezone=auto&forecast_days=16`
  const res = await fetch(url, { signal })
  if (!res.ok) {
    throw new Error(`Forecast failed (${res.status})`)
  }
  const data = (await res.json()) as ForecastResponse
  if (!data.daily || data.daily.time.length === 0) {
    throw new Error('Forecast response empty')
  }
  return data.daily
}

function validNumbers(values: (number | null | undefined)[]): number[] {
  return values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
}

function summarizeDailySlice(
  daily: ForecastDaily,
  startIdx: number,
  length: number,
): { minC: number; maxC: number; rainProb: number; summary: string } {
  const safeStart = Math.max(0, Math.min(startIdx, daily.time.length - 1))
  const safeEnd = Math.min(daily.time.length, safeStart + Math.max(1, length))

  const mins = validNumbers(daily.temperature_2m_min.slice(safeStart, safeEnd))
  const maxs = validNumbers(daily.temperature_2m_max.slice(safeStart, safeEnd))
  const rains = validNumbers(daily.precipitation_probability_max.slice(safeStart, safeEnd))
  const codes = validNumbers(daily.weather_code.slice(safeStart, safeEnd))

  const minC = mins.length > 0 ? Math.round(Math.min(...mins)) : 18
  const maxC = maxs.length > 0 ? Math.round(Math.max(...maxs)) : 25
  const rainProb = rains.length > 0 ? Math.round(Math.max(...rains)) : 0
  const worstCode = codes.length > 0 ? Math.max(...codes) : 0

  return {
    minC,
    maxC,
    rainProb,
    summary: describeWeatherCode(worstCode),
  }
}

export interface FetchTripWeatherOptions {
  destination: CityLocation
  origin?: CityLocation | null
  startDate: string
  days: number
  fallbackClimate?: ManualClimateKey
  signal?: AbortSignal
}

const HOME_CITY_STORAGE_KEY = 'packwise:home-city'

export function getSavedHomeCity(): CityLocation | null {
  try {
    const raw = localStorage.getItem(HOME_CITY_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<CityLocation>
    if (
      typeof parsed.id === 'number' &&
      typeof parsed.name === 'string' &&
      typeof parsed.displayName === 'string' &&
      typeof parsed.latitude === 'number' &&
      typeof parsed.longitude === 'number'
    ) {
      return {
        id: parsed.id,
        name: parsed.name,
        admin1: parsed.admin1,
        country: parsed.country ?? '',
        latitude: parsed.latitude,
        longitude: parsed.longitude,
        displayName: parsed.displayName,
      }
    }
  } catch {
    // Ignore storage/parse errors.
  }
  return null
}

export function setSavedHomeCity(city: CityLocation | null): void {
  try {
    if (!city) {
      localStorage.removeItem(HOME_CITY_STORAGE_KEY)
      return
    }
    localStorage.setItem(HOME_CITY_STORAGE_KEY, JSON.stringify(city))
  } catch {
    // Ignore storage errors.
  }
}

export async function fetchTodayWeather(
  city: CityLocation,
  fallbackClimate: ManualClimateKey = 'mild',
  signal?: AbortSignal,
): Promise<WeatherSnapshot> {
  return fetchTripWeather({
    destination: city,
    startDate: getTodayIsoDate(),
    days: 1,
    fallbackClimate,
    signal,
  })
}

export async function fetchTripWeather({
  destination,
  origin,
  startDate,
  days,
  fallbackClimate = 'mild',
  signal,
}: FetchTripWeatherOptions): Promise<WeatherSnapshot> {
  const offsetDays = daysFromToday(startDate)
  const farFuture = offsetDays > 14
  const inPast = offsetDays < 0

  try {
    const destPromise = fetchForecastDaily(destination.latitude, destination.longitude, signal)
    const originPromise = origin
      ? fetchForecastDaily(origin.latitude, origin.longitude, signal)
      : Promise.resolve(null)

    const [destSettled, originSettled] = await Promise.allSettled([
      destPromise,
      originPromise,
    ])

    if (destSettled.status === 'rejected') {
      throw destSettled.reason
    }

    const destDaily = destSettled.value
    const windowStart = farFuture || inPast ? 0 : offsetDays
    const windowLen = farFuture || inPast ? Math.min(days, 3) : days
    const destSummary = summarizeDailySlice(destDaily, windowStart, windowLen)

    let originMinC: number | null = null
    let originMaxC: number | null = null
    if (originSettled.status === 'fulfilled' && originSettled.value) {
      const originSlice = summarizeDailySlice(originSettled.value, windowStart, 1)
      originMinC = originSlice.minC
      originMaxC = originSlice.maxC
    }

    const isOutOfRange = farFuture || inPast || offsetDays + days > destDaily.time.length
    const fallbackNote = farFuture
      ? 'Dates >14 days away — using current weather; override climate below if needed'
      : inPast
        ? 'Start date is in the past — using current weather; override climate below if needed'
        : offsetDays + days > destDaily.time.length
          ? 'Trip extends past 16-day forecast — partial window used; override climate if needed'
          : undefined

    return {
      originMinC,
      originMaxC,
      destMinC: destSummary.minC,
      destMaxC: destSummary.maxC,
      destRainProb: destSummary.rainProb,
      conditionSummary: destSummary.summary,
      isManualOrFallback: isOutOfRange,
      fallbackNote,
    }
  } catch (err) {
    if (signal?.aborted) throw err
    const manual = buildManualWeather(fallbackClimate)
    return {
      ...manual,
      fallbackNote:
        'Live forecast unavailable (offline or blocked) — using fallback climate; override below if needed',
    }
  }
}
