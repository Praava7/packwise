import { ImagePlus, Loader2, Trash2, X } from 'lucide-react'
import { useRef, useState, type ChangeEvent } from 'react'
import { generateGarmentPlaceholderSvg } from '../data/demoCloset'
import {
  CATEGORY_OPTIONS,
  COLOR_PALETTE,
  createGarmentId,
  type Garment,
} from '../db/wardrobeDb'
import { compressImageFile } from '../utils/imageCompress'
import { GarmentTagForm, type GarmentTagValues } from './GarmentTagForm'

interface QueueItem {
  key: string
  fileName: string
  imageData: string
}

interface AddGarmentModalProps {
  isDemo: boolean
  onClose: () => void
  onSave: (garment: Garment) => Promise<void>
}

const DEFAULT_TAGS: GarmentTagValues = {
  name: '',
  category: 'top',
  primaryColor: 'black',
  warmth: 'light',
  formality: 'casual',
  rainSafe: false,
  pattern: 'solid',
  fit: 'regular',
}

function defaultGarmentName(tags: GarmentTagValues): string {
  const colorLabel =
    COLOR_PALETTE.find((c) => c.value === tags.primaryColor)?.label ?? ''
  const catLabel =
    CATEGORY_OPTIONS.find((c) => c.value === tags.category)?.label ?? 'Item'
  return colorLabel && colorLabel !== 'Other'
    ? `${colorLabel} ${catLabel}`
    : catLabel
}

export function AddGarmentModal({
  isDemo,
  onClose,
  onSave,
}: AddGarmentModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [queue, setQueue] = useState<QueueItem[]>([])
  const [tags, setTags] = useState<GarmentTagValues>(DEFAULT_TAGS)
  const [isCompressing, setIsCompressing] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const activePhoto = queue[0] ?? null
  const previewSrc =
    activePhoto?.imageData ??
    generateGarmentPlaceholderSvg(tags.category, tags.primaryColor)

  async function handleFilesSelected(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (files.length === 0) return

    setError(null)
    setIsCompressing(true)
    try {
      const processed: QueueItem[] = []
      for (const file of files) {
        const compressed = await compressImageFile(file, {
          maxWidth: 800,
          quality: 0.8,
        })
        processed.push({
          key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          fileName: file.name,
          imageData: compressed,
        })
      }
      setQueue((prev) => [...prev, ...processed])
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not process selected photo.',
      )
    } finally {
      setIsCompressing(false)
    }
  }

  function removeQueuedPhoto(key: string) {
    setQueue((prev) => prev.filter((item) => item.key !== key))
  }

  async function handleSave() {
    setError(null)
    setIsSaving(true)
    try {
      const finalName = tags.name.trim() || defaultGarmentName(tags)
      const garment: Garment = {
        id: createGarmentId(),
        name: finalName,
        category: tags.category,
        primaryColor: tags.primaryColor,
        warmth: tags.warmth,
        formality: tags.formality,
        rainSafe: tags.rainSafe,
        pattern: tags.pattern,
        fit: tags.fit,
        imageData: previewSrc,
        isClean: true,
        wearCount: 0,
        isDemo,
        createdAt: Date.now(),
      }
      await onSave(garment)

      if (queue.length > 1) {
        setQueue((prev) => prev.slice(1))
        setTags((prev) => ({ ...prev, name: '' }))
      } else {
        onClose()
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to save garment.',
      )
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-garment-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSaving) onClose()
      }}
    >
      <div className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div>
            <h2
              id="add-garment-title"
              className="text-base font-semibold text-slate-900"
            >
              Add Item
            </h2>
            {queue.length > 1 && (
              <p className="text-xs text-slate-500">
                Queue: {queue.length} photos remaining
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-full p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          <div className="flex items-center gap-4">
            <div className="relative h-28 w-28 shrink-0 overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
              <img
                src={previewSrc}
                alt={activePhoto ? activePhoto.fileName : 'Garment preview'}
                className="h-full w-full object-cover"
              />
              {isCompressing && (
                <div className="absolute inset-0 flex items-center justify-center bg-white/80">
                  <Loader2 className="h-6 w-6 animate-spin text-slate-700" />
                </div>
              )}
            </div>

            <div className="flex flex-1 flex-col gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleFilesSelected}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isCompressing}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:border-slate-400 hover:bg-slate-100 disabled:opacity-60"
              >
                <ImagePlus className="h-4 w-4" aria-hidden="true" />
                <span>
                  {isCompressing
                    ? 'Compressing...'
                    : queue.length > 0
                      ? 'Add More Photos'
                      : 'Choose Photo(s)'}
                </span>
              </button>
              <p className="text-xs leading-snug text-slate-500">
                Auto-resized to 800px WebP/JPEG on your device. Leave empty to
                use a flat-lay icon.
              </p>
            </div>
          </div>

          {queue.length > 0 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {queue.map((item, idx) => (
                <div
                  key={item.key}
                  className={`relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border-2 ${
                    idx === 0 ? 'border-slate-900' : 'border-slate-200 opacity-70'
                  }`}
                >
                  <img
                    src={item.imageData}
                    alt={item.fileName}
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => removeQueuedPhoto(item.key)}
                    aria-label={`Remove ${item.fileName}`}
                    className="absolute right-0.5 top-0.5 rounded-full bg-slate-900/75 p-0.5 text-white hover:bg-slate-900"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <GarmentTagForm
            value={tags}
            onChange={setTags}
            namePlaceholder={`Optional (defaults to "${defaultGarmentName(tags)}")`}
          />

          {error && (
            <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 ring-1 ring-rose-200">
              {error}
            </p>
          )}
        </div>

        <div className="border-t border-slate-200 bg-white px-5 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving || isCompressing}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
          >
            {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>
              {queue.length > 1
                ? `Save & Next (${queue.length - 1} left)`
                : 'Save Item'}
            </span>
          </button>
        </div>
      </div>
    </div>
  )
}
