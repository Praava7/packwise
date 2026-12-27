import { Droplets, Snowflake, Sun, Thermometer } from 'lucide-react'
import {
  CATEGORY_OPTIONS,
  COLOR_PALETTE,
  FIT_OPTIONS,
  FORMALITY_OPTIONS,
  PATTERN_OPTIONS,
  WARMTH_OPTIONS,
  type GarmentCategory,
  type GarmentColor,
  type GarmentFit,
  type GarmentFormality,
  type GarmentPattern,
  type GarmentWarmth,
} from '../db/wardrobeDb'

export interface GarmentTagValues {
  name: string
  category: GarmentCategory
  primaryColor: GarmentColor
  warmth: GarmentWarmth
  formality: GarmentFormality
  rainSafe: boolean
  pattern: GarmentPattern
  fit: GarmentFit
}

interface GarmentTagFormProps {
  value: GarmentTagValues
  onChange: (next: GarmentTagValues) => void
  namePlaceholder?: string
  colorAutoDetected?: boolean
  onColorManualChange?: () => void
}

export function WarmthIcon({
  warmth,
  className = 'h-3.5 w-3.5',
}: {
  warmth: GarmentWarmth
  className?: string
}) {
  if (warmth === 'light') {
    return <Sun className={`${className} text-amber-500`} aria-hidden="true" />
  }
  if (warmth === 'heavy') {
    return <Snowflake className={`${className} text-sky-500`} aria-hidden="true" />
  }
  return <Thermometer className={`${className} text-slate-500`} aria-hidden="true" />
}

const CHIP_BASE =
  'rounded-full px-3 py-1.5 text-xs font-medium transition-colors border'
const CHIP_ACTIVE = 'border-slate-900 bg-slate-900 text-white'
const CHIP_IDLE = 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'

export function GarmentTagForm({
  value,
  onChange,
  namePlaceholder = 'e.g. White Linen Shirt (optional)',
  colorAutoDetected = false,
  onColorManualChange,
}: GarmentTagFormProps) {
  const update = <K extends keyof GarmentTagValues>(
    key: K,
    nextVal: GarmentTagValues[K],
  ) => onChange({ ...value, [key]: nextVal })

  return (
    <div className="space-y-4">
      <div>
        <label
          htmlFor="garment-name-input"
          className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500"
        >
          Name
        </label>
        <input
          id="garment-name-input"
          type="text"
          value={value.name}
          onChange={(e) => update('name', e.target.value)}
          placeholder={namePlaceholder}
          className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
        />
      </div>

      <div>
        <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
          Category
        </span>
        <div className="flex flex-wrap gap-1.5">
          {CATEGORY_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => update('category', opt.value)}
              className={`${CHIP_BASE} ${value.category === opt.value ? CHIP_ACTIVE : CHIP_IDLE}`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <div className="mb-1.5 flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Color
          </span>
          {colorAutoDetected && (
            <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 ring-1 ring-indigo-200">
              Auto-detected
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {COLOR_PALETTE.map((color) => {
            const active = value.primaryColor === color.value
            return (
              <button
                key={color.value}
                type="button"
                onClick={() => {
                  onColorManualChange?.()
                  update('primaryColor', color.value)
                }}
                aria-label={color.label}
                aria-pressed={active}
                title={color.label}
                className={`flex items-center gap-1.5 rounded-full border py-1 pl-1.5 pr-2.5 text-xs font-medium transition-all ${
                  active
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                }`}
              >
                <span
                  className="h-3.5 w-3.5 rounded-full"
                  style={{
                    backgroundColor: color.hex,
                    border: `1px solid ${color.borderHex ?? (active ? 'rgba(255,255,255,0.4)' : 'rgba(15,23,42,0.18)')}`,
                  }}
                />
                <span>{color.label}</span>
              </button>
            )
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
            Warmth
          </span>
          <div className="flex flex-wrap gap-1.5">
            {WARMTH_OPTIONS.map((opt) => {
              const active = value.warmth === opt.value
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => update('warmth', opt.value)}
                  className={`flex items-center gap-1 ${CHIP_BASE} ${active ? CHIP_ACTIVE : CHIP_IDLE}`}
                >
                  <WarmthIcon
                    warmth={opt.value}
                    className={`h-3.5 w-3.5 ${active ? '!text-white' : ''}`}
                  />
                  <span>{opt.label}</span>
                </button>
              )
            })}
          </div>
        </div>

        <div>
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
            Rain-Safe
          </span>
          <button
            type="button"
            onClick={() => update('rainSafe', !value.rainSafe)}
            aria-pressed={value.rainSafe}
            className={`flex items-center gap-1.5 ${CHIP_BASE} ${
              value.rainSafe
                ? 'border-sky-600 bg-sky-600 text-white'
                : CHIP_IDLE
            }`}
          >
            <Droplets className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{value.rainSafe ? 'Rain-Safe' : 'Not Rain-Safe'}</span>
          </button>
        </div>
      </div>

      <div>
        <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
          Formality
        </span>
        <div className="flex flex-wrap gap-1.5">
          {FORMALITY_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => update('formality', opt.value)}
              className={`${CHIP_BASE} ${value.formality === opt.value ? CHIP_ACTIVE : CHIP_IDLE}`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
            Pattern
          </span>
          <div className="flex flex-wrap gap-1.5">
            {PATTERN_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => update('pattern', opt.value)}
                aria-pressed={value.pattern === opt.value}
                className={`${CHIP_BASE} ${value.pattern === opt.value ? CHIP_ACTIVE : CHIP_IDLE}`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
            Fit
          </span>
          <div className="flex flex-wrap gap-1.5">
            {FIT_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => update('fit', opt.value)}
                aria-pressed={value.fit === opt.value}
                className={`${CHIP_BASE} ${value.fit === opt.value ? CHIP_ACTIVE : CHIP_IDLE}`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
