import { ImagePlus, Loader2, Sparkles, Trash2, X } from 'lucide-react'
import { lazy, Suspense, useRef, useState, type ChangeEvent } from 'react'
import { generateGarmentPlaceholderSvg } from '../data/demoCloset'
import {
  CATEGORY_OPTIONS,
  COLOR_PALETTE,
  createGarmentId,
  type Garment,
  type GarmentColor,
} from '../db/wardrobeDb'
import {
  AiStylistError,
  autoTagGarmentFromPhoto,
} from '../services/aiStylistService'
import {
  compressImageFile,
  detectDominantGarmentColor,
} from '../utils/imageCompress'
import { getGeminiApiKey, getGeminiModel } from '../utils/settingsStore'
import { GarmentTagForm, type GarmentTagValues } from './GarmentTagForm'

const ApiKeyGuideModal = lazy(() =>
  import('./ApiKeyGuideModal').then((m) => ({ default: m.ApiKeyGuideModal })),
)

interface QueueItem {
  key: string
  fileName: string
  imageData: string
  autoColor: GarmentColor | null
}

interface AddGarmentModalProps {
  isDemo: boolean
  onClose: () => void
  onSave: (garment: Garment) => Promise<void>
  onOpenSettings?: () => void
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
  onOpenSettings,
}: AddGarmentModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [queue, setQueue] = useState<QueueItem[]>([])
  const [tags, setTags] = useState<GarmentTagValues>(DEFAULT_TAGS)
  const [colorAutoDetected, setColorAutoDetected] = useState(false)
  const [isCompressing, setIsCompressing] = useState(false)
  const [isAutoTagging, setIsAutoTagging] = useState(false)
  const [aiNote, setAiNote] = useState<{ ok: boolean; text: string } | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [guideOpen, setGuideOpen] = useState(false)

  const savedApiKey = getGeminiApiKey()
  const hasByokKey = Boolean(savedApiKey)
  const activePhoto = queue[0] ?? null
  const previewSrc =
    activePhoto?.imageData ??
    generateGarmentPlaceholderSvg(tags.category, tags.primaryColor)

  async function handleFilesSelected(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (files.length === 0) return

    setError(null)
    setAiNote(null)
    setIsCompressing(true)
    try {
      const processed: QueueItem[] = []
      for (const file of files) {
        const compressed = await compressImageFile(file, {
          maxWidth: 800,
          quality: 0.8,
        })
        const autoColor = await detectDominantGarmentColor(compressed).catch(
          () => null,
        )
        processed.push({
          key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          fileName: file.name,
          imageData: compressed,
          autoColor,
        })
      }
      const hadEmptyQueue = queue.length === 0
      setQueue((prev) => [...prev, ...processed])
      if (hadEmptyQueue && processed[0]?.autoColor) {
        setTags((prev) => ({
          ...prev,
          primaryColor: processed[0].autoColor!,
        }))
        setColorAutoDetected(true)
      }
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
    setQueue((prev) => {
      const next = prev.filter((item) => item.key !== key)
      if (prev[0]?.key === key) {
        setAiNote(null)
        if (next[0]?.autoColor) {
          setTags((t) => ({ ...t, primaryColor: next[0].autoColor! }))
          setColorAutoDetected(true)
        } else {
          setColorAutoDetected(false)
        }
      }
      return next
    })
  }

  async function handleAutoTagWithAi() {
    if (!activePhoto || !savedApiKey) return
    setIsAutoTagging(true)
    setAiNote(null)
    setError(null)
    try {
      const tagged = await autoTagGarmentFromPhoto(
        activePhoto.imageData,
        savedApiKey,
        getGeminiModel(),
      )
      setTags((prev) => ({
        name: tagged.name || prev.name,
        category: tagged.category,
        primaryColor: tagged.primaryColor,
        warmth: tagged.warmth,
        formality: tagged.formality,
        rainSafe: tagged.rainSafe,
        pattern: tagged.pattern,
        fit: tagged.fit,
      }))
      setColorAutoDetected(false)
      setAiNote({
        ok: true,
        text: 'AI tags filled — review and adjust any chip before saving.',
      })
    } catch (err) {
      setAiNote({
        ok: false,
        text:
          err instanceof AiStylistError
            ? err.message
            : 'Could not auto-tag photo right now.',
      })
    } finally {
      setIsAutoTagging(false)
    }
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
        const nextQueue = queue.slice(1)
        setQueue(nextQueue)
        setAiNote(null)
        if (nextQueue[0]?.autoColor) {
          setTags((prev) => ({
            ...prev,
            name: '',
            primaryColor: nextQueue[0].autoColor!,
          }))
          setColorAutoDetected(true)
        } else {
          setTags((prev) => ({ ...prev, name: '' }))
          setColorAutoDetected(false)
        }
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

          {activePhoto && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              {hasByokKey ? (
                <div className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() => void handleAutoTagWithAi()}
                    disabled={isAutoTagging || isCompressing}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 transition-colors hover:bg-indigo-100 disabled:opacity-60"
                  >
                    {isAutoTagging ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        <span>Auto-Filling Tags...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Auto-Fill Tags with AI</span>
                      </>
                    )}
                  </button>
                  <p className="text-center text-[10px] leading-snug text-slate-500">
                    Optional — sends only this garment photo to your saved Gemini key
                  </p>
                </div>
              ) : (
                <div className="text-center text-[11px] leading-snug text-slate-500">
                  <span>Want 1-tap auto-tagging? </span>
                  <button
                    type="button"
                    onClick={() => setGuideOpen(true)}
                    className="font-semibold text-indigo-600 underline decoration-indigo-300 underline-offset-2 hover:text-indigo-800"
                  >
                    How to unlock free AI (2-min guide)
                  </button>
                </div>
              )}
              {aiNote && (
                <p
                  className={`mt-2 rounded-lg px-2.5 py-1.5 text-[11px] font-medium ${
                    aiNote.ok
                      ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                      : 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
                  }`}
                >
                  {aiNote.text}
                </p>
              )}
            </div>
          )}

          <GarmentTagForm
            value={tags}
            onChange={setTags}
            colorAutoDetected={colorAutoDetected}
            onColorManualChange={() => setColorAutoDetected(false)}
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

      {guideOpen && (
        <Suspense fallback={null}>
          <ApiKeyGuideModal
            onClose={() => setGuideOpen(false)}
            onGoToSettings={() => {
              setGuideOpen(false)
              onClose()
              onOpenSettings?.()
            }}
          />
        </Suspense>
      )}
    </div>
  )
}
