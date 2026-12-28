import { db } from '../db/wardrobeDb'

export type SkinUndertone = 'warm' | 'cool' | 'neutral' | 'unsure'
export type FitPreference = 'slim' | 'regular' | 'relaxed'
export type BodyShape =
  | 'balanced'
  | 'athletic_broad'
  | 'slim_lean'
  | 'broad_midsection'
  | 'unsure'
export type HeightBracket = 'under_170' | '170_180' | 'over_180' | 'unsure'
export type ContrastLevel = 'low' | 'medium' | 'high' | 'unsure'
export type SkinTone =
  | 'deep'
  | 'rich_brown'
  | 'medium_deep'
  | 'medium'
  | 'light'
  | 'fair'
  | 'unsure'
export type HairTone =
  | 'black'
  | 'dark_brown'
  | 'light_blonde'
  | 'grey_shaved'
  | 'unsure'

export interface StyleProfile {
  skinUndertone: SkinUndertone
  skinTone: SkinTone
  hairTone: HairTone
  fitPreference: FitPreference
  preferredColors: string[]
  notes: string
  bodyShape: BodyShape
  heightBracket: HeightBracket
  contrastLevel: ContrastLevel
  measurements?: string
}

const SKIN_DEPTH_MAP: Record<Exclude<SkinTone, 'unsure'>, number> = {
  deep: 1,
  rich_brown: 2,
  medium_deep: 3,
  medium: 4,
  light: 5,
  fair: 6,
}

const HAIR_DEPTH_MAP: Record<Exclude<HairTone, 'unsure'>, number> = {
  black: 1,
  dark_brown: 2,
  light_blonde: 4,
  grey_shaved: 5,
}

export function deriveContrastLevel(
  skinTone: SkinTone,
  hairTone: HairTone,
): ContrastLevel {
  if (skinTone === 'unsure' || hairTone === 'unsure') return 'unsure'
  const diff = Math.abs(SKIN_DEPTH_MAP[skinTone] - HAIR_DEPTH_MAP[hairTone])
  if (diff >= 3) return 'high'
  if (diff === 2) return 'medium'
  return 'low'
}

export const SETTINGS_KEYS = {
  personalToolsEnabled: 'packwise:personal-tools-enabled',
  styleProfile: 'packwise:style-profile',
  geminiApiKey: 'packwise:gemini-api-key',
  geminiModel: 'packwise:gemini-model',
  homeCity: 'packwise:home-city',
  workspaceMode: 'packwise:workspace-mode',
} as const

export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite'

export const GEMINI_MODEL_PRESETS: readonly { value: string; label: string; hint: string }[] = [
  { value: 'gemini-3.5-flash-lite', label: 'gemini-3.5-flash-lite', hint: 'Default · fastest & lightest' },
  { value: 'gemini-3.8-flash', label: 'gemini-3.8-flash', hint: 'Balanced reasoning' },
  { value: 'gemini-helium', label: 'gemini-helium', hint: 'Higher quality styling' },
]

export const DEFAULT_STYLE_PROFILE: StyleProfile = {
  skinUndertone: 'unsure',
  skinTone: 'unsure',
  hairTone: 'unsure',
  fitPreference: 'regular',
  preferredColors: [],
  notes: '',
  bodyShape: 'unsure',
  heightBracket: 'unsure',
  contrastLevel: 'unsure',
  measurements: '',
}

export function getDefaultPersonalToolsEnabled(): boolean {
  return import.meta.env.VITE_APP_MODE === 'personal'
}

export function getPersonalToolsEnabled(): boolean {
  try {
    const raw = localStorage.getItem(SETTINGS_KEYS.personalToolsEnabled)
    if (raw === 'true') return true
    if (raw === 'false') return false
  } catch {
    // Ignore storage access errors.
  }
  return getDefaultPersonalToolsEnabled()
}

export function setPersonalToolsEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(SETTINGS_KEYS.personalToolsEnabled, String(enabled))
  } catch {
    // Ignore storage access errors.
  }
}

export function normalizeStyleProfile(input: unknown): StyleProfile {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ...DEFAULT_STYLE_PROFILE, preferredColors: [] }
  }
  const parsed = input as Partial<StyleProfile>
  const skinUndertone: SkinUndertone =
    parsed.skinUndertone === 'warm' ||
    parsed.skinUndertone === 'cool' ||
    parsed.skinUndertone === 'neutral' ||
    parsed.skinUndertone === 'unsure'
      ? parsed.skinUndertone
      : 'unsure'
  const fitPreference: FitPreference =
    parsed.fitPreference === 'slim' ||
    parsed.fitPreference === 'regular' ||
    parsed.fitPreference === 'relaxed'
      ? parsed.fitPreference
      : 'regular'
  const preferredColors = Array.isArray(parsed.preferredColors)
    ? parsed.preferredColors.filter((c): c is string => typeof c === 'string')
    : []
  const notes = typeof parsed.notes === 'string' ? parsed.notes : ''
  const bodyShape: BodyShape =
    parsed.bodyShape === 'balanced' ||
    parsed.bodyShape === 'athletic_broad' ||
    parsed.bodyShape === 'slim_lean' ||
    parsed.bodyShape === 'broad_midsection' ||
    parsed.bodyShape === 'unsure'
      ? parsed.bodyShape
      : 'unsure'
  const heightBracket: HeightBracket =
    parsed.heightBracket === 'under_170' ||
    parsed.heightBracket === '170_180' ||
    parsed.heightBracket === 'over_180' ||
    parsed.heightBracket === 'unsure'
      ? parsed.heightBracket
      : 'unsure'
  const contrastLevel: ContrastLevel =
    parsed.contrastLevel === 'low' ||
    parsed.contrastLevel === 'medium' ||
    parsed.contrastLevel === 'high' ||
    parsed.contrastLevel === 'unsure'
      ? parsed.contrastLevel
      : 'unsure'
  const skinTone: SkinTone =
    parsed.skinTone === 'deep' ||
    parsed.skinTone === 'rich_brown' ||
    parsed.skinTone === 'medium_deep' ||
    parsed.skinTone === 'medium' ||
    parsed.skinTone === 'light' ||
    parsed.skinTone === 'fair' ||
    parsed.skinTone === 'unsure'
      ? parsed.skinTone
      : 'unsure'
  const hairTone: HairTone =
    parsed.hairTone === 'black' ||
    parsed.hairTone === 'dark_brown' ||
    parsed.hairTone === 'light_blonde' ||
    parsed.hairTone === 'grey_shaved' ||
    parsed.hairTone === 'unsure'
      ? parsed.hairTone
      : 'unsure'
  const measurements =
    typeof parsed.measurements === 'string' ? parsed.measurements : ''
  return {
    skinUndertone,
    skinTone,
    hairTone,
    fitPreference,
    preferredColors,
    notes,
    bodyShape,
    heightBracket,
    contrastLevel,
    measurements,
  }
}

export function getStyleProfile(): StyleProfile {
  try {
    const raw = localStorage.getItem(SETTINGS_KEYS.styleProfile)
    if (!raw) return { ...DEFAULT_STYLE_PROFILE, preferredColors: [] }
    return normalizeStyleProfile(JSON.parse(raw))
  } catch {
    return { ...DEFAULT_STYLE_PROFILE, preferredColors: [] }
  }
}

export function setStyleProfile(profile: StyleProfile): void {
  try {
    localStorage.setItem(
      SETTINGS_KEYS.styleProfile,
      JSON.stringify(normalizeStyleProfile(profile)),
    )
  } catch {
    // Ignore storage access errors.
  }
}

export function getGeminiApiKey(): string {
  try {
    return (localStorage.getItem(SETTINGS_KEYS.geminiApiKey) ?? '').trim()
  } catch {
    return ''
  }
}

export function setGeminiApiKey(apiKey: string): void {
  try {
    const trimmed = apiKey.trim()
    if (!trimmed) {
      localStorage.removeItem(SETTINGS_KEYS.geminiApiKey)
      return
    }
    localStorage.setItem(SETTINGS_KEYS.geminiApiKey, trimmed)
  } catch {
    // Ignore storage access errors.
  }
}

export function clearGeminiApiKey(): void {
  try {
    localStorage.removeItem(SETTINGS_KEYS.geminiApiKey)
  } catch {
    // Ignore storage access errors.
  }
}

export function getGeminiModel(): string {
  try {
    const saved = (localStorage.getItem(SETTINGS_KEYS.geminiModel) ?? '').trim()
    return saved || DEFAULT_GEMINI_MODEL
  } catch {
    return DEFAULT_GEMINI_MODEL
  }
}

export function setGeminiModel(model: string): void {
  try {
    const trimmed = model.trim() || DEFAULT_GEMINI_MODEL
    localStorage.setItem(SETTINGS_KEYS.geminiModel, trimmed)
  } catch {
    // Ignore storage access errors.
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const kb = bytes / 1024
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`
  return `${(kb / 1024).toFixed(2)} MB`
}

export interface ClosetStorageEstimate {
  bytes: number
  formatted: string
  garmentCount: number
  personalGarmentCount: number
  tripCount: number
}

export async function getClosetStorageEstimate(): Promise<ClosetStorageEstimate> {
  const [garments, trips, essentials] = await Promise.all([
    db.garments.toArray(),
    db.trips.toArray(),
    db.essentials.toArray(),
  ])

  let bytes = 0
  let personalGarmentCount = 0

  for (const g of garments) {
    if (!g.isDemo) personalGarmentCount += 1
    if (typeof g.imageData === 'string') {
      bytes += g.imageData.length
    } else if (g.imageData instanceof Blob) {
      bytes += g.imageData.size
    }
    bytes += JSON.stringify({
      id: g.id,
      name: g.name,
      category: g.category,
      primaryColor: g.primaryColor,
      warmth: g.warmth,
      formality: g.formality,
      rainSafe: g.rainSafe,
      pattern: g.pattern,
      fit: g.fit,
      isClean: g.isClean,
      wearCount: g.wearCount,
      isDemo: g.isDemo,
      createdAt: g.createdAt,
    }).length
  }

  for (const t of trips) {
    bytes += JSON.stringify(t).length
  }

  bytes += JSON.stringify(essentials).length

  return {
    bytes,
    formatted: formatBytes(bytes),
    garmentCount: garments.length,
    personalGarmentCount,
    tripCount: trips.length,
  }
}
