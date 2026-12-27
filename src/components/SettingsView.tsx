import {
  AlertTriangle,
  Archive,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Eye,
  EyeOff,
  HardDrive,
  KeyRound,
  Loader2,
  Palette,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  Upload,
  User,
} from 'lucide-react'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { DEMO_ITEM_COUNT, seedDemoCloset } from '../data/demoCloset'
import {
  COLOR_PALETTE,
  getGarmentsByMode,
  getWorkspaceMode,
  type WorkspaceMode,
} from '../db/wardrobeDb'
import {
  AiStylistError,
  buildCopyPasteStylePrompt,
  buildSelfAnalysisPrompt,
  copyTextSafely,
  testGeminiConnection,
} from '../services/aiStylistService'
import {
  clearPersonalCloset,
  exportClosetBackupZip,
  inspectBackupZip,
  restoreBackupZip,
  type BackupPreviewSummary,
} from '../services/backupService'
import {
  clearGeminiApiKey,
  DEFAULT_GEMINI_MODEL,
  deriveContrastLevel,
  GEMINI_MODEL_PRESETS,
  getClosetStorageEstimate,
  getGeminiApiKey,
  getGeminiModel,
  getPersonalToolsEnabled,
  getStyleProfile,
  setGeminiApiKey,
  setGeminiModel,
  setPersonalToolsEnabled,
  setStyleProfile,
  type BodyShape,
  type ClosetStorageEstimate,
  type ContrastLevel,
  type FitPreference,
  type HairTone,
  type HeightBracket,
  type SkinTone,
  type SkinUndertone,
  type StyleProfile,
} from '../utils/settingsStore'
const ApiKeyGuideModal = lazy(() =>
  import('./ApiKeyGuideModal').then((m) => ({ default: m.ApiKeyGuideModal })),
)
const WardrobeInsightsModal = lazy(() =>
  import('./WardrobeInsightsModal').then((m) => ({
    default: m.WardrobeInsightsModal,
  })),
)

interface SettingsViewProps {
  mode: WorkspaceMode
  onSwitchMode: (mode: WorkspaceMode) => void
  onDataRestored: (nextMode: WorkspaceMode) => void
}

const SKIN_TONE_STOPS: readonly {
  value: Exclude<SkinTone, 'unsure'>
  label: string
  hex: string
  lightCheck: boolean
}[] = [
  { value: 'deep', label: 'Deep', hex: '#4A2C20', lightCheck: true },
  { value: 'rich_brown', label: 'Rich Brown', hex: '#6F4430', lightCheck: true },
  { value: 'medium_deep', label: 'Tan / Med-Deep', hex: '#966244', lightCheck: true },
  { value: 'medium', label: 'Medium / Wheatish', hex: '#BD8B67', lightCheck: false },
  { value: 'light', label: 'Light', hex: '#DFB392', lightCheck: false },
  { value: 'fair', label: 'Fair', hex: '#F4D5BC', lightCheck: false },
]

const HAIR_TONE_OPTIONS: readonly {
  value: Exclude<HairTone, 'unsure'>
  label: string
  hex: string
  lightCheck: boolean
}[] = [
  { value: 'black', label: 'Black', hex: '#18181B', lightCheck: true },
  { value: 'dark_brown', label: 'Dark Brown', hex: '#4A3222', lightCheck: true },
  { value: 'light_blonde', label: 'Light / Blonde', hex: '#C29B61', lightCheck: false },
  { value: 'grey_shaved', label: 'Grey / Shaved', hex: '#B8BDC5', lightCheck: false },
]

const UNDERTONE_CARDS: readonly {
  value: Exclude<SkinUndertone, 'unsure'>
  label: string
  cue: string
  pops: string
  dots: readonly { hex: string; border?: string }[]
}[] = [
  {
    value: 'warm',
    label: 'Warm',
    cue: 'Golden / olive glow',
    pops: 'olive, beige, brown pop',
    dots: [{ hex: '#556B2F' }, { hex: '#D9C7A7' }, { hex: '#6B4423' }],
  },
  {
    value: 'cool',
    label: 'Cool',
    cue: 'Rosy / blue tint',
    pops: 'navy, grey, blue pop',
    dots: [{ hex: '#1E293B' }, { hex: '#94A3B8' }, { hex: '#3B82F6' }],
  },
  {
    value: 'neutral',
    label: 'Neutral',
    cue: 'Mix of both',
    pops: 'almost all colors work',
    dots: [
      { hex: '#F8FAFC', border: '#CBD5E1' },
      { hex: '#556B2F' },
      { hex: '#1E293B' },
    ],
  },
]

const CONTRAST_BADGE_LABELS: Record<Exclude<ContrastLevel, 'unsure'>, string> = {
  high: 'High Contrast',
  medium: 'Medium Contrast',
  low: 'Low Contrast',
}

const FIT_OPTIONS: readonly { value: FitPreference; label: string }[] = [
  { value: 'slim', label: 'Slim' },
  { value: 'regular', label: 'Regular' },
  { value: 'relaxed', label: 'Relaxed' },
]

const BODY_SHAPE_OPTIONS: readonly { value: BodyShape; label: string }[] = [
  { value: 'balanced', label: 'Balanced' },
  { value: 'athletic_broad', label: 'Athletic / Broad' },
  { value: 'slim_lean', label: 'Slim / Lean' },
  { value: 'broad_midsection', label: 'Broad Midsection' },
  { value: 'unsure', label: 'Unsure' },
]

const HEIGHT_OPTIONS: readonly { value: HeightBracket; label: string }[] = [
  { value: 'under_170', label: '< 170 cm' },
  { value: '170_180', label: '170–180 cm' },
  { value: 'over_180', label: '> 180 cm' },
  { value: 'unsure', label: 'Unsure' },
]

export function SettingsView({
  mode,
  onSwitchMode,
  onDataRestored,
}: SettingsViewProps) {
  const isDemo = mode === 'demo'

  // Dual-mode & Personal Tools
  const [personalToolsEnabled, setPersonalToolsState] = useState<boolean>(() =>
    getPersonalToolsEnabled(),
  )
  const [styleOpenInDemo, setStyleOpenInDemo] = useState(false)
  const [demoBusy, setDemoBusy] = useState(false)
  const [demoStatus, setDemoStatus] = useState<string | null>(null)

  // Style Profile
  const [styleProfile, setStyleProfileState] = useState<StyleProfile>(() =>
    getStyleProfile(),
  )
  const [profileSavedToast, setProfileSavedToast] = useState(false)
  const [selfPromptCopied, setSelfPromptCopied] = useState(false)

  // BYOK Gemini
  const [apiKeyDraft, setApiKeyDraft] = useState<string>(() => getGeminiApiKey())
  const [savedKeyPresent, setSavedKeyPresent] = useState<boolean>(() =>
    Boolean(getGeminiApiKey()),
  )
  const [showKey, setShowKey] = useState(false)
  const [selectedModel, setSelectedModel] = useState<string>(() => {
    const saved = getGeminiModel()
    return GEMINI_MODEL_PRESETS.some((p) => p.value === saved) ? saved : 'custom'
  })
  const [customModel, setCustomModel] = useState<string>(() => {
    const saved = getGeminiModel()
    return GEMINI_MODEL_PRESETS.some((p) => p.value === saved) ? '' : saved
  })
  const [keyStatus, setKeyStatus] = useState<string | null>(null)
  const [testingConn, setTestingConn] = useState(false)
  const [connResult, setConnResult] = useState<{ ok: boolean; message: string } | null>(null)
  const [promptCopied, setPromptCopied] = useState(false)

  // Backup & Storage
  const [storageInfo, setStorageInfo] = useState<ClosetStorageEstimate | null>(null)
  const [exportBusy, setExportBusy] = useState(false)
  const [backupMessage, setBackupMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  )
  const [pendingImportFile, setPendingImportFile] = useState<File | null>(null)
  const [importPreview, setImportPreview] = useState<BackupPreviewSummary | null>(null)
  const [importBusy, setImportBusy] = useState(false)
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false)
  const [clearBusy, setClearBusy] = useState(false)
  const [insightsOpen, setInsightsOpen] = useState(false)
  const [guideOpen, setGuideOpen] = useState(false)

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const apiKeyInputRef = useRef<HTMLInputElement | null>(null)

  const effectiveModel =
    selectedModel === 'custom'
      ? customModel.trim() || DEFAULT_GEMINI_MODEL
      : selectedModel

  async function refreshStorage() {
    const info = await getClosetStorageEstimate()
    setStorageInfo(info)
  }

  useEffect(() => {
    let cancelled = false
    getClosetStorageEstimate()
      .then((info) => {
        if (!cancelled) setStorageInfo(info)
      })
      .catch(() => {
        // Ignore estimate errors.
      })
    return () => {
      cancelled = true
    }
  }, [mode])

  function handleTogglePersonalTools() {
    const next = !personalToolsEnabled
    setPersonalToolsEnabled(next)
    setPersonalToolsState(next)
  }

  async function handleRestoreDemoItems() {
    setDemoBusy(true)
    setDemoStatus(null)
    try {
      await seedDemoCloset()
      setDemoStatus(`Restored ${DEMO_ITEM_COUNT} demo garments.`)
      await refreshStorage()
    } finally {
      setDemoBusy(false)
    }
  }

  function handleToggleFavoriteColor(color: string) {
    setStyleProfileState((prev) => {
      const exists = prev.preferredColors.includes(color)
      const preferredColors = exists
        ? prev.preferredColors.filter((c) => c !== color)
        : [...prev.preferredColors, color]
      return { ...prev, preferredColors }
    })
  }

  function handleSelectSkinTone(next: SkinTone) {
    setStyleProfileState((prev) => ({
      ...prev,
      skinTone: next,
      contrastLevel: deriveContrastLevel(next, prev.hairTone),
    }))
  }

  function handleSelectHairTone(next: HairTone) {
    setStyleProfileState((prev) => ({
      ...prev,
      hairTone: next,
      contrastLevel: deriveContrastLevel(prev.skinTone, next),
    }))
  }

  function handleSaveStyleProfile() {
    setStyleProfile(styleProfile)
    setProfileSavedToast(true)
    window.setTimeout(() => setProfileSavedToast(false), 2500)
  }

  async function handleCopySelfAnalysisPrompt() {
    const ok = await copyTextSafely(buildSelfAnalysisPrompt())
    if (ok) {
      setSelfPromptCopied(true)
      window.setTimeout(() => setSelfPromptCopied(false), 2500)
    }
  }

  function handleSaveApiKey() {
    setGeminiApiKey(apiKeyDraft)
    setGeminiModel(effectiveModel)
    const saved = Boolean(apiKeyDraft.trim())
    setSavedKeyPresent(saved)
    setConnResult(null)
    setKeyStatus(
      saved
        ? `Key saved locally on this device (model: ${effectiveModel}).`
        : 'API key removed from this device.',
    )
  }

  function handleClearApiKey() {
    clearGeminiApiKey()
    setApiKeyDraft('')
    setSavedKeyPresent(false)
    setConnResult(null)
    setKeyStatus('API key cleared from localStorage.')
  }

  function handleSelectModelChange(value: string) {
    setSelectedModel(value)
    setConnResult(null)
    if (value !== 'custom') {
      setGeminiModel(value)
    } else if (customModel.trim()) {
      setGeminiModel(customModel.trim())
    }
  }

  function handleCustomModelChange(value: string) {
    setCustomModel(value)
    setGeminiModel(value.trim() || DEFAULT_GEMINI_MODEL)
    setConnResult(null)
  }

  async function handleTestConnection() {
    const keyToUse = apiKeyDraft.trim() || getGeminiApiKey()
    if (!keyToUse) {
      setConnResult({ ok: false, message: 'Enter a Gemini API key before testing.' })
      return
    }
    setTestingConn(true)
    setConnResult(null)
    try {
      const res = await testGeminiConnection(keyToUse, effectiveModel)
      setConnResult({ ok: res.ok, message: res.message })
    } catch (err) {
      setConnResult({
        ok: false,
        message:
          err instanceof AiStylistError
            ? err.message
            : 'Connection test failed. Check key and network.',
      })
    } finally {
      setTestingConn(false)
    }
  }

  async function handleCopyPrompt() {
    const garments = await getGarmentsByMode(isDemo)
    const prompt = buildCopyPasteStylePrompt(garments, styleProfile, mode)
    const ok = await copyTextSafely(prompt)
    if (ok) {
      setPromptCopied(true)
      window.setTimeout(() => setPromptCopied(false), 2500)
    }
  }

  async function handleExportBackup() {
    setExportBusy(true)
    setBackupMessage(null)
    try {
      const result = await exportClosetBackupZip()
      setBackupMessage({
        ok: true,
        text: `Exported ${result.filename} (${result.manifest.counts.garments} items, ${result.manifest.counts.trips} trips). API key excluded.`,
      })
    } catch (err) {
      setBackupMessage({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to export backup.',
      })
    } finally {
      setExportBusy(false)
    }
  }

  async function handlePickImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBackupMessage(null)
    try {
      const preview = await inspectBackupZip(file)
      setPendingImportFile(file)
      setImportPreview(preview)
    } catch (err) {
      setBackupMessage({
        ok: false,
        text: err instanceof Error ? err.message : 'Invalid backup file.',
      })
    }
  }

  async function handleConfirmRestore() {
    if (!pendingImportFile) return
    setImportBusy(true)
    try {
      const summary = await restoreBackupZip(pendingImportFile)
      const nextMode = getWorkspaceMode()
      setStyleProfileState(getStyleProfile())
      setPersonalToolsState(getPersonalToolsEnabled())
      setPendingImportFile(null)
      setImportPreview(null)
      await refreshStorage()
      setBackupMessage({
        ok: true,
        text: `Restored ${summary.garmentCount} items, ${summary.imageCount} images, and ${summary.tripCount} trips.`,
      })
      onDataRestored(nextMode)
    } catch (err) {
      setBackupMessage({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to restore backup.',
      })
    } finally {
      setImportBusy(false)
    }
  }

  async function handleConfirmClearPersonal() {
    setClearBusy(true)
    try {
      const res = await clearPersonalCloset()
      setClearConfirmOpen(false)
      await refreshStorage()
      setBackupMessage({
        ok: true,
        text: `Cleared ${res.deletedGarments} personal items and ${res.deletedTrips} personal trips. Demo closet intact.`,
      })
      onDataRestored(mode)
    } finally {
      setClearBusy(false)
    }
  }

  const showStyleProfileBody = personalToolsEnabled || !isDemo || styleOpenInDemo

  return (
    <div className="flex flex-1 flex-col space-y-4 px-4 pb-10 pt-4 md:px-5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-slate-900">Settings</h2>
          <p className="text-xs text-slate-500">
            Local-first controls, optional BYOK AI, and .zip backups.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setInsightsOpen(true)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition-colors hover:bg-indigo-100"
        >
          <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
          <span>What to Buy</span>
        </button>
      </div>

      {/* 1. Workspace & Dual-Mode Card */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-indigo-600" aria-hidden="true" />
          <h3 className="text-sm font-bold text-slate-900">Workspace &amp; Dual-Mode</h3>
        </div>

        <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => onSwitchMode('demo')}
            aria-pressed={isDemo}
            className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-all ${
              isDemo
                ? 'bg-white text-indigo-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Demo Closet</span>
          </button>
          <button
            type="button"
            onClick={() => onSwitchMode('personal')}
            aria-pressed={!isDemo}
            className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-all ${
              !isDemo
                ? 'bg-white text-emerald-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <User className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Personal Closet</span>
          </button>
        </div>

        <div className="flex flex-nowrap items-center justify-between gap-3 pt-1">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-slate-900">Personal &amp; Beta Tools</p>
            <p className="text-[11px] text-slate-500">
              Expands Style Profile and optional personal styling aids.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={personalToolsEnabled}
            onClick={handleTogglePersonalTools}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
              personalToolsEnabled ? 'bg-emerald-600' : 'bg-slate-300'
            }`}
          >
            <span
              className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow transition-transform ${
                personalToolsEnabled ? 'translate-x-5.5' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={() => void handleRestoreDemoItems()}
            disabled={demoBusy}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-60"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Restore {DEMO_ITEM_COUNT} Demo Items</span>
          </button>
          {demoStatus && (
            <span className="text-[11px] font-medium text-emerald-700">{demoStatus}</span>
          )}
        </div>
      </section>

      {/* 2. Style Profile Card */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Palette className="h-4 w-4 text-slate-700" aria-hidden="true" />
            <h3 className="text-sm font-bold text-slate-900">Style Profile</h3>
          </div>
          {!personalToolsEnabled && isDemo && (
            <button
              type="button"
              onClick={() => setStyleOpenInDemo((o) => !o)}
              className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200"
            >
              <span>{styleOpenInDemo ? 'Hide' : 'Expand'}</span>
              {styleOpenInDemo ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          )}
        </div>

        <p className="text-[11px] text-slate-500">
          Text-only preferences stored on your device. No selfies uploaded.
        </p>

        {showStyleProfileBody && (
          <div className="space-y-4 pt-1">
            {/* 1. Skin Tone Bar (Dark -> Fair) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Skin Tone
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-medium text-slate-700">
                    {SKIN_TONE_STOPS.find((s) => s.value === styleProfile.skinTone)
                      ?.label ?? 'Not set'}
                  </span>
                  {styleProfile.skinTone !== 'unsure' && (
                    <button
                      type="button"
                      onClick={() => handleSelectSkinTone('unsure')}
                      className="text-[11px] font-semibold text-slate-400 underline-offset-2 hover:text-slate-700 hover:underline"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              <div
                role="radiogroup"
                aria-label="Skin tone from dark to fair"
                className="grid grid-cols-6 gap-1.5 rounded-2xl bg-slate-50 p-1.5 ring-1 ring-slate-200/80"
              >
                {SKIN_TONE_STOPS.map((stop) => {
                  const active = styleProfile.skinTone === stop.value
                  return (
                    <button
                      key={stop.value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      aria-label={stop.label}
                      title={stop.label}
                      onClick={() => handleSelectSkinTone(stop.value)}
                      className={`relative flex h-10 w-full items-center justify-center rounded-xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-1 ${
                        active
                          ? 'z-10 scale-[1.03] ring-2 ring-slate-900 ring-offset-2 ring-offset-slate-50'
                          : 'hover:opacity-90'
                      }`}
                      style={{ backgroundColor: stop.hex }}
                    >
                      {active && (
                        <Check
                          className={`h-4 w-4 ${
                            stop.lightCheck ? 'text-white' : 'text-slate-900'
                          }`}
                          strokeWidth={2.75}
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  )
                })}
              </div>
              <div className="flex items-center justify-between px-0.5 text-[10px] font-medium text-slate-400">
                <span>Dark</span>
                <span>Fair</span>
              </div>
            </div>

            {/* 2. Hair Tone Picker (Auto-calculates Contrast Level) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Hair Tone
                </label>
                {styleProfile.hairTone !== 'unsure' && (
                  <button
                    type="button"
                    onClick={() => handleSelectHairTone('unsure')}
                    className="text-[11px] font-semibold text-slate-400 underline-offset-2 hover:text-slate-700 hover:underline"
                  >
                    Clear
                  </button>
                )}
              </div>

              <div
                role="radiogroup"
                aria-label="Hair tone"
                className="grid grid-cols-4 gap-2"
              >
                {HAIR_TONE_OPTIONS.map((opt) => {
                  const active = styleProfile.hairTone === opt.value
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => handleSelectHairTone(opt.value)}
                      className="flex flex-col items-center gap-1.5 rounded-xl py-1 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
                    >
                      <span
                        className={`flex h-9 w-9 items-center justify-center rounded-full transition-all ${
                          active
                            ? 'ring-2 ring-slate-900 ring-offset-2'
                            : 'ring-1 ring-slate-200 hover:opacity-90'
                        }`}
                        style={{ backgroundColor: opt.hex }}
                      >
                        {active && (
                          <Check
                            className={`h-4 w-4 ${
                              opt.lightCheck ? 'text-white' : 'text-slate-900'
                            }`}
                            strokeWidth={2.75}
                            aria-hidden="true"
                          />
                        )}
                      </span>
                      <span
                        className={`text-[10px] leading-tight ${
                          active
                            ? 'font-bold text-slate-900'
                            : 'font-medium text-slate-500'
                        }`}
                      >
                        {opt.label}
                      </span>
                    </button>
                  )
                })}
              </div>

              {styleProfile.skinTone !== 'unsure' &&
                styleProfile.hairTone !== 'unsure' &&
                styleProfile.contrastLevel !== 'unsure' && (
                  <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/70 px-3 py-2">
                    <span className="inline-flex items-center rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-indigo-800 ring-1 ring-indigo-200">
                      Auto-calculated: {CONTRAST_BADGE_LABELS[styleProfile.contrastLevel]}
                    </span>
                    <p className="mt-1 text-[10px] leading-snug text-indigo-700/90">
                      Calculated from the difference between your skin &amp; hair tone
                    </p>
                  </div>
                )}
            </div>

            {/* 3. Skin Undertone Cheat-Sheet Cards */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Skin Undertone
                </label>
                {styleProfile.skinUndertone !== 'unsure' && (
                  <button
                    type="button"
                    onClick={() =>
                      setStyleProfileState((prev) => ({
                        ...prev,
                        skinUndertone: 'unsure',
                      }))
                    }
                    className="text-[11px] font-semibold text-slate-400 underline-offset-2 hover:text-slate-700 hover:underline"
                  >
                    Unsure
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                {UNDERTONE_CARDS.map((card) => {
                  const active = styleProfile.skinUndertone === card.value
                  return (
                    <button
                      key={card.value}
                      type="button"
                      onClick={() =>
                        setStyleProfileState((prev) => ({
                          ...prev,
                          skinUndertone: card.value,
                        }))
                      }
                      aria-pressed={active}
                      className={`flex min-w-0 flex-col items-start rounded-xl border p-2 text-left transition-all sm:p-2.5 ${
                        active
                          ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
                          : 'border-slate-200 bg-slate-50/70 text-slate-800 hover:border-slate-300 hover:bg-white'
                      }`}
                    >
                      <div className="mb-1.5 flex w-full items-center justify-between gap-1">
                        <div className="flex items-center gap-1">
                          {card.dots.map((dot, idx) => (
                            <span
                              key={idx}
                              className="h-2.5 w-2.5 rounded-full"
                              style={{
                                backgroundColor: dot.hex,
                                border: `1px solid ${
                                  dot.border ??
                                  (active
                                    ? 'rgba(255,255,255,0.45)'
                                    : 'rgba(15,23,42,0.18)')
                                }`,
                              }}
                            />
                          ))}
                        </div>
                        {active && (
                          <Check className="h-3 w-3 shrink-0 text-white" strokeWidth={2.75} aria-hidden="true" />
                        )}
                      </div>
                      <p className="text-xs font-bold leading-tight">{card.label}</p>
                      <p
                        className={`mt-0.5 text-[10px] leading-snug ${
                          active ? 'text-slate-200' : 'text-slate-600'
                        }`}
                      >
                        {card.cue}
                      </p>
                      <p
                        className={`mt-0.5 text-[9.5px] italic leading-snug ${
                          active ? 'text-slate-300' : 'text-slate-400'
                        }`}
                      >
                        {card.pops}
                      </p>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Body Shape
              </label>
              <div className="flex flex-wrap gap-1.5">
                {BODY_SHAPE_OPTIONS.map((opt) => {
                  const active = styleProfile.bodyShape === opt.value
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        setStyleProfileState((prev) => ({
                          ...prev,
                          bodyShape: opt.value,
                        }))
                      }
                      aria-pressed={active}
                      className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Height Bracket
              </label>
              <div className="flex flex-wrap gap-1.5">
                {HEIGHT_OPTIONS.map((opt) => {
                  const active = styleProfile.heightBracket === opt.value
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        setStyleProfileState((prev) => ({
                          ...prev,
                          heightBracket: opt.value,
                        }))
                      }
                      aria-pressed={active}
                      className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Fit Preference
              </label>
              <div className="flex flex-wrap gap-1.5">
                {FIT_OPTIONS.map((opt) => {
                  const active = styleProfile.fitPreference === opt.value
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        setStyleProfileState((prev) => ({
                          ...prev,
                          fitPreference: opt.value,
                        }))
                      }
                      aria-pressed={active}
                      className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Favorite Colors
              </label>
              <div className="flex flex-wrap gap-1.5">
                {COLOR_PALETTE.filter((c) => c.value !== 'other').map((c) => {
                  const active = styleProfile.preferredColors.includes(c.value)
                  return (
                    <button
                      key={c.value}
                      type="button"
                      onClick={() => handleToggleFavoriteColor(c.value)}
                      aria-pressed={active}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        active
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{
                          backgroundColor: c.hex,
                          border: `1px solid ${c.borderHex ?? 'rgba(15,23,42,0.2)'}`,
                        }}
                      />
                      <span>{c.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="style-measurements-input"
                className="text-[11px] font-semibold uppercase tracking-wide text-slate-500"
              >
                Measurements (Optional · Text Only)
              </label>
              <input
                id="style-measurements-input"
                type="text"
                value={styleProfile.measurements ?? ''}
                onChange={(e) =>
                  setStyleProfileState((prev) => ({
                    ...prev,
                    measurements: e.target.value,
                  }))
                }
                placeholder='e.g., 175cm, Chest 40, Waist 32, M/L'
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="style-notes-input"
                className="text-[11px] font-semibold uppercase tracking-wide text-slate-500"
              >
                Style Notes
              </label>
              <textarea
                id="style-notes-input"
                rows={2}
                value={styleProfile.notes}
                onChange={(e) =>
                  setStyleProfileState((prev) => ({ ...prev, notes: e.target.value }))
                }
                placeholder="e.g., Minimal smart-casual, avoid loud logos, breathable fabrics..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
              <button
                type="button"
                onClick={() => void handleCopySelfAnalysisPrompt()}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100"
              >
                {selfPromptCopied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    <span>Copied Self-Analysis Prompt!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copy Self-Analysis Prompt</span>
                  </>
                )}
              </button>
              <p className="mt-1.5 text-center text-[10px] leading-snug text-slate-500">
                Paste privately into your own AI chat once with a selfie to learn
                your undertone, contrast, and body shape — then tap the chips above.
                No body photos are ever uploaded to PackWise.
              </p>
            </div>

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleSaveStyleProfile}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Save Style Profile</span>
              </button>
              {profileSavedToast && (
                <span className="text-[11px] font-semibold text-emerald-700">
                  Saved locally
                </span>
              )}
            </div>
          </div>
        )}
      </section>

      {/* 3. AI Stylist (Optional BYOK) Card */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            <h3 className="text-sm font-bold text-slate-900">
              AI Stylist (Optional BYOK)
            </h3>
          </div>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
              savedKeyPresent
                ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            {savedKeyPresent ? 'Key saved' : 'Zero-key mode'}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setGuideOpen(true)}
          className="flex w-full items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-3 text-left transition-colors hover:border-indigo-300 hover:bg-indigo-50"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold text-indigo-950">
                New to API keys? Free 2-Min Visual Guide
              </p>
              <p className="text-[11px] text-indigo-700">
                Step-by-step screenshots, ₹0 free tier &amp; privacy explained
              </p>
            </div>
          </div>
          <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-[10px] font-bold text-indigo-700 ring-1 ring-indigo-200">
            Open
          </span>
        </button>

        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[11px] leading-relaxed text-amber-900">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
          <span>
            Saved only on this device. Use a free Google AI Studio key with billing
            disabled. Stylist &amp; shopping prompts send only text tags; auto-tagging
            sends only that garment photo when tapped.
          </span>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="gemini-api-key-input"
            className="text-[11px] font-semibold uppercase tracking-wide text-slate-500"
          >
            Gemini API Key
          </label>
          <div className="flex gap-1.5">
            <div className="relative flex-1">
              <input
                ref={apiKeyInputRef}
                id="gemini-api-key-input"
                type={showKey ? 'text' : 'password'}
                autoComplete="off"
                spellCheck={false}
                value={apiKeyDraft}
                onChange={(e) => setApiKeyDraft(e.target.value)}
                placeholder="Paste your AIza... key (optional)"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-3 pr-9 text-xs font-mono text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowKey((s) => !s)}
                aria-label={showKey ? 'Hide API key' : 'Show API key'}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-500 hover:bg-slate-200/70 hover:text-slate-800"
              >
                {showKey ? (
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={handleSaveApiKey}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Save Key</span>
            </button>
            <button
              type="button"
              onClick={handleClearApiKey}
              disabled={!apiKeyDraft && !savedKeyPresent}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45"
            >
              <span>Clear</span>
            </button>
            <button
              type="button"
              onClick={() => void handleTestConnection()}
              disabled={testingConn}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-60"
            >
              {testingConn ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  <span>Testing...</span>
                </>
              ) : (
                <span>Test Connection</span>
              )}
            </button>
          </div>
          {keyStatus && (
            <p className="text-[11px] font-medium text-slate-600">{keyStatus}</p>
          )}
          {connResult && (
            <p
              className={`rounded-xl px-3 py-2 text-[11px] font-medium ${
                connResult.ok
                  ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                  : 'bg-rose-50 text-rose-800 ring-1 ring-rose-200'
              }`}
            >
              {connResult.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5 border-t border-slate-100 pt-3">
          <label
            htmlFor="gemini-model-select"
            className="text-[11px] font-semibold uppercase tracking-wide text-slate-500"
          >
            Gemini Model
          </label>
          <select
            id="gemini-model-select"
            value={selectedModel}
            onChange={(e) => handleSelectModelChange(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
          >
            {GEMINI_MODEL_PRESETS.map((preset) => (
              <option key={preset.value} value={preset.value}>
                {preset.label} — {preset.hint}
              </option>
            ))}
            <option value="custom">Custom model ID...</option>
          </select>
          {selectedModel === 'custom' && (
            <input
              type="text"
              value={customModel}
              onChange={(e) => handleCustomModelChange(e.target.value)}
              placeholder="Enter custom Gemini model ID"
              aria-label="Custom Gemini model ID"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
            />
          )}
        </div>

        <div className="border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={() => void handleCopyPrompt()}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50"
          >
            {promptCopied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                <span>Copied Closet Prompt!</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copy Closet Prompt for Free Chat</span>
              </>
            )}
          </button>
          <p className="mt-1.5 text-center text-[10px] text-slate-400">
            Works with zero API key — paste into Gemini or ChatGPT.
          </p>
        </div>
      </section>

      {/* 4. Backup & Privacy Card */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Archive className="h-4 w-4 text-slate-700" aria-hidden="true" />
            <h3 className="text-sm font-bold text-slate-900">Backup &amp; Privacy</h3>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold tabular-nums text-slate-600">
            <HardDrive className="h-3 w-3" aria-hidden="true" />
            <span>{storageInfo ? storageInfo.formatted : '...'}</span>
          </span>
        </div>

        {storageInfo && (
          <p className="text-[11px] text-slate-500">
            Estimated local footprint: {storageInfo.formatted} across{' '}
            {storageInfo.garmentCount} garments ({storageInfo.personalGarmentCount}{' '}
            personal) and {storageInfo.tripCount} trips.
          </p>
        )}

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => void handleExportBackup()}
            disabled={exportBusy}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
          >
            {exportBusy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Export Closet Backup (.zip)</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={importBusy}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Import Backup (.zip)</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".zip,application/zip"
            onChange={(e) => void handlePickImportFile(e)}
            className="hidden"
          />
        </div>

        <p className="text-[10px] text-slate-400">
          Backups include garments, images, essentials, trips, and non-secret settings.
          Your Gemini API key is NEVER exported.
        </p>

        {backupMessage && (
          <div
            role="status"
            className={`rounded-xl px-3 py-2 text-xs font-medium ${
              backupMessage.ok
                ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                : 'bg-rose-50 text-rose-800 ring-1 ring-rose-200'
            }`}
          >
            {backupMessage.text}
          </div>
        )}

        <div className="border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={() => setClearConfirmOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clear Personal Closet</span>
          </button>
        </div>
      </section>

      {/* Import Preview Confirmation Modal */}
      {importPreview && pendingImportFile && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-confirm-title"
        >
          <div className="w-full max-w-sm space-y-4 rounded-3xl bg-white p-5 shadow-2xl">
            <div className="space-y-1">
              <h3 id="import-confirm-title" className="text-base font-bold text-slate-900">
                Restore Backup Archive?
              </h3>
              <p className="text-xs text-slate-500">
                File: <span className="font-medium text-slate-700">{pendingImportFile.name}</span>
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 rounded-2xl bg-slate-50 p-3 text-center">
              <div>
                <p className="text-base font-bold tabular-nums text-slate-900">
                  {importPreview.garmentCount}
                </p>
                <p className="text-[10px] text-slate-500">Garments</p>
              </div>
              <div>
                <p className="text-base font-bold tabular-nums text-slate-900">
                  {importPreview.imageCount}
                </p>
                <p className="text-[10px] text-slate-500">Images</p>
              </div>
              <div>
                <p className="text-base font-bold tabular-nums text-slate-900">
                  {importPreview.tripCount}
                </p>
                <p className="text-[10px] text-slate-500">Trips</p>
              </div>
            </div>

            <p className="text-[11px] leading-relaxed text-amber-800">
              Exported {new Date(importPreview.exportedAt).toLocaleString()}. Restoring
              replaces your current local garments, essentials, and trips atomically. Your
              saved Gemini API key stays untouched.
            </p>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setPendingImportFile(null)
                  setImportPreview(null)
                }}
                disabled={importBusy}
                className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmRestore()}
                disabled={importBusy}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {importBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Confirm Restore</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear Personal Closet Confirmation Modal */}
      {clearConfirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="clear-personal-title"
        >
          <div className="w-full max-w-sm space-y-4 rounded-3xl bg-white p-5 shadow-2xl">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h3 id="clear-personal-title" className="text-base font-bold text-slate-900">
                  Clear Personal Closet?
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Deletes all personal garments, personal trips, and resets innerwear
                  counters on this device. Your 20 demo items stay safe. Consider exporting
                  a .zip backup first.
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setClearConfirmOpen(false)}
                disabled={clearBusy}
                className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmClearPersonal()}
                disabled={clearBusy}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-3 py-2.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {clearBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Delete Personal Data</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {insightsOpen && (
        <Suspense fallback={null}>
          <WardrobeInsightsModal
            mode={mode}
            onClose={() => setInsightsOpen(false)}
            onOpenSettings={() => setInsightsOpen(false)}
          />
        </Suspense>
      )}

      {guideOpen && (
        <Suspense fallback={null}>
          <ApiKeyGuideModal
            onClose={() => setGuideOpen(false)}
            ctaLabel="Paste Key Below"
            onGoToSettings={() => {
              setGuideOpen(false)
              window.setTimeout(() => {
                apiKeyInputRef.current?.scrollIntoView({
                  behavior: 'smooth',
                  block: 'center',
                })
                apiKeyInputRef.current?.focus()
              }, 80)
            }}
          />
        </Suspense>
      )}
    </div>
  )
}
