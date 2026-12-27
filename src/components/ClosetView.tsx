import {
  Droplets,
  Minus,
  Plus,
  RotateCcw,
  Shirt,
  ShoppingBag,
  Sparkles,
  User,
} from 'lucide-react'
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { DEMO_ITEM_COUNT, seedDemoCloset } from '../data/demoCloset'
import {
  adjustEssentialCount,
  CATEGORY_OPTIONS,
  COLOR_PALETTE,
  deleteGarment,
  ensureEssentials,
  FORMALITY_OPTIONS,
  getGarmentImageSrc,
  getGarmentsByMode,
  hasDemoSeeded,
  saveGarment,
  updateGarment,
  type Essential,
  type EssentialId,
  type Garment,
  type GarmentCategory,
  type WorkspaceMode,
} from '../db/wardrobeDb'
import { AddGarmentModal } from './AddGarmentModal'
import { GarmentDetailModal } from './GarmentDetailModal'
import { WarmthIcon } from './GarmentTagForm'

const WardrobeInsightsModal = lazy(() =>
  import('./WardrobeInsightsModal').then((m) => ({
    default: m.WardrobeInsightsModal,
  })),
)

type CategoryFilter = 'all' | GarmentCategory

const COLOR_MAP = Object.fromEntries(
  COLOR_PALETTE.map((c) => [c.value, c]),
) as Record<string, (typeof COLOR_PALETTE)[number]>

const FORMALITY_SHORT_MAP = Object.fromEntries(
  FORMALITY_OPTIONS.map((f) => [f.value, f.shortLabel]),
) as Record<string, string>

interface ClosetViewProps {
  mode: WorkspaceMode
  onSwitchMode: (mode: WorkspaceMode) => void
  onOpenSettings: () => void
}

export function ClosetView({
  mode,
  onSwitchMode,
  onOpenSettings,
}: ClosetViewProps) {
  const isDemo = mode === 'demo'
  const [garments, setGarments] = useState<Garment[]>([])
  const [essentials, setEssentials] = useState<Essential[]>([])
  const [filter, setFilter] = useState<CategoryFilter>('all')
  const [loading, setLoading] = useState(true)
  const [isSeeding, setIsSeeding] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const [selectedGarment, setSelectedGarment] = useState<Garment | null>(null)
  const [insightsOpen, setInsightsOpen] = useState(false)

  useEffect(() => {
    let cancelled = false
    async function load() {
      let rows = await getGarmentsByMode(isDemo)
      if (isDemo && rows.length === 0 && !hasDemoSeeded()) {
        await seedDemoCloset()
        rows = await getGarmentsByMode(true)
      }
      const basicRows = await ensureEssentials()
      if (!cancelled) {
        setGarments(rows)
        setEssentials(basicRows)
        setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [isDemo])

  const countsByCategory = useMemo(() => {
    const counts: Record<CategoryFilter, number> = {
      all: garments.length,
      top: 0,
      bottom: 0,
      outerwear: 0,
      footwear: 0,
      accessory: 0,
    }
    for (const g of garments) {
      counts[g.category] += 1
    }
    return counts
  }, [garments])

  const visibleGarments = useMemo(
    () =>
      filter === 'all'
        ? garments
        : garments.filter((g) => g.category === filter),
    [garments, filter],
  )

  async function handleTryDemo() {
    setIsSeeding(true)
    try {
      const existingDemo = await getGarmentsByMode(true)
      if (existingDemo.length === 0) {
        await seedDemoCloset()
      }
      if (isDemo) {
        const refreshed = await getGarmentsByMode(true)
        setGarments(refreshed)
      } else {
        onSwitchMode('demo')
      }
    } finally {
      setIsSeeding(false)
    }
  }

  async function handleResetDemo() {
    setIsSeeding(true)
    try {
      await seedDemoCloset()
      const refreshed = await getGarmentsByMode(true)
      setGarments(refreshed)
    } finally {
      setIsSeeding(false)
    }
  }

  async function handleSaveNew(garment: Garment) {
    await saveGarment(garment)
    const rows = await getGarmentsByMode(isDemo)
    setGarments(rows)
  }

  async function handleUpdate(
    id: string,
    changes: Partial<Omit<Garment, 'id'>>,
  ) {
    await updateGarment(id, changes)
    const rows = await getGarmentsByMode(isDemo)
    setGarments(rows)
  }

  async function handleDelete(id: string) {
    await deleteGarment(id)
    const rows = await getGarmentsByMode(isDemo)
    setGarments(rows)
  }

  async function handleAdjustEssential(id: EssentialId, delta: number) {
    const updated = await adjustEssentialCount(id, delta)
    setEssentials((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item)),
    )
  }

  return (
    <div className="relative flex flex-1 flex-col">
      <div className="flex-1 space-y-4 px-4 pb-28 pt-4 md:px-5">
        {/* Dual-mode switcher banner */}
        {isDemo ? (
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-indigo-200/80 bg-indigo-50/70 px-3.5 py-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="leading-tight">
                <p className="text-xs font-semibold text-indigo-950">
                  Demo Closet ({garments.length} items)
                </p>
                <p className="text-[11px] text-indigo-700">
                  Offline SVG travel wardrobe · safe to experiment
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              {garments.length < DEMO_ITEM_COUNT && (
                <button
                  type="button"
                  onClick={handleResetDemo}
                  disabled={isSeeding}
                  className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-indigo-700 transition-colors hover:bg-indigo-100"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  <span>Restore {DEMO_ITEM_COUNT}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onSwitchMode('personal')}
                className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-slate-800"
              >
                <User className="h-3 w-3" aria-hidden="true" />
                <span>Switch to My Private Closet</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                <User className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="leading-tight">
                <p className="text-xs font-semibold text-slate-900">
                  My Private Closet ({garments.length})
                </p>
                <p className="text-[11px] text-slate-500">
                  Stored 100% locally on this device
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleTryDemo}
              disabled={isSeeding}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-800 transition-colors hover:bg-slate-100"
            >
              <Sparkles className="h-3 w-3 text-indigo-600" aria-hidden="true" />
              <span>Try Demo Closet ({DEMO_ITEM_COUNT} items)</span>
            </button>
          </div>
        )}

        {/* What to Buy / Insights shortcut */}
        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={() => setInsightsOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50/70 px-3.5 py-1.5 text-xs font-semibold text-indigo-700 transition-colors hover:bg-indigo-100"
          >
            <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
            <span>What to Buy / Insights</span>
          </button>
        </div>

        {/* Innerwear & Basics Counters */}
        <section
          aria-label="Innerwear and basics counters"
          className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
        >
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Innerwear &amp; Basics
            </h2>
            <span className="text-[11px] text-slate-400">Quantity only</span>
          </div>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            {essentials.map((item) => (
              <div
                key={item.id}
                className="flex min-w-0 flex-col gap-1.5 rounded-xl bg-slate-50 px-2.5 py-2"
              >
                <p className="text-xs font-medium leading-tight text-slate-800">
                  {item.label}
                </p>
                <div className="flex items-center justify-between gap-1.5">
                  <p className="whitespace-nowrap text-[11px] tabular-nums text-slate-500">
                    {item.cleanCount}/{item.ownedCount} clean
                  </p>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleAdjustEssential(item.id, -1)}
                      disabled={item.ownedCount <= 0}
                      aria-label={`Decrease ${item.label}`}
                      className="flex h-6 w-6 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-40"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAdjustEssential(item.id, 1)}
                      aria-label={`Increase ${item.label}`}
                      className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-white transition-colors hover:bg-slate-800"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Category Filter Pills */}
        <div
          role="tablist"
          aria-label="Filter garments by category"
          className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-0.5 md:mx-0 md:px-0"
        >
          {(
            [
              { value: 'all', label: 'All' },
              ...CATEGORY_OPTIONS.map((c) => ({
                value: c.value,
                label: c.shortLabel,
              })),
            ] as const
          ).map((pill) => {
            const active = filter === pill.value
            return (
              <button
                key={pill.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(pill.value)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80'
                }`}
              >
                <span>{pill.label}</span>
                <span
                  className={`tabular-nums text-[10px] ${
                    active ? 'text-slate-300' : 'text-slate-400'
                  }`}
                >
                  {countsByCategory[pill.value]}
                </span>
              </button>
            )
          })}
        </div>

        {/* Garment Grid or Empty State */}
        {loading ? (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white"
              >
                <div className="aspect-square animate-pulse bg-slate-100" />
                <div className="space-y-2 p-2.5">
                  <div className="h-3.5 w-3/4 animate-pulse rounded bg-slate-100" />
                  <div className="h-3 w-1/2 animate-pulse rounded bg-slate-100" />
                </div>
              </div>
            ))}
          </div>
        ) : garments.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-300 bg-slate-50/60 px-6 py-12 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-slate-600 shadow-sm ring-1 ring-slate-200">
              <Shirt className="h-6 w-6" aria-hidden="true" />
            </div>
            <h3 className="text-base font-semibold text-slate-900">
              {isDemo ? 'Demo closet is empty' : 'Add your first item'}
            </h3>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-500">
              {isDemo
                ? 'Restore the 20 bundled travel garments anytime.'
                : 'Snap or pick photos from your gallery. Everything compresses and stays private on this device.'}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setAddOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add your first item</span>
              </button>
              <button
                type="button"
                onClick={handleTryDemo}
                disabled={isSeeding}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100"
              >
                <Sparkles className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                <span>{isDemo ? `Restore ${DEMO_ITEM_COUNT} Demo Items` : 'Or try Demo Closet'}</span>
              </button>
            </div>
          </div>
        ) : visibleGarments.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-10 text-center">
            <p className="text-sm font-medium text-slate-700">
              No items in this category yet.
            </p>
            <button
              type="button"
              onClick={() => setFilter('all')}
              className="mt-2 text-xs font-semibold text-slate-900 underline underline-offset-2"
            >
              Show all items
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {visibleGarments.map((item) => {
              const colorMeta = COLOR_MAP[item.primaryColor]
              const imgSrc = getGarmentImageSrc(item.imageData)
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedGarment(item)}
                  className="group overflow-hidden rounded-2xl border border-slate-200/90 bg-white text-left shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all hover:border-slate-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
                >
                  <div className="relative aspect-square w-full overflow-hidden bg-slate-100">
                    <img
                      src={imgSrc}
                      alt={item.name}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                    />
                    {item.rainSafe && (
                      <span
                        title="Rain-safe"
                        aria-label="Rain-safe"
                        className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-white/90 text-sky-600 shadow-sm backdrop-blur"
                      >
                        <Droplets className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    )}
                    {!item.isClean && (
                      <span className="absolute left-2 top-2 rounded-full bg-amber-100/95 px-2 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-amber-200">
                        Laundry
                      </span>
                    )}
                  </div>
                  <div className="space-y-1.5 p-2.5">
                    <p className="truncate text-[13px] font-semibold leading-tight text-slate-900">
                      {item.name}
                    </p>
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5">
                        <span
                          title={colorMeta?.label ?? item.primaryColor}
                          aria-label={`Color ${colorMeta?.label ?? item.primaryColor}`}
                          className="h-2.5 w-2.5 rounded-full"
                          style={{
                            backgroundColor: colorMeta?.hex ?? '#94A3B8',
                            border: `1px solid ${colorMeta?.borderHex ?? 'rgba(15,23,42,0.18)'}`,
                          }}
                        />
                        <span
                          title={`Warmth: ${item.warmth}`}
                          aria-label={`Warmth ${item.warmth}`}
                          className="inline-flex items-center"
                        >
                          <WarmthIcon warmth={item.warmth} className="h-3.5 w-3.5" />
                        </span>
                      </div>
                      <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                        {FORMALITY_SHORT_MAP[item.formality] ?? item.formality}
                      </span>
                    </div>
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </div>

      {/* Floating Add Item Button anchored cleanly above bottom nav */}
      <div className="pointer-events-none sticky bottom-[4.75rem] z-20 flex justify-end px-4 pb-3">
        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-slate-900/20 transition-transform hover:bg-slate-800 active:scale-95"
        >
          <Plus className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
          <span>Add Item</span>
        </button>
      </div>

      {addOpen && (
        <AddGarmentModal
          isDemo={isDemo}
          onClose={() => setAddOpen(false)}
          onSave={handleSaveNew}
          onOpenSettings={onOpenSettings}
        />
      )}

      {selectedGarment && (
        <GarmentDetailModal
          key={selectedGarment.id}
          garment={selectedGarment}
          onClose={() => setSelectedGarment(null)}
          onUpdate={handleUpdate}
          onDelete={handleDelete}
        />
      )}

      {insightsOpen && (
        <Suspense fallback={null}>
          <WardrobeInsightsModal
            mode={mode}
            onClose={() => setInsightsOpen(false)}
            onOpenSettings={onOpenSettings}
          />
        </Suspense>
      )}
    </div>
  )
}
