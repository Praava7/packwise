import { Check, Loader2, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import {
  getGarmentFit,
  getGarmentImageSrc,
  getGarmentPattern,
  type Garment,
} from '../db/wardrobeDb'
import { GarmentTagForm, type GarmentTagValues } from './GarmentTagForm'

interface GarmentDetailModalProps {
  garment: Garment
  onClose: () => void
  onUpdate: (id: string, changes: Partial<Omit<Garment, 'id'>>) => Promise<void>
  onDelete: (id: string) => Promise<void>
}

export function GarmentDetailModal({
  garment,
  onClose,
  onUpdate,
  onDelete,
}: GarmentDetailModalProps) {
  const [tags, setTags] = useState<GarmentTagValues>(() => ({
    name: garment.name,
    category: garment.category,
    primaryColor: garment.primaryColor,
    warmth: garment.warmth,
    formality: garment.formality,
    rainSafe: garment.rainSafe,
    pattern: getGarmentPattern(garment),
    fit: getGarmentFit(garment),
  }))
  const [isClean, setIsClean] = useState(garment.isClean)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const imageSrc = getGarmentImageSrc(garment.imageData)

  async function handleSave() {
    setIsSaving(true)
    setError(null)
    try {
      await onUpdate(garment.id, {
        name: tags.name.trim() || garment.name,
        category: tags.category,
        primaryColor: tags.primaryColor,
        warmth: tags.warmth,
        formality: tags.formality,
        rainSafe: tags.rainSafe,
        pattern: tags.pattern,
        fit: tags.fit,
        isClean,
      })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update item.')
    } finally {
      setIsSaving(false)
    }
  }

  async function handleDelete() {
    setIsSaving(true)
    setError(null)
    try {
      await onDelete(garment.id)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete item.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="garment-detail-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSaving) onClose()
      }}
    >
      <div className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="min-w-0">
            <h2
              id="garment-detail-title"
              className="truncate text-base font-semibold text-slate-900"
            >
              {garment.name}
            </h2>
            <p className="text-xs text-slate-500">
              Worn {garment.wearCount} {garment.wearCount === 1 ? 'time' : 'times'}
              {garment.isDemo ? ' · Demo item' : ''}
            </p>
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
          <div className="mx-auto aspect-square w-full max-w-[240px] overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
            <img
              src={imageSrc}
              alt={garment.name}
              className="h-full w-full object-cover"
            />
          </div>

          <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Laundry Status
            </span>
            <button
              type="button"
              onClick={() => setIsClean((prev) => !prev)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                isClean
                  ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                  : 'bg-amber-50 text-amber-700 ring-1 ring-amber-200'
              }`}
            >
              {isClean ? 'Clean' : 'In Laundry'}
            </button>
          </div>

          <GarmentTagForm
            value={tags}
            onChange={setTags}
            namePlaceholder="Garment name"
          />

          {error && (
            <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 ring-1 ring-rose-200">
              {error}
            </p>
          )}
        </div>

        <div className="space-y-2 border-t border-slate-200 bg-white px-5 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))]">
          {confirmDelete ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                disabled={isSaving}
                className="flex-1 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={isSaving}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {isSaving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
                <span>Confirm Delete</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                disabled={isSaving}
                aria-label="Delete item"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-rose-600 transition-colors hover:border-rose-200 hover:bg-rose-50"
              >
                <Trash2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
              >
                {isSaving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4" />
                )}
                <span>Save Changes</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
