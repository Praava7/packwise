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
