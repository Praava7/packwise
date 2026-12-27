import Dexie, { type EntityTable } from 'dexie'

export type GarmentCategory =
  | 'top'
  | 'bottom'
  | 'outerwear'
  | 'footwear'
  | 'accessory'

export type GarmentColor =
  | 'white'
  | 'black'
  | 'grey'
  | 'navy'
  | 'beige'
  | 'olive'
  | 'blue'
  | 'brown'
  | 'burgundy'
  | 'green'
  | 'other'

export type GarmentWarmth = 'light' | 'medium' | 'heavy'

export type GarmentFormality = 'casual' | 'smart_casual' | 'formal' | 'active'

export type GarmentPattern = 'solid' | 'striped' | 'checked' | 'printed'

export type GarmentFit = 'slim' | 'regular' | 'relaxed' | 'tailored'

export type EssentialId =
  | 'boxers'
  | 'socks'
  | 'undershirts'
  | 'handkerchiefs'

export type WorkspaceMode = 'demo' | 'personal'

export type TripStatus =
  | 'planned'
  | 'packing'
  | 'traveling'
  | 'returning'
  | 'completed'

export interface WeatherSnapshot {
  originMinC: number | null
  originMaxC: number | null
  destMinC: number
  destMaxC: number
  destRainProb: number
  conditionSummary: string
  isManualOrFallback: boolean
  fallbackNote?: string
}

export interface PackedGarment {
  garmentId: string
  roleReason: string
  outboundPacked: boolean
  wearingInTransit: boolean
  wearingHome?: boolean
  returnChecked: boolean
}

export interface PackedEssential {
  essentialId: EssentialId
  label: string
  requiredQty: number
  outboundPacked: boolean
  returnChecked: boolean
}

export interface TravelNonClothingItem {
  id: string
  label: string
  outboundPacked: boolean
  returnChecked: boolean
}

export interface SuggestedOutfit {
  day: number
  occasion: string
  garmentIds: string[]
  colorNote: string
}

export interface BoughtTripItem {
  id: string
  name: string
  photoData?: string
  isClothing: boolean
  returnChecked: boolean
  addedToCloset?: boolean
  createdAt: number
}

export interface Trip {
  id: string
  name: string
  originCity: string
  destinationCity: string
  startDate: string
  days: number
  fancyNights: number
  hasActiveOutdoor: boolean
  isDemo: boolean
  status: TripStatus
  createdAt: number
  weatherSnapshot: WeatherSnapshot
  packedGarments: PackedGarment[]
  packedEssentials: PackedEssential[]
  travelNonClothing: TravelNonClothingItem[]
  suggestedOutfits: SuggestedOutfit[]
  boughtOnTrip?: BoughtTripItem[]
}

export interface Garment {
  id: string
  name: string
  category: GarmentCategory
  primaryColor: GarmentColor
  warmth: GarmentWarmth
  formality: GarmentFormality
  rainSafe: boolean
  pattern?: GarmentPattern
  fit?: GarmentFit
  imageData: string | Blob
  isClean: boolean
  wearCount: number
  isDemo: boolean
  createdAt: number
}

export interface Essential {
  id: EssentialId
  label: string
  ownedCount: number
  cleanCount: number
}

export const CATEGORY_OPTIONS: readonly { value: GarmentCategory; label: string; shortLabel: string }[] = [
  { value: 'top', label: 'Top', shortLabel: 'Tops' },
  { value: 'bottom', label: 'Bottom', shortLabel: 'Bottoms' },
  { value: 'outerwear', label: 'Outerwear', shortLabel: 'Outerwear' },
  { value: 'footwear', label: 'Footwear', shortLabel: 'Footwear' },
  { value: 'accessory', label: 'Accessory', shortLabel: 'Accessories' },
]

export const COLOR_PALETTE: readonly {
  value: GarmentColor
  label: string
  hex: string
  borderHex?: string
}[] = [
  { value: 'white', label: 'White', hex: '#F8FAFC', borderHex: '#CBD5E1' },
  { value: 'black', label: 'Black', hex: '#1E293B' },
  { value: 'grey', label: 'Grey', hex: '#64748B' },
  { value: 'navy', label: 'Navy', hex: '#1E3A5F' },
  { value: 'beige', label: 'Beige', hex: '#D6C4A5' },
  { value: 'olive', label: 'Olive', hex: '#556B2F' },
  { value: 'blue', label: 'Blue', hex: '#3B82F6' },
  { value: 'brown', label: 'Brown', hex: '#7C4A2D' },
  { value: 'burgundy', label: 'Burgundy', hex: '#7F1D3A' },
  { value: 'green', label: 'Green', hex: '#15803D' },
  { value: 'other', label: 'Other', hex: '#94A3B8' },
]

export const WARMTH_OPTIONS: readonly { value: GarmentWarmth; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'medium', label: 'Medium' },
  { value: 'heavy', label: 'Heavy' },
]

export const FORMALITY_OPTIONS: readonly {
  value: GarmentFormality
  label: string
  shortLabel: string
}[] = [
  { value: 'casual', label: 'Casual', shortLabel: 'Casual' },
  { value: 'smart_casual', label: 'Smart Casual', shortLabel: 'Smart' },
  { value: 'formal', label: 'Formal', shortLabel: 'Formal' },
  { value: 'active', label: 'Active', shortLabel: 'Active' },
]

export const PATTERN_OPTIONS: readonly {
  value: GarmentPattern
  label: string
}[] = [
  { value: 'solid', label: 'Solid' },
  { value: 'striped', label: 'Striped' },
  { value: 'checked', label: 'Checked' },
  { value: 'printed', label: 'Printed' },
]

export const FIT_OPTIONS: readonly {
  value: GarmentFit
  label: string
}[] = [
  { value: 'slim', label: 'Slim' },
  { value: 'regular', label: 'Regular' },
  { value: 'relaxed', label: 'Relaxed' },
  { value: 'tailored', label: 'Tailored' },
]

export function getGarmentPattern(garment: Pick<Garment, 'pattern'>): GarmentPattern {
  return garment.pattern === 'striped' ||
    garment.pattern === 'checked' ||
    garment.pattern === 'printed' ||
    garment.pattern === 'solid'
    ? garment.pattern
    : 'solid'
}

export function getGarmentFit(garment: Pick<Garment, 'fit'>): GarmentFit {
  return garment.fit === 'slim' ||
    garment.fit === 'regular' ||
    garment.fit === 'relaxed' ||
    garment.fit === 'tailored'
    ? garment.fit
    : 'regular'
}

export const DEFAULT_ESSENTIALS: readonly Essential[] = [
  { id: 'boxers', label: 'Boxers', ownedCount: 0, cleanCount: 0 },
  { id: 'socks', label: 'Socks', ownedCount: 0, cleanCount: 0 },
  { id: 'undershirts', label: 'Undershirts', ownedCount: 0, cleanCount: 0 },
  { id: 'handkerchiefs', label: 'Handkerchiefs', ownedCount: 0, cleanCount: 0 },
]

export const DEFAULT_TRAVEL_NON_CLOTHING: readonly Omit<
  TravelNonClothingItem,
  'outboundPacked' | 'returnChecked'
>[] = [
  { id: 'phone-charger', label: 'Phone charger' },
  { id: 'power-bank', label: 'Power bank' },
  { id: 'adapter', label: 'Adapter' },
  { id: 'toiletries', label: 'Toiletries' },
  { id: 'medications', label: 'Medications' },
]

export const COLOR_HEX_MAP: Record<GarmentColor, string> = Object.fromEntries(
  COLOR_PALETTE.map((c) => [c.value, c.hex]),
) as Record<GarmentColor, string>

class WardrobeDatabase extends Dexie {
  garments!: EntityTable<Garment, 'id'>
  essentials!: EntityTable<Essential, 'id'>
  trips!: EntityTable<Trip, 'id'>

  constructor() {
    super('packwise-wardrobe')
    // Keep booleans out of IndexedDB index keys for cross-browser compatibility.
    this.version(1).stores({
      garments: 'id, category, primaryColor, warmth, formality, createdAt',
      essentials: 'id',
    })
    this.version(2).stores({
      garments: 'id, category, primaryColor, warmth, formality, createdAt',
      essentials: 'id',
      trips: 'id, status, startDate, createdAt',
    })
  }
}

export const db = new WardrobeDatabase()

const WORKSPACE_MODE_KEY = 'packwise:workspace-mode'
const DEMO_SEEDED_KEY = 'packwise:demo-seeded'

export function getDefaultWorkspaceMode(): WorkspaceMode {
  return import.meta.env.VITE_APP_MODE === 'personal' ? 'personal' : 'demo'
}

export function getWorkspaceMode(): WorkspaceMode {
  try {
    const saved = localStorage.getItem(WORKSPACE_MODE_KEY)
    if (saved === 'demo' || saved === 'personal') {
      return saved
    }
  } catch {
    // Ignore storage access errors (e.g. private browsing restrictions).
  }
  return getDefaultWorkspaceMode()
}

export function setWorkspaceMode(mode: WorkspaceMode): void {
  try {
    localStorage.setItem(WORKSPACE_MODE_KEY, mode)
  } catch {
    // Ignore storage access errors.
  }
}

export function hasDemoSeeded(): boolean {
  try {
    return localStorage.getItem(DEMO_SEEDED_KEY) === 'true'
  } catch {
    return false
  }
}

export function markDemoSeeded(): void {
  try {
    localStorage.setItem(DEMO_SEEDED_KEY, 'true')
  } catch {
    // Ignore storage access errors.
  }
}

export async function ensureEssentials(): Promise<Essential[]> {
  const existing = await db.essentials.toArray()
  const existingIds = new Set(existing.map((e) => e.id))
  const missing = DEFAULT_ESSENTIALS.filter((item) => !existingIds.has(item.id))

  if (missing.length > 0) {
    await db.essentials.bulkPut(missing.map((item) => ({ ...item })))
  }

  const order = new Map(DEFAULT_ESSENTIALS.map((item, idx) => [item.id, idx]))
  const all = await db.essentials.toArray()
  return all.sort((a, b) => (order.get(a.id) ?? 99) - (order.get(b.id) ?? 99))
}

export async function getGarmentsByMode(isDemo: boolean): Promise<Garment[]> {
  const rows = await db.garments.filter((g) => g.isDemo === isDemo).toArray()
  return rows.sort((a, b) => b.createdAt - a.createdAt)
}

export async function saveGarment(garment: Garment): Promise<void> {
  await db.garments.put(garment)
}

export async function updateGarment(
  id: string,
  changes: Partial<Omit<Garment, 'id'>>,
): Promise<void> {
  await db.garments.update(id, changes)
}

export async function deleteGarment(id: string): Promise<void> {
  await db.garments.delete(id)
}

export async function adjustEssentialCount(
  id: EssentialId,
  delta: number,
): Promise<Essential> {
  const current =
    (await db.essentials.get(id)) ??
    DEFAULT_ESSENTIALS.find((item) => item.id === id) ?? {
      id,
      label: id,
      ownedCount: 0,
      cleanCount: 0,
    }

  const nextOwned = Math.max(0, current.ownedCount + delta)
  const nextClean =
    delta > 0
      ? Math.min(nextOwned, current.cleanCount + delta)
      : Math.min(nextOwned, current.cleanCount)

  const updated: Essential = {
    ...current,
    ownedCount: nextOwned,
    cleanCount: nextClean,
  }
  await db.essentials.put(updated)
  return updated
}

export function createGarmentId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `g-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

export function getGarmentImageSrc(imageData: string | Blob): string {
  if (typeof imageData === 'string') return imageData
  return URL.createObjectURL(imageData)
}

export function createDefaultNonClothing(): TravelNonClothingItem[] {
  return DEFAULT_TRAVEL_NON_CLOTHING.map((item) => ({
    ...item,
    outboundPacked: false,
    returnChecked: false,
  }))
}

export function createTripId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `trip-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

export async function getTripsByMode(isDemo: boolean): Promise<Trip[]> {
  const rows = await db.trips.filter((t) => t.isDemo === isDemo).toArray()
  return rows.sort((a, b) => b.createdAt - a.createdAt)
}

export async function getTrip(id: string): Promise<Trip | undefined> {
  return db.trips.get(id)
}

export async function saveTrip(trip: Trip): Promise<void> {
  await db.trips.put(trip)
}

export async function deleteTrip(id: string): Promise<void> {
  await db.trips.delete(id)
}

export async function sendGarmentsToLaundry(ids: string[]): Promise<number> {
  if (ids.length === 0) return 0
  const uniqueIds = [...new Set(ids)]
  let updatedCount = 0
  await db.transaction('rw', db.garments, async () => {
    const existing = await db.garments.bulkGet(uniqueIds)
    const updates: Garment[] = []
    for (const g of existing) {
      if (!g) continue
      updates.push({ ...g, isClean: false, wearCount: g.wearCount + 1 })
    }
    if (updates.length > 0) {
      await db.garments.bulkPut(updates)
      updatedCount = updates.length
    }
  })
  return updatedCount
}

export async function markAllCleanInMode(isDemo: boolean): Promise<{
  garmentsReset: number
  essentialsReset: boolean
}> {
  let garmentsReset = 0
  await db.transaction('rw', db.garments, db.essentials, async () => {
    const rows = await db.garments.filter((g) => g.isDemo === isDemo && !g.isClean).toArray()
    if (rows.length > 0) {
      await db.garments.bulkPut(rows.map((g) => ({ ...g, isClean: true })))
      garmentsReset = rows.length
    }
    if (!isDemo) {
      const essentials = await db.essentials.toArray()
      const toReset = essentials.filter((e) => e.cleanCount < e.ownedCount)
      if (toReset.length > 0) {
        await db.essentials.bulkPut(
          toReset.map((e) => ({ ...e, cleanCount: e.ownedCount })),
        )
      }
    }
  })
  return { garmentsReset, essentialsReset: !isDemo }
}

export async function adjustEssentialCleanCount(
  ids: EssentialId[],
  delta: number,
): Promise<Essential[]> {
  const previous: Essential[] = []
  await db.transaction('rw', db.essentials, async () => {
    const existing = await db.essentials.bulkGet(ids)
    const nextRows: Essential[] = []
    for (const item of existing) {
      if (!item) continue
      previous.push({ ...item })
      const nextClean = Math.max(0, Math.min(item.ownedCount, item.cleanCount + delta))
      if (nextClean !== item.cleanCount) {
        nextRows.push({ ...item, cleanCount: nextClean })
      }
    }
    if (nextRows.length > 0) {
      await db.essentials.bulkPut(nextRows)
    }
  })
  return previous
}
