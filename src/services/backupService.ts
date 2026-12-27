import type JSZip from 'jszip'
import {
  db,
  type BoughtTripItem,
  type Essential,
  type Garment,
  type Trip,
  type WorkspaceMode,
} from '../db/wardrobeDb'
import {
  getPersonalToolsEnabled,
  getStyleProfile,
  setPersonalToolsEnabled,
  setStyleProfile,
  SETTINGS_KEYS,
  type StyleProfile,
} from '../utils/settingsStore'

export interface BackupManifest {
  schemaVersion: 1
  app: 'packwise'
  exportedAt: string
  counts: {
    garments: number
    trips: number
    essentials: number
  }
}

interface SerializedGarment extends Omit<Garment, 'imageData'> {
  imageFile: string | null
  imageMime?: string
}

interface SerializedBoughtTripItem extends Omit<BoughtTripItem, 'photoData'> {
  photoFile?: string | null
  photoMime?: string
}

interface SerializedTrip extends Omit<Trip, 'boughtOnTrip'> {
  boughtOnTrip?: SerializedBoughtTripItem[]
}

interface BackupWardrobePayload {
  garments: SerializedGarment[]
  essentials: Essential[]
  trips: SerializedTrip[]
}

/**
 * Strictly non-secret settings included in backups.
 * NEVER includes `packwise:gemini-api-key`.
 */
interface BackupSettingsPayload {
  'packwise:home-city': string | null
  'packwise:workspace-mode': WorkspaceMode | null
  styleProfile: StyleProfile
  personalToolsEnabled: boolean
}

export interface BackupPreviewSummary {
  schemaVersion: number
  exportedAt: string
  garmentCount: number
  tripCount: number
  essentialCount: number
  imageCount: number
  hasSettings: boolean
}

export interface BackupExportResult {
  blob: Blob
  filename: string
  manifest: BackupManifest
}

const MIME_TO_EXT: Record<string, string> = {
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/svg+xml': 'svg',
}

const EXT_TO_MIME: Record<string, string> = {
  webp: 'image/webp',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  svg: 'image/svg+xml',
}

function safeIdForFilename(id: string): string {
  return id.replace(/[^a-zA-Z0-9._-]/g, '_')
}

function getLocalDateStamp(date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize)
    binary += String.fromCharCode(...slice)
  }
  return btoa(binary)
}

interface EncodedImageAsset {
  ext: string
  mime: string
  data: Uint8Array
}

async function decodeGarmentImage(
  imageData: string | Blob,
): Promise<EncodedImageAsset | null> {
  if (imageData instanceof Blob) {
    const mime = imageData.type || 'image/webp'
    const ext = MIME_TO_EXT[mime] ?? 'webp'
    const buffer = await imageData.arrayBuffer()
    return { ext, mime, data: new Uint8Array(buffer) }
  }

  if (typeof imageData !== 'string' || !imageData.startsWith('data:')) {
    return null
  }

  const commaIndex = imageData.indexOf(',')
  if (commaIndex === -1) return null

  const header = imageData.slice(5, commaIndex)
  const body = imageData.slice(commaIndex + 1)
  const isBase64 = /;base64/i.test(header)
  const rawMime = header.split(';')[0].trim().toLowerCase() || 'image/webp'
  const mime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime
  const ext = MIME_TO_EXT[mime] ?? (mime.includes('svg') ? 'svg' : 'png')

  if (isBase64) {
    return { ext, mime, data: base64ToUint8Array(body) }
  }

  // Handle percent-encoded SVG data URIs (e.g. demo garments).
  if (mime === 'image/svg+xml') {
    const decodedSvg = decodeURIComponent(body)
    return { ext: 'svg', mime, data: new TextEncoder().encode(decodedSvg) }
  }

  return null
}

function reconstructImageDataUri(
  bytes: Uint8Array,
  imageFile: string,
  hintMime?: string,
): string {
  const ext = imageFile.split('.').pop()?.toLowerCase() ?? ''
  const mime = hintMime || EXT_TO_MIME[ext] || 'image/webp'
  if (mime === 'image/svg+xml') {
    const svgText = new TextDecoder().decode(bytes)
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}`
  }
  return `data:${mime};base64,${uint8ArrayToBase64(bytes)}`
}

function readLocalStorageString(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export async function buildClosetBackupZip(): Promise<BackupExportResult> {
  const { default: JSZipCtor } = await import('jszip')
  const zip = new JSZipCtor()
  const [garments, essentials, trips] = await Promise.all([
    db.garments.toArray(),
    db.essentials.toArray(),
    db.trips.toArray(),
  ])

  const imagesFolder = zip.folder('images')
  const serializedGarments: SerializedGarment[] = []

  for (const garment of garments) {
    const { imageData, ...rest } = garment
    const decoded = await decodeGarmentImage(imageData)
    if (decoded && imagesFolder) {
      const imageFile = `images/${safeIdForFilename(garment.id)}.${decoded.ext}`
      zip.file(imageFile, decoded.data)
      serializedGarments.push({
        ...rest,
        imageFile,
        imageMime: decoded.mime,
      })
    } else {
      serializedGarments.push({
        ...rest,
        imageFile: null,
      })
    }
  }

  const serializedTrips: SerializedTrip[] = []
  for (const trip of trips) {
    if (!trip.boughtOnTrip || trip.boughtOnTrip.length === 0) {
      serializedTrips.push({ ...trip })
      continue
    }
    const serializedBought: SerializedBoughtTripItem[] = []
    for (const item of trip.boughtOnTrip) {
      const { photoData, ...itemRest } = item
      if (photoData) {
        const decoded = await decodeGarmentImage(photoData)
        if (decoded && imagesFolder) {
          const photoFile = `images/bought-${safeIdForFilename(trip.id)}-${safeIdForFilename(item.id)}.${decoded.ext}`
          zip.file(photoFile, decoded.data)
          serializedBought.push({
            ...itemRest,
            photoFile,
            photoMime: decoded.mime,
          })
          continue
        }
      }
      serializedBought.push({
        ...itemRest,
        photoFile: null,
      })
    }
    serializedTrips.push({
      ...trip,
      boughtOnTrip: serializedBought,
    })
  }

  const manifest: BackupManifest = {
    schemaVersion: 1,
    app: 'packwise',
    exportedAt: new Date().toISOString(),
    counts: {
      garments: garments.length,
      trips: trips.length,
      essentials: essentials.length,
    },
  }

  const wardrobePayload: BackupWardrobePayload = {
    garments: serializedGarments,
    essentials,
    trips: serializedTrips,
  }

  const savedMode = readLocalStorageString(SETTINGS_KEYS.workspaceMode)
  const settingsPayload: BackupSettingsPayload = {
    'packwise:home-city': readLocalStorageString(SETTINGS_KEYS.homeCity),
    'packwise:workspace-mode':
      savedMode === 'demo' || savedMode === 'personal' ? savedMode : null,
    styleProfile: getStyleProfile(),
    personalToolsEnabled: getPersonalToolsEnabled(),
  }

  zip.file('manifest.json', JSON.stringify(manifest, null, 2))
  zip.file('wardrobe.json', JSON.stringify(wardrobePayload, null, 2))
  zip.file('settings.json', JSON.stringify(settingsPayload, null, 2))

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  })
  const filename = `packwise-backup-${getLocalDateStamp()}.zip`

  return { blob, filename, manifest }
}

export function triggerZipDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function exportClosetBackupZip(): Promise<BackupExportResult> {
  const result = await buildClosetBackupZip()
  triggerZipDownload(result.blob, result.filename)
  return result
}

async function parseAndValidateZip(
  file: Blob | ArrayBuffer,
): Promise<{
  zip: JSZip
  manifest: BackupManifest
  wardrobe: BackupWardrobePayload
  settings: Partial<BackupSettingsPayload> | null
  imageCount: number
}> {
  let zip: JSZip
  try {
    const { default: JSZipCtor } = await import('jszip')
    zip = await JSZipCtor.loadAsync(file)
  } catch {
    throw new Error('This file is not a valid .zip archive.')
  }

  const manifestEntry = zip.file('manifest.json')
  const wardrobeEntry = zip.file('wardrobe.json')
  if (!manifestEntry || !wardrobeEntry) {
    throw new Error('Invalid PackWise backup: missing manifest.json or wardrobe.json.')
  }

  let manifest: BackupManifest
  let wardrobe: BackupWardrobePayload
  try {
    manifest = JSON.parse(await manifestEntry.async('text')) as BackupManifest
    wardrobe = JSON.parse(await wardrobeEntry.async('text')) as BackupWardrobePayload
  } catch {
    throw new Error('Backup JSON files are corrupted or unreadable.')
  }

  if (manifest.schemaVersion !== 1) {
    throw new Error(`Unsupported backup schema version: ${String(manifest.schemaVersion)}.`)
  }

  if (
    !Array.isArray(wardrobe.garments) ||
    !Array.isArray(wardrobe.essentials) ||
    !Array.isArray(wardrobe.trips)
  ) {
    throw new Error('Invalid wardrobe.json structure: expected garments, essentials, and trips arrays.')
  }

  let settings: Partial<BackupSettingsPayload> | null = null
  const settingsEntry = zip.file('settings.json')
  if (settingsEntry) {
    try {
      settings = JSON.parse(await settingsEntry.async('text')) as Partial<BackupSettingsPayload>
    } catch {
      settings = null
    }
  }

  const imageCount = Object.keys(zip.files).filter(
    (name) => name.startsWith('images/') && !zip.files[name].dir,
  ).length

  return { zip, manifest, wardrobe, settings, imageCount }
}

/**
 * Inspects and validates a PackWise .zip backup without modifying IndexedDB or localStorage.
 */
export async function inspectBackupZip(
  file: Blob | ArrayBuffer,
): Promise<BackupPreviewSummary> {
  const { manifest, wardrobe, settings, imageCount } = await parseAndValidateZip(file)
  return {
    schemaVersion: manifest.schemaVersion,
    exportedAt: manifest.exportedAt,
    garmentCount: wardrobe.garments.length,
    tripCount: wardrobe.trips.length,
    essentialCount: wardrobe.essentials.length,
    imageCount,
    hasSettings: settings !== null,
  }
}

/**
 * Restores garments (with reconstructed image data URIs), essentials, trips atomically
 * in a Dexie transaction, plus strictly non-secret localStorage settings.
 */
export async function restoreBackupZip(
  file: Blob | ArrayBuffer,
): Promise<BackupPreviewSummary> {
  const { zip, manifest, wardrobe, settings, imageCount } = await parseAndValidateZip(file)

  const restoredGarments: Garment[] = []
  for (const item of wardrobe.garments) {
    const { imageFile, imageMime, ...rest } = item
    let imageData = ''
    if (imageFile) {
      const entry = zip.file(imageFile)
      if (entry) {
        const bytes = await entry.async('uint8array')
        imageData = reconstructImageDataUri(bytes, imageFile, imageMime)
      }
    }
    restoredGarments.push({
      ...rest,
      imageData,
    })
  }

  const restoredTrips: Trip[] = []
  for (const trip of wardrobe.trips) {
    if (!trip.boughtOnTrip || trip.boughtOnTrip.length === 0) {
      restoredTrips.push({ ...(trip as Trip) })
      continue
    }
    const restoredBought: BoughtTripItem[] = []
    for (const item of trip.boughtOnTrip) {
      const { photoFile, photoMime, ...itemRest } = item
      let photoData: string | undefined
      if (photoFile) {
        const entry = zip.file(photoFile)
        if (entry) {
          const bytes = await entry.async('uint8array')
          photoData = reconstructImageDataUri(bytes, photoFile, photoMime)
        }
      } else if (
        typeof (item as BoughtTripItem).photoData === 'string' &&
        (item as BoughtTripItem).photoData
      ) {
        photoData = (item as BoughtTripItem).photoData
      }
      restoredBought.push({
        ...itemRest,
        ...(photoData ? { photoData } : {}),
      })
    }
    restoredTrips.push({
      ...trip,
      boughtOnTrip: restoredBought,
    })
  }

  await db.transaction('rw', db.garments, db.essentials, db.trips, async () => {
    await db.garments.clear()
    await db.essentials.clear()
    await db.trips.clear()

    if (restoredGarments.length > 0) {
      await db.garments.bulkPut(restoredGarments)
    }
    if (wardrobe.essentials.length > 0) {
      await db.essentials.bulkPut(wardrobe.essentials)
    }
    if (restoredTrips.length > 0) {
      await db.trips.bulkPut(restoredTrips)
    }
  })

  if (settings) {
    try {
      if (typeof settings['packwise:home-city'] === 'string') {
        localStorage.setItem(SETTINGS_KEYS.homeCity, settings['packwise:home-city'])
      } else if (settings['packwise:home-city'] === null) {
        localStorage.removeItem(SETTINGS_KEYS.homeCity)
      }

      if (
        settings['packwise:workspace-mode'] === 'demo' ||
        settings['packwise:workspace-mode'] === 'personal'
      ) {
        localStorage.setItem(
          SETTINGS_KEYS.workspaceMode,
          settings['packwise:workspace-mode'],
        )
      }
    } catch {
      // Ignore storage access errors.
    }

    if (settings.styleProfile && typeof settings.styleProfile === 'object') {
      setStyleProfile(settings.styleProfile)
    }
    if (typeof settings.personalToolsEnabled === 'boolean') {
      setPersonalToolsEnabled(settings.personalToolsEnabled)
    }
  }

  return {
    schemaVersion: manifest.schemaVersion,
    exportedAt: manifest.exportedAt,
    garmentCount: restoredGarments.length,
    tripCount: wardrobe.trips.length,
    essentialCount: wardrobe.essentials.length,
    imageCount,
    hasSettings: settings !== null,
  }
}

export async function clearPersonalCloset(): Promise<{
  deletedGarments: number
  deletedTrips: number
}> {
  let deletedGarments = 0
  let deletedTrips = 0

  await db.transaction('rw', db.garments, db.essentials, db.trips, async () => {
    const personalGarments = await db.garments.filter((g) => !g.isDemo).toArray()
    const personalTrips = await db.trips.filter((t) => !t.isDemo).toArray()
    deletedGarments = personalGarments.length
    deletedTrips = personalTrips.length

    if (personalGarments.length > 0) {
      await db.garments.bulkDelete(personalGarments.map((g) => g.id))
    }
    if (personalTrips.length > 0) {
      await db.trips.bulkDelete(personalTrips.map((t) => t.id))
    }

    const essentials = await db.essentials.toArray()
    if (essentials.length > 0) {
      await db.essentials.bulkPut(
        essentials.map((e) => ({ ...e, ownedCount: 0, cleanCount: 0 })),
      )
    }
  })

  return { deletedGarments, deletedTrips }
}
