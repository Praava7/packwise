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
  normalizeStyleProfile,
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

const ALLOWED_IMAGE_MIMES = new Set([
  'image/webp',
  'image/jpeg',
  'image/png',
  'image/svg+xml',
])

const MAX_ZIP_FILE_BYTES = 100 * 1024 * 1024
const MAX_ZIP_ENTRIES = 1000
const MAX_SINGLE_JSON_BYTES = 10 * 1024 * 1024
const MAX_SINGLE_IMAGE_BYTES = 10 * 1024 * 1024
const MAX_TOTAL_UNCOMPRESSED_BYTES = 120 * 1024 * 1024
const MAX_HOME_CITY_LENGTH = 4096

const FORBIDDEN_SVG_TAGS = new Set([
  'script',
  'foreignobject',
  'iframe',
  'object',
  'embed',
  'link',
  'meta',
  'base',
  'audio',
  'video',
  'canvas',
])

const URL_BEARING_SVG_ATTRS = new Set([
  'href',
  'xlink:href',
  'src',
  'action',
  'formaction',
  'poster',
  'data',
])

interface SizeBudget {
  remainingBytes: number
}

interface JSZipInternalStream {
  on(event: 'data', cb: (chunk: Uint8Array) => void): JSZipInternalStream
  on(event: 'error', cb: (err: unknown) => void): JSZipInternalStream
  on(event: 'end', cb: () => void): JSZipInternalStream
  pause(): void
  resume(): void
}

interface JSZipObjectWithInternals {
  _data?: { uncompressedSize?: number }
  internalStream?: (type: 'uint8array') => JSZipInternalStream
}

function hasPathTraversal(rawPath: string): boolean {
  if (!rawPath || rawPath.includes('\0') || rawPath.includes('\\') || rawPath.startsWith('/')) {
    return true
  }
  return rawPath.split('/').some((seg) => seg === '..')
}

function normalizeSafeImagePath(rawPath: unknown): string | null {
  if (typeof rawPath !== 'string' || hasPathTraversal(rawPath)) return null
  const parts = rawPath.split('/')
  if (parts.length !== 2 || parts[0] !== 'images') return null
  const filename = parts[1]
  if (!filename || filename === '.' || filename === '..' || filename.includes('..')) {
    return null
  }
  if (!/^[a-zA-Z0-9._-]+\.(webp|jpe?g|png|svg)$/i.test(filename)) {
    return null
  }
  return `images/${filename}`
}

function normalizeAllowedImageMime(rawMime?: string, ext?: string): string | null {
  const fromExt = ext ? EXT_TO_MIME[ext.toLowerCase()] : undefined
  const candidate = (rawMime ?? '').trim().toLowerCase()
  if (candidate) {
    const normalized = candidate === 'image/jpg' ? 'image/jpeg' : candidate
    if (!ALLOWED_IMAGE_MIMES.has(normalized)) return null
    if (fromExt && fromExt !== normalized) return null
    return normalized
  }
  return fromExt && ALLOWED_IMAGE_MIMES.has(fromExt) ? fromExt : null
}

function sanitizeSvgMarkup(svgText: string): string {
  const trimmed = svgText.trim()
  if (!trimmed) return ''

  if (typeof DOMParser !== 'undefined' && typeof XMLSerializer !== 'undefined') {
    const parser = new DOMParser()
    const doc = parser.parseFromString(trimmed, 'image/svg+xml')
    if (doc.querySelector('parsererror')) return ''
    const root = doc.documentElement
    if (!root || root.localName.toLowerCase() !== 'svg') return ''

    const elements = [root, ...Array.from(root.getElementsByTagName('*'))]
    for (const el of elements) {
      if (!el.parentNode && el !== root) continue
      const tag = el.localName.toLowerCase()
      if (FORBIDDEN_SVG_TAGS.has(tag)) {
        el.remove()
        continue
      }
      for (const attr of Array.from(el.attributes)) {
        const attrName = attr.name.toLowerCase()
        const attrVal = attr.value.trim()
        if (attrName.startsWith('on')) {
          el.removeAttribute(attr.name)
          continue
        }
        if (URL_BEARING_SVG_ATTRS.has(attrName)) {
          if (!attrVal.startsWith('#')) {
            el.removeAttribute(attr.name)
          }
          continue
        }
        if (
          attrName === 'style' &&
          /(?:javascript:|vbscript:|expression\s*\(|url\s*\(\s*['"]?(?!#))/i.test(attrVal)
        ) {
          el.removeAttribute(attr.name)
        }
      }
    }

    return new XMLSerializer().serializeToString(root)
  }

  // Fallback sanitizer when DOMParser is unavailable (e.g. non-DOM runtimes).
  const stripped = trimmed
    .replace(/<script\b[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<script\b[^>]*\/?>/gi, '')
    .replace(/<foreignObject\b[\s\S]*?<\/foreignObject\s*>/gi, '')
    .replace(/\son[a-z-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s(?:xlink:)?href\s*=\s*(?:"(?!#)[^"]*"|'(?!#)[^']*')/gi, '')
  return stripped.toLowerCase().includes('<svg') ? stripped : ''
}

function readZipEntryBytes(
  entry: JSZip.JSZipObject,
  maxBytes: number,
  budget: SizeBudget,
): Promise<Uint8Array> {
  const internal = entry as unknown as JSZipObjectWithInternals
  const declaredSize = internal._data?.uncompressedSize
  if (typeof declaredSize === 'number' && Number.isFinite(declaredSize)) {
    if (declaredSize > maxBytes) {
      throw new Error(`Backup entry "${entry.name}" exceeds the allowed size limit.`)
    }
    if (declaredSize > budget.remainingBytes) {
      throw new Error('Backup exceeds maximum total uncompressed size limit.')
    }
  }

  if (typeof internal.internalStream === 'function') {
    return new Promise((resolve, reject) => {
      const chunks: Uint8Array[] = []
      let total = 0
      let settled = false
      const stream = internal.internalStream!('uint8array')

      const fail = (err: Error) => {
        if (settled) return
        settled = true
        stream.pause()
        reject(err)
      }

      stream
        .on('data', (chunk: Uint8Array) => {
          if (settled) return
          total += chunk.byteLength
          if (total > maxBytes) {
            fail(new Error(`Backup entry "${entry.name}" exceeds the allowed size limit.`))
            return
          }
          if (total > budget.remainingBytes) {
            fail(new Error('Backup exceeds maximum total uncompressed size limit.'))
            return
          }
          chunks.push(chunk)
        })
        .on('error', (err: unknown) => {
          fail(err instanceof Error ? err : new Error(`Failed to read "${entry.name}" from backup.`))
        })
        .on('end', () => {
          if (settled) return
          settled = true
          budget.remainingBytes -= total
          const merged = new Uint8Array(total)
          let offset = 0
          for (const chunk of chunks) {
            merged.set(chunk, offset)
            offset += chunk.byteLength
          }
          resolve(merged)
        })
        .resume()
    })
  }

  return entry.async('uint8array').then((bytes) => {
    if (bytes.byteLength > maxBytes) {
      throw new Error(`Backup entry "${entry.name}" exceeds the allowed size limit.`)
    }
    if (bytes.byteLength > budget.remainingBytes) {
      throw new Error('Backup exceeds maximum total uncompressed size limit.')
    }
    budget.remainingBytes -= bytes.byteLength
    return bytes
  })
}

async function readZipEntryText(
  entry: JSZip.JSZipObject,
  maxBytes: number,
  budget: SizeBudget,
): Promise<string> {
  const bytes = await readZipEntryBytes(entry, maxBytes, budget)
  return new TextDecoder().decode(bytes)
}

function sanitizeInlineImageDataUri(raw: string): string | undefined {
  const trimmed = raw.trim()
  if (!trimmed.startsWith('data:')) return undefined
  const commaIndex = trimmed.indexOf(',')
  if (commaIndex === -1) return undefined

  const header = trimmed.slice(5, commaIndex)
  const body = trimmed.slice(commaIndex + 1)
  const isBase64 = /;base64/i.test(header)
  const rawMime = header.split(';')[0].trim().toLowerCase()
  const mime = normalizeAllowedImageMime(rawMime)
  if (!mime) return undefined

  if (mime === 'image/svg+xml') {
    let svgText = ''
    try {
      svgText = isBase64
        ? new TextDecoder().decode(base64ToUint8Array(body))
        : decodeURIComponent(body)
    } catch {
      return undefined
    }
    const cleanSvg = sanitizeSvgMarkup(svgText)
    return cleanSvg
      ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(cleanSvg)}`
      : undefined
  }

  if (!isBase64 || !/^[A-Za-z0-9+/=\s]+$/.test(body)) return undefined
  return `data:${mime};base64,${body.replace(/\s+/g, '')}`
}

function sanitizeImportedSettings(
  raw: unknown,
): Partial<BackupSettingsPayload> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const record = raw as Record<string, unknown>

  // Explicit allowlist: NEVER accept geminiApiKey, packwise:gemini-api-key, or unknown keys.
  const sanitized: Partial<BackupSettingsPayload> = {}
  if (record['packwise:home-city'] === null) {
    sanitized['packwise:home-city'] = null
  } else if (
    typeof record['packwise:home-city'] === 'string' &&
    record['packwise:home-city'].length <= MAX_HOME_CITY_LENGTH
  ) {
    sanitized['packwise:home-city'] = record['packwise:home-city']
  }

  if (
    record['packwise:workspace-mode'] === 'demo' ||
    record['packwise:workspace-mode'] === 'personal' ||
    record['packwise:workspace-mode'] === null
  ) {
    sanitized['packwise:workspace-mode'] = record['packwise:workspace-mode']
  }

  if (record.styleProfile && typeof record.styleProfile === 'object' && !Array.isArray(record.styleProfile)) {
    sanitized.styleProfile = normalizeStyleProfile(record.styleProfile)
  }

  if (typeof record.personalToolsEnabled === 'boolean') {
    sanitized.personalToolsEnabled = record.personalToolsEnabled
  }

  return sanitized
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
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
    const mime = normalizeAllowedImageMime(imageData.type || 'image/webp')
    if (!mime) return null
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
  const mime = normalizeAllowedImageMime(rawMime)
  if (!mime) return null
  const ext = MIME_TO_EXT[mime] ?? (mime === 'image/svg+xml' ? 'svg' : 'png')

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
  const mime = normalizeAllowedImageMime(hintMime, ext)
  if (!mime) {
    throw new Error(`Unsupported or invalid image MIME type in backup (${imageFile}).`)
  }
  if (mime === 'image/svg+xml') {
    const svgText = sanitizeSvgMarkup(new TextDecoder().decode(bytes))
    if (!svgText) {
      throw new Error(`Invalid or unsafe SVG image in backup (${imageFile}).`)
    }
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
  budget: SizeBudget
}> {
  const inputSize = file instanceof Blob ? file.size : file.byteLength
  if (inputSize > MAX_ZIP_FILE_BYTES) {
    throw new Error('Backup .zip file exceeds the 100 MB safety limit.')
  }

  let zip: JSZip
  try {
    const { default: JSZipCtor } = await import('jszip')
    zip = await JSZipCtor.loadAsync(file)
  } catch {
    throw new Error('This file is not a valid .zip archive.')
  }

  const entryNames = Object.keys(zip.files)
  if (entryNames.length > MAX_ZIP_ENTRIES) {
    throw new Error(`Backup archive contains too many entries (max ${MAX_ZIP_ENTRIES}).`)
  }

  for (const name of entryNames) {
    const entry = zip.files[name]
    if (
      hasPathTraversal(name) ||
      (entry.unsafeOriginalName && hasPathTraversal(entry.unsafeOriginalName))
    ) {
      throw new Error('Backup archive rejected: unsafe file path detected.')
    }
  }

  const manifestEntry = zip.file('manifest.json')
  const wardrobeEntry = zip.file('wardrobe.json')
  if (!manifestEntry || manifestEntry.dir || !wardrobeEntry || wardrobeEntry.dir) {
    throw new Error('Invalid PackWise backup: missing manifest.json or wardrobe.json.')
  }

  const budget: SizeBudget = { remainingBytes: MAX_TOTAL_UNCOMPRESSED_BYTES }
  let manifest: BackupManifest
  let wardrobe: BackupWardrobePayload
  try {
    manifest = JSON.parse(
      await readZipEntryText(manifestEntry, MAX_SINGLE_JSON_BYTES, budget),
    ) as BackupManifest
    wardrobe = JSON.parse(
      await readZipEntryText(wardrobeEntry, MAX_SINGLE_JSON_BYTES, budget),
    ) as BackupWardrobePayload
  } catch (err) {
    if (err instanceof Error && err.message.includes('size limit')) {
      throw err
    }
    throw new Error('Backup JSON files are corrupted or unreadable.')
  }

  if (!isPlainRecord(manifest) || manifest.schemaVersion !== 1) {
    throw new Error(
      `Unsupported backup schema version: ${String(isPlainRecord(manifest) ? manifest.schemaVersion : 'unknown')}.`,
    )
  }

  if (manifest.app !== undefined && manifest.app !== 'packwise') {
    throw new Error('Invalid PackWise backup: unrecognized app identifier.')
  }

  if (
    !isPlainRecord(wardrobe) ||
    !Array.isArray(wardrobe.garments) ||
    !Array.isArray(wardrobe.essentials) ||
    !Array.isArray(wardrobe.trips) ||
    !wardrobe.garments.every(isPlainRecord) ||
    !wardrobe.essentials.every(isPlainRecord) ||
    !wardrobe.trips.every(isPlainRecord)
  ) {
    throw new Error('Invalid wardrobe.json structure: expected garments, essentials, and trips arrays.')
  }

  for (const item of wardrobe.garments) {
    if (item.imageFile) {
      const safePath = normalizeSafeImagePath(item.imageFile)
      if (!safePath) {
        throw new Error('Backup rejected: invalid garment image path in wardrobe.json.')
      }
      const ext = safePath.split('.').pop()?.toLowerCase() ?? ''
      if (!normalizeAllowedImageMime(item.imageMime, ext)) {
        throw new Error(`Backup rejected: unsupported image MIME type (${safePath}).`)
      }
    }
  }

  for (const trip of wardrobe.trips) {
    if (!trip.boughtOnTrip) continue
    if (!Array.isArray(trip.boughtOnTrip) || !trip.boughtOnTrip.every(isPlainRecord)) {
      throw new Error('Invalid wardrobe.json structure: expected boughtOnTrip array of objects.')
    }
    for (const item of trip.boughtOnTrip) {
      if (item.photoFile) {
        const safePath = normalizeSafeImagePath(item.photoFile)
        if (!safePath) {
          throw new Error('Backup rejected: invalid trip photo path in wardrobe.json.')
        }
        const ext = safePath.split('.').pop()?.toLowerCase() ?? ''
        if (!normalizeAllowedImageMime(item.photoMime, ext)) {
          throw new Error(`Backup rejected: unsupported image MIME type (${safePath}).`)
        }
      }
    }
  }

  let settings: Partial<BackupSettingsPayload> | null = null
  const settingsEntry = zip.file('settings.json')
  if (settingsEntry && !settingsEntry.dir) {
    try {
      const rawSettings = JSON.parse(
        await readZipEntryText(settingsEntry, MAX_SINGLE_JSON_BYTES, budget),
      )
      settings = sanitizeImportedSettings(rawSettings)
    } catch (err) {
      if (err instanceof Error && err.message.includes('size limit')) {
        throw err
      }
      settings = null
    }
  }

  const imageCount = entryNames.filter(
    (name) => !zip.files[name].dir && normalizeSafeImagePath(name) !== null,
  ).length

  return { zip, manifest, wardrobe, settings, imageCount, budget }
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
  const { zip, manifest, wardrobe, settings, imageCount, budget } = await parseAndValidateZip(file)

  const restoredGarments: Garment[] = []
  for (const item of wardrobe.garments) {
    const { imageFile, imageMime, ...rest } = item
    let imageData = ''
    if (imageFile) {
      const safePath = normalizeSafeImagePath(imageFile)
      if (!safePath) {
        throw new Error('Backup rejected: invalid garment image path in wardrobe.json.')
      }
      const entry = zip.file(safePath)
      if (entry && !entry.dir) {
        const bytes = await readZipEntryBytes(entry, MAX_SINGLE_IMAGE_BYTES, budget)
        imageData = reconstructImageDataUri(bytes, safePath, imageMime)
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
        const safePath = normalizeSafeImagePath(photoFile)
        if (!safePath) {
          throw new Error('Backup rejected: invalid trip photo path in wardrobe.json.')
        }
        const entry = zip.file(safePath)
        if (entry && !entry.dir) {
          const bytes = await readZipEntryBytes(entry, MAX_SINGLE_IMAGE_BYTES, budget)
          photoData = reconstructImageDataUri(bytes, safePath, photoMime)
        }
      } else if (
        typeof (item as BoughtTripItem).photoData === 'string' &&
        (item as BoughtTripItem).photoData
      ) {
        photoData = sanitizeInlineImageDataUri((item as BoughtTripItem).photoData!)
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
