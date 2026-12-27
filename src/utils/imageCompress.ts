import { COLOR_PALETTE, type GarmentColor } from '../db/wardrobeDb'

export interface CompressOptions {
  maxWidth?: number
  quality?: number
}

function loadImageFromFile(file: File): Promise<{ image: HTMLImageElement; cleanup: () => void }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const image = new Image()
    const cleanup = () => URL.revokeObjectURL(objectUrl)

    image.onload = () => resolve({ image, cleanup })
    image.onerror = () => {
      cleanup()
      reject(new Error(`Unable to read image file: ${file.name}`))
    }
    image.src = objectUrl
  })
}

function encodeCanvas(canvas: HTMLCanvasElement, quality: number): string {
  const webp = canvas.toDataURL('image/webp', quality)
  if (webp.startsWith('data:image/webp')) {
    return webp
  }
  return canvas.toDataURL('image/jpeg', quality)
}

/**
 * Resizes an image proportionally to at most `maxWidth` px wide (never upscaling
 * or stretching portrait/landscape ratios) and compresses it to WebP (~0.8),
 * falling back to JPEG when WebP encoding is unavailable.
 */
export async function compressImageFile(
  file: File,
  options: CompressOptions = {},
): Promise<string> {
  const maxWidth = options.maxWidth ?? 800
  const quality = options.quality ?? 0.8

  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file.')
  }

  const { image, cleanup } = await loadImageFromFile(file)
  try {
    const srcWidth = image.naturalWidth || image.width
    const srcHeight = image.naturalHeight || image.height
    if (srcWidth <= 0 || srcHeight <= 0) {
      throw new Error('Image dimensions could not be determined.')
    }

    const scale = srcWidth > maxWidth ? maxWidth / srcWidth : 1
    const targetWidth = Math.max(1, Math.round(srcWidth * scale))
    const targetHeight = Math.max(1, Math.round(srcHeight * scale))

    const canvas = document.createElement('canvas')
    canvas.width = targetWidth
    canvas.height = targetHeight

    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('Canvas 2D context is unavailable.')
    }

    // Fill with white so transparent PNGs convert cleanly when JPEG fallback is used.
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(0, 0, targetWidth, targetHeight)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(image, 0, 0, targetWidth, targetHeight)

    return encodeCanvas(canvas, quality)
  } finally {
    cleanup()
  }
}

function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const d = max - min
  const l = (max + min) / 2
  if (d === 0) return { h: 0, s: 0, l }
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h = 0
  if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6
  else if (max === gn) h = ((bn - rn) / d + 2) / 6
  else h = ((rn - gn) / d + 4) / 6
  return { h: h * 360, s, l }
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '')
  const num = Number.parseInt(clean, 16)
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255]
}

const REFERENCE_COLORS: readonly { value: GarmentColor; rgb: [number, number, number] }[] =
  COLOR_PALETTE.filter((c) => c.value !== 'other').map((c) => ({
    value: c.value,
    rgb: hexToRgb(c.hex),
  }))

/**
 * Maps an RGB triplet to the closest PackWise `GarmentColor` using perceptual
 * luminance/saturation guards before falling back to redmean color distance.
 */
export function mapRgbToGarmentColor(r: number, g: number, b: number): GarmentColor {
  const { h, s, l } = rgbToHsl(r, g, b)

  // Near-white / near-black regardless of HSL saturation inflation at extremes.
  if (l >= 0.91) return 'white'
  if (l <= 0.1) return 'black'

  // Low-saturation neutrals.
  if (l >= 0.85 && s <= 0.3) return 'white'
  if (l <= 0.16 && s <= 0.35) return 'black'
  if (s <= 0.11) {
    if (l >= 0.8) return 'white'
    if (l <= 0.22) return 'black'
    return 'grey'
  }

  // Warm muted tones: beige vs brown vs burgundy.
  if (h >= 15 && h <= 55) {
    if (l >= 0.62 && s <= 0.48) return 'beige'
    if (l < 0.48 && s >= 0.18) return 'brown'
  }

  // Olive vs green.
  if (h >= 55 && h <= 105 && l < 0.5 && s >= 0.14) return 'olive'
  if (h > 95 && h <= 165 && s >= 0.18) return l < 0.28 && h < 115 ? 'olive' : 'green'

  // Navy vs blue.
  if (h >= 195 && h <= 255 && s >= 0.18) {
    if (l <= 0.34) return 'navy'
    return 'blue'
  }

  // Burgundy / deep wine reds.
  if ((h >= 320 || h <= 15) && s >= 0.22 && l <= 0.48) return 'burgundy'

  // Fallback: perceptual redmean distance against palette hexes.
  let bestColor: GarmentColor = 'other'
  let bestDist = Number.POSITIVE_INFINITY
  for (const ref of REFERENCE_COLORS) {
    const [rr, rg, rb] = ref.rgb
    const rMean = (r + rr) / 2
    const dr = r - rr
    const dg = g - rg
    const db = b - rb
    const dist =
      (2 + rMean / 256) * dr * dr +
      4 * dg * dg +
      (2 + (255 - rMean) / 256) * db * db
    if (dist < bestDist) {
      bestDist = dist
      bestColor = ref.value
    }
  }
  return bestColor
}

function medianByte(values: number[]): number {
  if (values.length === 0) return 128
  values.sort((a, b) => a - b)
  const mid = Math.floor(values.length / 2)
  return values.length % 2 === 0
    ? Math.round((values[mid - 1] + values[mid]) / 2)
    : values[mid]
}

function loadImageFromDataUrl(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Unable to inspect image for color detection.'))
    image.src = dataUrl
  })
}

/**
 * Offline dominant garment color detector (₹0, zero API calls).
 * Samples the center 50% of the image, skipping transparent and pure-white
 * background pixels where non-white garment pixels are present.
 */
export async function detectDominantGarmentColor(dataUrl: string): Promise<GarmentColor> {
  const image = await loadImageFromDataUrl(dataUrl)
  const srcW = image.naturalWidth || image.width
  const srcH = image.naturalHeight || image.height
  if (srcW <= 0 || srcH <= 0) return 'other'

  const maxSide = 128
  const scale = Math.min(1, maxSide / Math.max(srcW, srcH))
  const w = Math.max(4, Math.round(srcW * scale))
  const h = Math.max(4, Math.round(srcH * scale))

  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return 'other'

  ctx.drawImage(image, 0, 0, w, h)

  const x0 = Math.floor(w * 0.25)
  const y0 = Math.floor(h * 0.25)
  const cw = Math.max(1, Math.floor(w * 0.5))
  const ch = Math.max(1, Math.floor(h * 0.5))
  const { data } = ctx.getImageData(x0, y0, cw, ch)

  const allOpaque: [number, number, number][] = []
  const nonWhiteR: number[] = []
  const nonWhiteG: number[] = []
  const nonWhiteB: number[] = []

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    const a = data[i + 3]
    if (a < 128) continue
    allOpaque.push([r, g, b])
    const isNearWhiteBg = r >= 238 && g >= 238 && b >= 238
    if (!isNearWhiteBg) {
      nonWhiteR.push(r)
      nonWhiteG.push(g)
      nonWhiteB.push(b)
    }
  }

  if (allOpaque.length === 0) return 'white'

  // If fewer than 12% of opaque center pixels are non-white, it's likely a white garment.
  if (nonWhiteR.length < Math.max(4, allOpaque.length * 0.12)) {
    return 'white'
  }

  const rMed = medianByte(nonWhiteR)
  const gMed = medianByte(nonWhiteG)
  const bMed = medianByte(nonWhiteB)
  return mapRgbToGarmentColor(rMed, gMed, bMed)
}
