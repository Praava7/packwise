import {
  AlertCircle,
  Check,
  Copy,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  X,
  Loader2,
  PackageOpen,
  Settings,
} from 'lucide-react'
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import {
  getGarmentImageSrc,
  getGarmentsByMode,
  type Garment,
  type WorkspaceMode,
} from '../db/wardrobeDb'
import { analyzeWardrobeGaps, type GapPriority } from '../engine/gapAnalyzer'
import {
  AiStylistError,
  buildCopyPasteStylePrompt,
  copyTextSafely,
  getAiShoppingSuggestions,
  type AiShoppingSuggestion,
} from '../services/aiStylistService'
import {
  getGeminiApiKey,
  getGeminiModel,
  getStyleProfile,
} from '../utils/settingsStore'
const ApiKeyGuideModal = lazy(() =>
  import('./ApiKeyGuideModal').then((m) => ({ default: m.ApiKeyGuideModal })),
)

interface WardrobeInsightsModalProps {
  mode: WorkspaceMode
  onClose: () => void
  onOpenSettings: () => void
}

const PRIORITY_STYLES: Record<GapPriority, string> = {
  high: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200',
  medium: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
  low: 'bg-slate-100 text-slate-600 ring-1 ring-slate-200',
}

export function WardrobeInsightsModal({
  mode,
  onClose,
  onOpenSettings,
}: WardrobeInsightsModalProps) {
  const isDemo = mode === 'demo'
  const [garments, setGarments] = useState<Garment[]>([])
  const [loading, setLoading] = useState(true)
  const [copied, setCopied] = useState(false)

  const [aiLoading, setAiLoading] = useState(false)
  const [aiSuggestions, setAiSuggestions] = useState<AiShoppingSuggestion[] | null>(null)
  const [aiError, setAiError] = useState<string | null>(null)
  const [guideOpen, setGuideOpen] = useState(false)

  const apiKey = getGeminiApiKey()
  const model = getGeminiModel()
  const styleProfile = useMemo(() => getStyleProfile(), [])

  useEffect(() => {
    let cancelled = false
    getGarmentsByMode(isDemo)
      .then((rows) => {
        if (!cancelled) {
          setGarments(rows)
          setLoading(false)
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [isDemo])

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const insights = useMemo(() => analyzeWardrobeGaps(garments), [garments])

  async function handleCopyPrompt() {
    const prompt = buildCopyPasteStylePrompt(garments, styleProfile, mode)
    const ok = await copyTextSafely(prompt)
    if (ok) {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2500)
    }
  }

  async function handleEnhanceWithAi() {
    if (!apiKey) {
      onClose()
      onOpenSettings()
      return
    }
    setAiLoading(true)
    setAiError(null)
    try {
      const picks = await getAiShoppingSuggestions(garments, styleProfile, apiKey, model)
      setAiSuggestions(picks)
    } catch (err) {
      setAiSuggestions(null)
      setAiError(
        err instanceof AiStylistError
          ? err.message
          : 'Could not fetch AI suggestions. Showing offline rule-based gaps.',
      )
    } finally {
      setAiLoading(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wardrobe-insights-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 id="wardrobe-insights-title" className="text-base font-bold text-slate-900">
                What to Buy &amp; Insights
              </h2>
              <p className="text-[11px] text-slate-500">
                {isDemo ? 'Demo Closet' : 'My Private Closet'} · 100% offline rules engine
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close insights"
            className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {loading ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Analyzing your closet...
            </div>
          ) : (
            <>
              {/* Quick metrics */}
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl bg-slate-50 px-3 py-2.5 text-center">
                  <p className="text-lg font-bold tabular-nums text-slate-900">
                    {insights.totalItems}
                  </p>
                  <p className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
                    Items
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 px-3 py-2.5 text-center">
                  <p className="text-lg font-bold tabular-nums text-slate-900">
                    {Math.round(insights.neutralRatio * 100)}%
                  </p>
                  <p className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
                    Neutrals
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 px-3 py-2.5 text-center">
                  <p className="text-lg font-bold tabular-nums text-slate-900">
                    {insights.dustCollectors.length}
                  </p>
                  <p className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
                    0 Wears
                  </p>
                </div>
              </div>

              {/* Action bridge */}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyPrompt()}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      <span>Copied Prompt!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy Prompt for Free Chat</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void handleEnhanceWithAi()}
                  disabled={aiLoading}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-60"
                >
                  {aiLoading ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      <span>Thinking...</span>
                    </>
                  ) : apiKey ? (
                    <>
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Enhance with AI Stylist</span>
                    </>
                  ) : (
                    <>
                      <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Add AI Key in Settings</span>
                    </>
                  )}
                </button>
              </div>

              {!apiKey && (
                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => setGuideOpen(true)}
                    className="text-[11px] font-semibold text-indigo-600 underline decoration-indigo-300 underline-offset-2 hover:text-indigo-800"
                  >
                    How to unlock free AI (2-min guide)
                  </button>
                </div>
              )}

              {aiError && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                  <span>{aiError}</span>
                </div>
              )}

              {/* AI-enhanced suggestions (if run) */}
              {aiSuggestions && (
                <section aria-label="AI stylist recommendations" className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-indigo-700">
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>AI Stylist Picks ({model})</span>
                    </h3>
                    <span className="text-[10px] text-slate-400">Text tags only</span>
                  </div>
                  {aiSuggestions.map((pick, idx) => (
                    <div
                      key={`${pick.title}-${idx}`}
                      className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-3.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-900">{pick.title}</p>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${PRIORITY_STYLES[pick.priority]}`}
                        >
                          {pick.priority}
                        </span>
                      </div>
                      <p className="mt-1 text-xs font-medium text-indigo-800">
                        Buy: {pick.suggestedItem}{' '}
                        <span className="font-normal text-slate-500">({pick.category})</span>
                      </p>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                        {pick.reason}
                      </p>
                      <p className="mt-1.5 rounded-lg bg-white/80 px-2.5 py-1.5 text-[11px] font-medium text-indigo-900">
                        Multiplies combos: {pick.comboImpact}
                      </p>
                    </div>
                  ))}
                </section>
              )}

              {/* Rule-based What to Buy gaps */}
              <section aria-label="Rule-based wardrobe gaps" className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    What to Buy (Rules Engine · ₹0)
                  </h3>
                  <span className="text-[11px] text-slate-400">
                    {insights.gaps.length} found
                  </span>
                </div>
                {insights.gaps.length === 0 ? (
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 text-xs text-emerald-900">
                    Well-balanced capsule! No major weather, formality, or color gaps detected.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {insights.gaps.map((gap) => (
                      <div
                        key={gap.id}
                        className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-semibold text-slate-900">{gap.title}</p>
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${PRIORITY_STYLES[gap.priority]}`}
                          >
                            {gap.priority}
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">
                          {gap.reason}
                        </p>
                        <div className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-2.5 py-2 text-[11px]">
                          <span className="font-semibold text-slate-800">
                            Suggested: {gap.suggestedItem}
                          </span>
                          <span className="shrink-0 capitalize text-slate-500">
                            {gap.category}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Most-Worn Staples */}
              {insights.topStaples.length > 0 && (
                <section aria-label="Most worn staples" className="space-y-2">
                  <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                    <TrendingUp className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    <span>Most-Worn Staples</span>
                  </h3>
                  <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
                    {insights.topStaples.map((g) => (
                      <div key={g.id} className="flex items-center justify-between gap-3 px-3 py-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <img
                            src={getGarmentImageSrc(g.imageData)}
                            alt={g.name}
                            className="h-9 w-9 shrink-0 rounded-lg border border-slate-200 bg-slate-100 object-cover"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-slate-900">
                              {g.name}
                            </p>
                            <p className="text-[10px] capitalize text-slate-500">
                              {g.category} · {g.primaryColor}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-emerald-700">
                          {g.wearCount} {g.wearCount === 1 ? 'wear' : 'wears'}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Dust Collectors */}
              <section aria-label="Dust collectors" className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                    <PackageOpen className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                    <span>Dust Collectors (0 Wears)</span>
                  </h3>
                  <span className="text-[11px] tabular-nums text-slate-400">
                    {insights.dustCollectors.length} item
                    {insights.dustCollectors.length === 1 ? '' : 's'}
                  </span>
                </div>
                {insights.dustCollectors.length === 0 ? (
                  <p className="rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-600">
                    Every piece in this closet has been worn at least once.
                  </p>
                ) : (
                  <div className="max-h-56 divide-y divide-slate-100 overflow-y-auto rounded-2xl border border-slate-200 bg-white">
                    {insights.dustCollectors.map((g) => (
                      <div key={g.id} className="flex items-center justify-between gap-3 px-3 py-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <img
                            src={getGarmentImageSrc(g.imageData)}
                            alt={g.name}
                            className="h-9 w-9 shrink-0 rounded-lg border border-slate-200 bg-slate-100 object-cover"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-slate-900">
                              {g.name}
                            </p>
                            <p className="text-[10px] capitalize text-slate-500">
                              {g.category} · {g.primaryColor} · {g.formality.replace('_', ' ')}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                          0 wears
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>

      {guideOpen && (
        <Suspense fallback={null}>
          <ApiKeyGuideModal
            onClose={() => setGuideOpen(false)}
            onGoToSettings={() => {
              setGuideOpen(false)
              onClose()
              onOpenSettings()
            }}
          />
        </Suspense>
      )}
    </div>
  )
}
