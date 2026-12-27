import {
  Camera,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  Wallet,
  X,
} from 'lucide-react'
import { useEffect } from 'react'

interface ApiKeyGuideModalProps {
  onClose: () => void
  onGoToSettings: () => void
  ctaLabel?: string
}

function Step1OpenStudioSvg() {
  return (
    <svg
      viewBox="0 0 260 132"
      role="img"
      aria-label="Illustration of Google AI Studio header and API Keys screen"
      className="h-auto w-full rounded-xl border border-slate-200 bg-slate-50"
    >
      {/* Browser chrome */}
      <rect x="0" y="0" width="260" height="24" fill="#E2E8F0" />
      <circle cx="12" cy="12" r="3" fill="#94A3B8" />
      <circle cx="22" cy="12" r="3" fill="#94A3B8" />
      <circle cx="32" cy="12" r="3" fill="#94A3B8" />
      <rect x="44" y="6" width="168" height="12" rx="6" fill="#FFFFFF" />
      <text x="52" y="14.5" fontSize="7" fill="#334155" fontFamily="ui-sans-serif, system-ui, sans-serif">
        aistudio.google.com/apikey
      </text>

      {/* Sidebar */}
      <rect x="0" y="24" width="66" height="108" fill="#FFFFFF" />
      <line x1="66" y1="24" x2="66" y2="132" stroke="#E2E8F0" strokeWidth="1" />
      <rect x="10" y="34" width="44" height="8" rx="4" fill="#1E293B" />
      <text x="15" y="40" fontSize="6" fill="#FFFFFF" fontWeight="600" fontFamily="ui-sans-serif, system-ui, sans-serif">
        AI Studio
      </text>
      <rect x="10" y="52" width="46" height="8" rx="3" fill="#F1F5F9" />
      <rect x="8" y="66" width="50" height="16" rx="5" fill="#EEF2FF" stroke="#4F46E5" strokeWidth="1.5" />
      <text x="15" y="76.5" fontSize="7" fill="#4338CA" fontWeight="700" fontFamily="ui-sans-serif, system-ui, sans-serif">
        API Keys
      </text>
      <rect x="10" y="89" width="42" height="7" rx="3" fill="#F1F5F9" />

      {/* Main panel */}
      <rect x="78" y="36" width="170" height="84" rx="8" fill="#FFFFFF" stroke="#E2E8F0" />
      <text x="90" y="54" fontSize="10" fill="#0F172A" fontWeight="700" fontFamily="ui-sans-serif, system-ui, sans-serif">
        API keys
      </text>
      <rect x="90" y="64" width="110" height="6" rx="3" fill="#CBD5E1" />
      <rect x="90" y="74" width="84" height="6" rx="3" fill="#E2E8F0" />

      {/* Google account avatar */}
      <circle cx="236" cy="40" r="8" fill="#4F46E5" />
      <text x="236" y="42.5" textAnchor="middle" fontSize="7.5" fill="#FFFFFF" fontWeight="700" fontFamily="ui-sans-serif, system-ui, sans-serif">
        G
      </text>

      {/* Callout badge */}
      <rect x="90" y="92" width="102" height="17" rx="8.5" fill="#ECFDF5" stroke="#10B981" strokeWidth="1" />
      <text x="141" y="103" textAnchor="middle" fontSize="7" fill="#047857" fontWeight="700" fontFamily="ui-sans-serif, system-ui, sans-serif">
        Sign in with Google
      </text>

      {/* Callout ring around sidebar API Keys */}
      <circle cx="58" cy="66" r="6" fill="#4F46E5" />
      <text x="58" y="68.5" textAnchor="middle" fontSize="7" fill="#FFFFFF" fontWeight="700" fontFamily="ui-sans-serif, system-ui, sans-serif">
        1
      </text>
    </svg>
  )
}

function Step2CreateKeySvg() {
  return (
    <svg
      viewBox="0 0 260 132"
      role="img"
      aria-label="Illustration highlighting Create API key button and Free Tier skip billing badge"
      className="h-auto w-full rounded-xl border border-slate-200 bg-slate-50"
    >
      <rect x="14" y="14" width="232" height="104" rx="10" fill="#FFFFFF" stroke="#E2E8F0" />
      <text x="28" y="34" fontSize="10" fill="#0F172A" fontWeight="700" fontFamily="ui-sans-serif, system-ui, sans-serif">
        Your API keys
      </text>
      <rect x="28" y="43" width="118" height="6" rx="3" fill="#E2E8F0" />

      {/* Highlighted Create API key button */}
      <rect x="140" y="24" width="94" height="24" rx="7" fill="#4F46E5" />
      <rect x="137" y="21" width="100" height="30" rx="9" fill="none" stroke="#818CF8" strokeWidth="1.8" strokeDasharray="3 2" />
      <text x="187" y="38.5" textAnchor="middle" fontSize="8" fill="#FFFFFF" fontWeight="700" fontFamily="ui-sans-serif, system-ui, sans-serif">
        + Create API key
      </text>

      {/* Subtle billing prompt row crossed/skipped */}
      <rect x="28" y="66" width="204" height="40" rx="8" fill="#F8FAFC" stroke="#E2E8F0" />
      <text x="38" y="81" fontSize="7.5" fill="#64748B" fontFamily="ui-sans-serif, system-ui, sans-serif">
        Billing / Credit card prompt
      </text>
      <line x1="38" y1="78.5" x2="132" y2="78.5" stroke="#94A3B8" strokeWidth="1" />

      {/* Green free tier badge */}
      <rect x="38" y="88" width="136" height="13" rx="6.5" fill="#ECFDF5" stroke="#10B981" strokeWidth="1" />
      <text x="106" y="97" textAnchor="middle" fontSize="6.7" fill="#047857" fontWeight="700" fontFamily="ui-sans-serif, system-ui, sans-serif">
        Skip billing · ₹0 Free Tier
      </text>

      <circle cx="222" cy="86" r="9" fill="#10B981" />
      <path d="M218.2 86l2.4 2.4 5-5" fill="none" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />

      {/* Step ring */}
      <circle cx="140" cy="24" r="6" fill="#0F172A" />
      <text x="140" y="26.5" textAnchor="middle" fontSize="7" fill="#FFFFFF" fontWeight="700" fontFamily="ui-sans-serif, system-ui, sans-serif">
        2
      </text>
    </svg>
  )
}

function Step3CopyKeySvg() {
  return (
    <svg
      viewBox="0 0 260 132"
      role="img"
      aria-label="Illustration showing generated AIza API key and highlighted Copy button"
      className="h-auto w-full rounded-xl border border-slate-200 bg-slate-50"
    >
      <rect x="14" y="18" width="232" height="96" rx="10" fill="#FFFFFF" stroke="#E2E8F0" />
      <text x="28" y="39" fontSize="9.5" fill="#0F172A" fontWeight="700" fontFamily="ui-sans-serif, system-ui, sans-serif">
        API key generated
      </text>
      <rect x="28" y="47" width="124" height="5" rx="2.5" fill="#E2E8F0" />

      {/* Key input box */}
      <rect x="28" y="61" width="144" height="28" rx="7" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.2" />
      <text x="38" y="78" fontSize="9.5" fill="#0F172A" fontWeight="600" fontFamily="ui-monospace, monospace">
        AIza••••••••••••
      </text>

      {/* Highlighted Copy button */}
      <rect x="179" y="61" width="54" height="28" rx="7" fill="#4F46E5" />
      <rect x="176" y="58" width="60" height="34" rx="9" fill="none" stroke="#818CF8" strokeWidth="1.8" strokeDasharray="3 2" />
      <text x="206" y="78" textAnchor="middle" fontSize="8.5" fill="#FFFFFF" fontWeight="700" fontFamily="ui-sans-serif, system-ui, sans-serif">
        Copy
      </text>

      {/* Caption pill */}
      <rect x="28" y="96" width="144" height="11" rx="5.5" fill="#EEF2FF" />
      <text x="100" y="103.5" textAnchor="middle" fontSize="6.5" fill="#4338CA" fontWeight="600" fontFamily="ui-sans-serif, system-ui, sans-serif">
        Starts with AIza — keep it private
      </text>

      <circle cx="233" cy="61" r="6" fill="#0F172A" />
      <text x="233" y="63.5" textAnchor="middle" fontSize="7" fill="#FFFFFF" fontWeight="700" fontFamily="ui-sans-serif, system-ui, sans-serif">
        3
      </text>
    </svg>
  )
}

function Step4PastePackWiseSvg() {
  return (
    <svg
      viewBox="0 0 260 132"
      role="img"
      aria-label="Illustration of PackWise Settings paste input, Save button, and Connected checkmark"
      className="h-auto w-full rounded-xl border border-slate-200 bg-slate-50"
    >
      <rect x="14" y="12" width="232" height="108" rx="10" fill="#FFFFFF" stroke="#E2E8F0" />
      <text x="28" y="30" fontSize="8.5" fill="#0F172A" fontWeight="700" fontFamily="ui-sans-serif, system-ui, sans-serif">
        PackWise · Settings → AI Stylist
      </text>

      {/* Input box */}
      <rect x="28" y="39" width="204" height="24" rx="7" fill="#F8FAFC" stroke="#4F46E5" strokeWidth="1.4" />
      <text x="38" y="54" fontSize="8.5" fill="#334155" fontFamily="ui-monospace, monospace">
        AIza••••••••••••
      </text>

      {/* Save & Test buttons */}
      <rect x="28" y="70" width="60" height="20" rx="6" fill="#0F172A" />
      <text x="58" y="83" textAnchor="middle" fontSize="7.5" fill="#FFFFFF" fontWeight="700" fontFamily="ui-sans-serif, system-ui, sans-serif">
        Save Key
      </text>

      <rect x="95" y="70" width="84" height="20" rx="6" fill="#EEF2FF" stroke="#C7D2FE" strokeWidth="1" />
      <text x="137" y="83" textAnchor="middle" fontSize="7.5" fill="#4338CA" fontWeight="700" fontFamily="ui-sans-serif, system-ui, sans-serif">
        Test Connection
      </text>

      {/* Green Connected status */}
      <rect x="28" y="96" width="150" height="16" rx="8" fill="#ECFDF5" stroke="#10B981" strokeWidth="1" />
      <circle cx="38" cy="104" r="5" fill="#10B981" />
      <path d="M35.8 104l1.5 1.5 2.9-3" fill="none" stroke="#FFFFFF" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
      <text x="48" y="106.5" fontSize="7" fill="#047857" fontWeight="700" fontFamily="ui-sans-serif, system-ui, sans-serif">
        Connected · Saved on this device
      </text>

      <circle cx="232" cy="39" r="6" fill="#10B981" />
      <text x="232" y="41.5" textAnchor="middle" fontSize="7" fill="#FFFFFF" fontWeight="700" fontFamily="ui-sans-serif, system-ui, sans-serif">
        4
      </text>
    </svg>
  )
}

export function ApiKeyGuideModal({
  onClose,
  onGoToSettings,
  ctaLabel = 'Go to Settings & Paste Key',
}: ApiKeyGuideModalProps) {
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="api-key-guide-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
              <KeyRound className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="api-key-guide-title"
                className="text-base font-bold text-slate-900"
              >
                Free 2-Min Visual Guide: Gemini API Key
              </h2>
              <p className="text-xs text-slate-500">
                Simple, jargon-free walkthrough · ₹0 free tier · no card required
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close guide"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          {/* Section 1: What Adding a Free Key Unlocks */}
          <section aria-labelledby="guide-section-1" className="space-y-3">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">
                Section 1
              </span>
              <h3 id="guide-section-1" className="text-sm font-bold text-slate-900">
                What Adding a Free Key Unlocks
              </h3>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3">
                <span className="mb-2 flex h-8 w-8 items-center justify-center rounded-xl bg-white text-indigo-600 shadow-sm">
                  <Camera className="h-4 w-4" aria-hidden="true" />
                </span>
                <p className="text-xs font-bold text-slate-900">1-Tap Auto-Tagging</p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                  Upload a garment photo and auto-fill name, category, color,
                  pattern, fit, warmth, and formality in 2 seconds.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3">
                <span className="mb-2 flex h-8 w-8 items-center justify-center rounded-xl bg-white text-indigo-600 shadow-sm">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                </span>
                <p className="text-xs font-bold text-slate-900">
                  AI Stylist Daily Pick
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                  Get outfit suggestions tailored to your body profile, undertone,
                  and weather.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3">
                <span className="mb-2 flex h-8 w-8 items-center justify-center rounded-xl bg-white text-indigo-600 shadow-sm">
                  <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                </span>
                <p className="text-xs font-bold text-slate-900">
                  Smart &ldquo;What to Buy&rdquo; Advice
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                  Personalized gap suggestions that multiply combinations with
                  clothes you already own.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900">
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                aria-hidden="true"
              />
              <p className="italic">
                PackWise already works 100% free without a key using smart built-in
                rules. This is purely an optional upgrade.
              </p>
            </div>
          </section>

          {/* Section 2: Cost, Safety & Privacy in Plain English */}
          <section aria-labelledby="guide-section-2" className="space-y-3">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">
                Section 2
              </span>
              <h3 id="guide-section-2" className="text-sm font-bold text-slate-900">
                Cost, Safety &amp; Privacy in Plain English
              </h3>
            </div>

            <div className="space-y-2">
              <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <Wallet className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 text-xs">
                  <p className="font-bold text-slate-900">
                    ₹0 Free Tier (No Card Required)
                  </p>
                  <p className="mt-0.5 leading-relaxed text-slate-600">
                    Use Google AI Studio&apos;s Free Tier without adding a
                    credit/debit card — Google cannot charge you. If you hit a
                    short rate limit, it just pauses briefly.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 text-xs">
                  <p className="font-bold text-slate-900">
                    Stored Only on Your Phone/Browser
                  </p>
                  <p className="mt-0.5 leading-relaxed text-slate-600">
                    PackWise has no server. Your key stays strictly on this device
                    and is automatically stripped out of{' '}
                    <code className="rounded bg-slate-100 px-1 py-0.5 text-[11px] font-medium">
                      .zip
                    </code>{' '}
                    backups.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                  <Camera className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 text-xs">
                  <p className="font-bold text-slate-900">Zero Selfies Uploaded</p>
                  <p className="mt-0.5 leading-relaxed text-slate-600">
                    Outfit &amp; shopping prompts send only lightweight text tags.
                    Photo auto-tagging sends only that single garment photo, and
                    only when you tap the button.{' '}
                    <span className="italic text-slate-500">
                      (Honest note: Google&apos;s Free Tier may use submitted
                      prompts/garment photos to improve Google&apos;s services,
                      which is why PackWise never asks for personal selfies.)
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 text-xs">
                  <p className="font-bold text-slate-900">Remove in 1 Tap</p>
                  <p className="mt-0.5 leading-relaxed text-slate-600">
                    Clear or replace your key anytime in Settings.
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Section 3: 4-Step Visual Setup Walkthrough */}
          <section aria-labelledby="guide-section-3" className="space-y-3">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">
                Section 3
              </span>
              <h3 id="guide-section-3" className="text-sm font-bold text-slate-900">
                4-Step Visual Setup Walkthrough
              </h3>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {/* Step 1 */}
              <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3">
                <Step1OpenStudioSvg />
                <div className="space-y-1.5">
                  <p className="flex items-center gap-2 text-xs font-bold text-slate-900">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-[10px] font-bold text-white">
                      1
                    </span>
                    <span>Open Google AI Studio</span>
                  </p>
                  <p className="text-[11px] leading-relaxed text-slate-600">
                    Sign in with your regular Google account.
                  </p>
                  <a
                    href="https://aistudio.google.com/apikey"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-indigo-700"
                  >
                    <span>Open aistudio.google.com/apikey</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>
              </div>

              {/* Step 2 */}
              <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3">
                <Step2CreateKeySvg />
                <div className="space-y-1">
                  <p className="flex items-center gap-2 text-xs font-bold text-slate-900">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-[10px] font-bold text-white">
                      2
                    </span>
                    <span>Create Your Free Key</span>
                  </p>
                  <p className="text-[11px] leading-relaxed text-slate-600">
                    Tap &lsquo;Create API key&rsquo; (or &lsquo;Get API
                    key&rsquo;). Skip any billing or credit-card prompts to stay
                    strictly on the ₹0 Free Tier.
                  </p>
                </div>
              </div>

              {/* Step 3 */}
              <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3">
                <Step3CopyKeySvg />
                <div className="space-y-1">
                  <p className="flex items-center gap-2 text-xs font-bold text-slate-900">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-[10px] font-bold text-white">
                      3
                    </span>
                    <span>Copy the Key</span>
                  </p>
                  <p className="text-[11px] leading-relaxed text-slate-600">
                    Click Copy on the code that starts with{' '}
                    <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[10px] font-semibold text-slate-800">
                      AIza...
                    </code>
                    .
                  </p>
                </div>
              </div>

              {/* Step 4 */}
              <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3">
                <Step4PastePackWiseSvg />
                <div className="space-y-1">
                  <p className="flex items-center gap-2 text-xs font-bold text-slate-900">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-[10px] font-bold text-white">
                      4
                    </span>
                    <span>Paste &amp; Test in PackWise</span>
                  </p>
                  <p className="text-[11px] leading-relaxed text-slate-600">
                    Paste it into PackWise Settings → AI Stylist, tap Save, then
                    tap Test Connection to confirm the green checkmark.
                  </p>
                </div>
              </div>
            </div>

            <p className="rounded-xl bg-slate-50 px-3 py-2 text-[11px] italic text-slate-500">
              Google occasionally updates button positions — if the screen looks
              slightly different, look for &lsquo;Get API key&rsquo; or
              &lsquo;Create API key&rsquo; in the menu.
            </p>
          </section>
        </div>

        {/* Footer CTA */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/70 px-5 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => {
              onClose()
              onGoToSettings()
            }}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 sm:flex-none"
          >
            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{ctaLabel}</span>
          </button>
        </div>
      </div>
    </div>
  )
}
