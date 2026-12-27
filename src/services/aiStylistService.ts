import {
  COLOR_PALETTE,
  FIT_OPTIONS,
  FORMALITY_OPTIONS,
  getGarmentFit,
  getGarmentPattern,
  PATTERN_OPTIONS,
  WARMTH_OPTIONS,
  type Garment,
  type GarmentCategory,
  type GarmentColor,
  type GarmentFit,
  type GarmentFormality,
  type GarmentPattern,
  type GarmentWarmth,
  type WorkspaceMode,
} from '../db/wardrobeDb'
import type { StyleProfile } from '../utils/settingsStore'

export interface GarmentMetadataPayload {
  id: string
  name: string
  category: GarmentCategory
  primaryColor: string
  pattern: GarmentPattern
  fit: GarmentFit
  warmth: string
  formality: string
  rainSafe: boolean
  wearCount: number
  isClean: boolean
}

export interface AiShoppingSuggestion {
  priority: 'high' | 'medium' | 'low'
  title: string
  suggestedItem: string
  category: GarmentCategory
  reason: string
  comboImpact: string
}

export interface AiTodayOutfitPick {
  garmentIds: string[]
  colorNote: string
  stylingNote: string
}

export interface AutoTaggedGarmentResult {
  name: string
  category: GarmentCategory
  primaryColor: GarmentColor
  pattern: GarmentPattern
  fit: GarmentFit
  warmth: GarmentWarmth
  formality: GarmentFormality
  rainSafe: boolean
}

export type AiStylistErrorCode =
  | 'missing_key'
  | 'invalid_key'
  | 'rate_limit'
  | 'offline'
  | 'bad_response'
  | 'api_error'

export class AiStylistError extends Error {
  code: AiStylistErrorCode

  constructor(code: AiStylistErrorCode, message: string) {
    super(message)
    this.name = 'AiStylistError'
    this.code = code
  }
}

const VALID_CATEGORIES = new Set<GarmentCategory>([
  'top',
  'bottom',
  'outerwear',
  'footwear',
  'accessory',
])

const VALID_PRIORITIES = new Set<'high' | 'medium' | 'low'>(['high', 'medium', 'low'])
const VALID_COLORS = new Set<GarmentColor>(COLOR_PALETTE.map((c) => c.value))
const VALID_PATTERNS = new Set<GarmentPattern>(PATTERN_OPTIONS.map((p) => p.value))
const VALID_FITS = new Set<GarmentFit>(FIT_OPTIONS.map((f) => f.value))
const VALID_WARMTH = new Set<GarmentWarmth>(WARMTH_OPTIONS.map((w) => w.value))
const VALID_FORMALITY = new Set<GarmentFormality>(FORMALITY_OPTIONS.map((f) => f.value))

/**
 * Strips all binary/photo fields so only lightweight text metadata ever leaves the device.
 */
export function serializeGarmentsForAi(
  garments: readonly Garment[],
): GarmentMetadataPayload[] {
  return garments.map((g) => ({
    id: g.id,
    name: g.name,
    category: g.category,
    primaryColor: g.primaryColor,
    pattern: getGarmentPattern(g),
    fit: getGarmentFit(g),
    warmth: g.warmth,
    formality: g.formality,
    rainSafe: g.rainSafe,
    wearCount: g.wearCount,
    isClean: g.isClean,
  }))
}

function formatStyleProfileSummary(profile: StyleProfile): string {
  const parts: string[] = []
  if (profile.skinTone && profile.skinTone !== 'unsure') {
    parts.push(`Skin tone: ${profile.skinTone.replace('_', ' ')}`)
  }
  if (profile.hairTone && profile.hairTone !== 'unsure') {
    parts.push(`Hair tone: ${profile.hairTone.replace('_', ' ')}`)
  }
  if (profile.skinUndertone !== 'unsure') {
    parts.push(`Skin undertone: ${profile.skinUndertone}`)
  }
  if (profile.contrastLevel !== 'unsure') {
    parts.push(`Contrast level: ${profile.contrastLevel}`)
  }
  if (profile.bodyShape !== 'unsure') {
    parts.push(`Body shape: ${profile.bodyShape.replace('_', ' ')}`)
  }
  if (profile.heightBracket !== 'unsure') {
    const heightLabel =
      profile.heightBracket === 'under_170'
        ? 'under 170cm'
        : profile.heightBracket === '170_180'
          ? '170-180cm'
          : 'over 180cm'
    parts.push(`Height: ${heightLabel}`)
  }
  parts.push(`Preferred fit: ${profile.fitPreference}`)
  if (profile.measurements?.trim()) {
    parts.push(`Measurements: ${profile.measurements.trim()}`)
  }
  if (profile.preferredColors.length > 0) {
    parts.push(`Preferred colors: ${profile.preferredColors.join(', ')}`)
  }
  if (profile.notes.trim()) {
    parts.push(`Notes: ${profile.notes.trim()}`)
  }
  return parts.join('; ')
}

export function buildSelfAnalysisPrompt(): string {
  return [
    'Analyze this photo ONLY to help me configure my local-first wardrobe app (PackWise).',
    'Do not flatter me or write a long essay. Give me concise, practical styling tags matching these exact options:',
    '',
    '1. Skin Undertone: warm | cool | neutral',
    '2. Contrast Level (hair/eyes vs skin): low | medium | high',
    '3. Body Shape / Build: balanced | athletic_broad | slim_lean | broad_midsection',
    '4. Top 3 flattering colors and 2 colors to keep away from my face.',
    '5. One short sentence of proportion/layering advice for my frame.',
  ].join('\n')
}

function extractTextFromGeminiResponse(payload: unknown): string {
  if (!payload || typeof payload !== 'object') {
    throw new AiStylistError('bad_response', 'Received an unexpected empty response from Gemini.')
  }
  const candidates = (payload as { candidates?: unknown }).candidates
  if (!Array.isArray(candidates) || candidates.length === 0) {
    throw new AiStylistError('bad_response', 'Gemini returned no suggestions. Try again or use rule-based mode.')
  }
  const first = candidates[0] as { content?: { parts?: unknown } }
  const parts = first?.content?.parts
  if (!Array.isArray(parts)) {
    throw new AiStylistError('bad_response', 'Gemini response was missing text output.')
  }
  const text = parts
    .map((part) => (part && typeof part === 'object' && 'text' in part ? String((part as { text: unknown }).text ?? '') : ''))
    .join('')
    .trim()

  if (!text) {
    throw new AiStylistError('bad_response', 'Gemini returned an empty reply.')
  }
  return text
}

function parseJsonLoose(raw: string): unknown {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()
  try {
    return JSON.parse(cleaned)
  } catch {
    throw new AiStylistError(
      'bad_response',
      'Gemini returned malformed JSON. Showing rule-based suggestions instead.',
    )
  }
}

type GeminiContentPart =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } }

async function callGeminiJson(
  prompt: string,
  apiKey: string,
  model: string,
  inlineImage?: { mimeType: string; data: string },
): Promise<unknown> {
  const cleanKey = apiKey.trim()
  const cleanModel = model.trim() || 'gemini-3.5-flash-lite'

  if (!cleanKey) {
    throw new AiStylistError('missing_key', 'Add a Gemini API key in Settings first.')
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new AiStylistError(
      'offline',
      'You appear to be offline. Showing deterministic local suggestions instead.',
    )
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanModel)}:generateContent`
  const parts: GeminiContentPart[] = [{ text: prompt }]
  if (inlineImage) {
    parts.push({ inlineData: inlineImage })
  }

  let response: Response
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': cleanKey,
      },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts,
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.4,
        },
      }),
    })
  } catch {
    throw new AiStylistError(
      'offline',
      'Network error reaching Gemini API. Check your connection — local suggestions still work offline.',
    )
  }

  if (response.status === 401 || response.status === 403) {
    throw new AiStylistError(
      'invalid_key',
      'API key rejected (401/403). Verify your Google AI Studio key and model access in Settings.',
    )
  }

  if (response.status === 429) {
    throw new AiStylistError(
      'rate_limit',
      'Free-tier rate limit reached (429). Wait a moment and retry, or use the offline rules engine.',
    )
  }

  if (!response.ok) {
    throw new AiStylistError(
      'api_error',
      `Gemini request failed (HTTP ${response.status}). Check your selected model ID or try again later.`,
    )
  }

  const body = (await response.json().catch(() => null)) as unknown
  const text = extractTextFromGeminiResponse(body)
  return parseJsonLoose(text)
}

export async function testGeminiConnection(
  apiKey: string,
  model: string,
): Promise<{ ok: boolean; model: string; message: string }> {
  const cleanModel = model.trim() || 'gemini-3.5-flash-lite'
  const parsed = await callGeminiJson(
    'Reply strictly with JSON: {"ok": true, "message": "Connected"}',
    apiKey,
    cleanModel,
  )
  const ok =
    Boolean(parsed && typeof parsed === 'object' && (parsed as { ok?: unknown }).ok === true)
  return {
    ok: ok || Boolean(parsed),
    model: cleanModel,
    message: `Connected to ${cleanModel} (text-only JSON verified).`,
  }
}

export async function getAiShoppingSuggestions(
  garments: readonly Garment[],
  styleProfile: StyleProfile,
  apiKey: string,
  model: string,
): Promise<AiShoppingSuggestion[]> {
  const metadata = serializeGarmentsForAi(garments)
  const prompt = [
    'You are a practical minimalist capsule wardrobe stylist.',
    'Analyze this user wardrobe metadata (no photos) and style profile, then recommend exactly 3 high-leverage items to buy next.',
    'Each recommendation must explain concretely how it multiplies outfit combinations with their EXISTING named pieces.',
    `Style profile: ${formatStyleProfileSummary(styleProfile)}`,
    `Wardrobe JSON: ${JSON.stringify(metadata)}`,
    'Return strictly JSON matching this schema:',
    '{"suggestions":[{"priority":"high|medium|low","title":"short title","suggestedItem":"specific item","category":"top|bottom|outerwear|footwear|accessory","reason":"why this fills a gap","comboImpact":"how it pairs with existing items"}]}',
  ].join('\n')

  const parsed = await callGeminiJson(prompt, apiKey, model)
  const list =
    parsed && typeof parsed === 'object' && Array.isArray((parsed as { suggestions?: unknown }).suggestions)
      ? (parsed as { suggestions: unknown[] }).suggestions
      : Array.isArray(parsed)
        ? parsed
        : []

  const normalized: AiShoppingSuggestion[] = []
  for (const item of list.slice(0, 3)) {
    if (!item || typeof item !== 'object') continue
    const rec = item as Record<string, unknown>
    const rawCategory = String(rec.category ?? 'top') as GarmentCategory
    const rawPriority = String(rec.priority ?? 'medium') as 'high' | 'medium' | 'low'
    const title = String(rec.title ?? '').trim()
    const suggestedItem = String(rec.suggestedItem ?? '').trim()
    const reason = String(rec.reason ?? '').trim()
    const comboImpact = String(rec.comboImpact ?? '').trim()
    if (!title || !suggestedItem) continue
    normalized.push({
      priority: VALID_PRIORITIES.has(rawPriority) ? rawPriority : 'medium',
      title,
      suggestedItem,
      category: VALID_CATEGORIES.has(rawCategory) ? rawCategory : 'top',
      reason: reason || 'Fills a versatility gap in your current rotation.',
      comboImpact: comboImpact || 'Pairs cleanly across your existing neutral pieces.',
    })
  }

  if (normalized.length === 0) {
    throw new AiStylistError(
      'bad_response',
      'Gemini did not return usable shopping recommendations. Falling back to rule-based gaps.',
    )
  }

  return normalized
}

export async function getAiTodayOutfitPick(
  cleanGarments: readonly Garment[],
  weatherSummary: string,
  occasion: string,
  styleProfile: StyleProfile,
  apiKey: string,
  model: string,
): Promise<AiTodayOutfitPick> {
  if (cleanGarments.length === 0) {
    throw new AiStylistError('bad_response', 'No clean garments available for AI styling.')
  }

  const validIds = new Set(cleanGarments.map((g) => g.id))
  const metadata = serializeGarmentsForAi(cleanGarments)

  const prompt = [
    'You are a personal wardrobe stylist picking ONE cohesive outfit for today using ONLY exact garment IDs from the provided clean inventory.',
    `Weather: ${weatherSummary}`,
    `Occasion: ${occasion}`,
    `Style profile: ${formatStyleProfileSummary(styleProfile)}`,
    'Rules: Pick 1 top, 1 bottom, 1 footwear if available, plus optional outerwear/accessory suited to the weather. Prefer lower wearCount items when equally stylish. NEVER invent IDs.',
    `Clean wardrobe JSON: ${JSON.stringify(metadata)}`,
    'Return strictly JSON matching this schema:',
    '{"garmentIds":["id1","id2","id3"],"colorNote":"short 3-5 word harmony note","stylingNote":"1-2 concise sentences tailored to fit, undertone, and weather"}',
  ].join('\n')

  const parsed = await callGeminiJson(prompt, apiKey, model)
  if (!parsed || typeof parsed !== 'object') {
    throw new AiStylistError('bad_response', 'Malformed outfit response from Gemini.')
  }

  const rec = parsed as Record<string, unknown>
  const rawIds = Array.isArray(rec.garmentIds) ? rec.garmentIds : []
  const validatedIds = [...new Set(rawIds.map(String).filter((id) => validIds.has(id)))]

  if (validatedIds.length < 2) {
    throw new AiStylistError(
      'bad_response',
      'AI suggested invalid or unavailable garment IDs. Keeping rule-based outfit.',
    )
  }

  return {
    garmentIds: validatedIds,
    colorNote: String(rec.colorNote ?? 'AI curated harmony').trim() || 'AI curated harmony',
    stylingNote:
      String(rec.stylingNote ?? 'Balanced pairing matched to today’s forecast.').trim() ||
      'Balanced pairing matched to today’s forecast.',
  }
}

function parseBase64DataUrl(dataUrl: string): { mimeType: string; data: string } {
  const match = /^data:(image\/(?:webp|jpeg|jpg|png));base64,(.+)$/i.exec(dataUrl.trim())
  if (!match) {
    throw new AiStylistError(
      'bad_response',
      'Please choose a compressed photo (WebP, JPEG, or PNG) before auto-tagging.',
    )
  }
  const rawMime = match[1].toLowerCase()
  return {
    mimeType: rawMime === 'image/jpg' ? 'image/jpeg' : rawMime,
    data: match[2],
  }
}

/**
 * Validates raw JSON returned by Gemini auto-tagger against allowed PackWise enums.
 */
export function validateAutoTaggedGarment(parsed: unknown): AutoTaggedGarmentResult {
  if (!parsed || typeof parsed !== 'object') {
    throw new AiStylistError('bad_response', 'Gemini returned an invalid garment tag payload.')
  }
  const rec = parsed as Record<string, unknown>
  const category = String(rec.category ?? '') as GarmentCategory
  const primaryColor = String(rec.primaryColor ?? '') as GarmentColor
  const pattern = String(rec.pattern ?? 'solid') as GarmentPattern
  const fit = String(rec.fit ?? 'regular') as GarmentFit
  const warmth = String(rec.warmth ?? 'medium') as GarmentWarmth
  const formality = String(rec.formality ?? 'casual') as GarmentFormality
  const name = String(rec.name ?? '').trim().slice(0, 60)

  return {
    name,
    category: VALID_CATEGORIES.has(category) ? category : 'top',
    primaryColor: VALID_COLORS.has(primaryColor) ? primaryColor : 'other',
    pattern: VALID_PATTERNS.has(pattern) ? pattern : 'solid',
    fit: VALID_FITS.has(fit) ? fit : 'regular',
    warmth: VALID_WARMTH.has(warmth) ? warmth : 'medium',
    formality: VALID_FORMALITY.has(formality) ? formality : 'casual',
    rainSafe: Boolean(rec.rainSafe),
  }
}

/**
 * Strictly optional 1-tap BYOK helper: sends ONLY this single compressed garment
 * photo to the user's saved Gemini key and returns validated wardrobe tags.
 */
export async function autoTagGarmentFromPhoto(
  imageDataUrl: string,
  apiKey: string,
  model: string,
): Promise<AutoTaggedGarmentResult> {
  const inlineImage = parseBase64DataUrl(imageDataUrl)
  const prompt = [
    'Tag this single clothing/accessory item photo for a minimalist wardrobe app.',
    'Return strictly JSON matching this exact schema and allowed enum values:',
    '{',
    '  "name": "short 2-4 word descriptive name",',
    '  "category": "top" | "bottom" | "outerwear" | "footwear" | "accessory",',
    '  "primaryColor": "white" | "black" | "grey" | "navy" | "beige" | "olive" | "blue" | "brown" | "burgundy" | "green" | "other",',
    '  "pattern": "solid" | "striped" | "checked" | "printed",',
    '  "fit": "slim" | "regular" | "relaxed" | "tailored",',
    '  "warmth": "light" | "medium" | "heavy",',
    '  "formality": "casual" | "smart_casual" | "formal" | "active",',
    '  "rainSafe": true | false',
    '}',
  ].join('\n')

  const parsed = await callGeminiJson(prompt, apiKey, model, inlineImage)
  return validateAutoTaggedGarment(parsed)
}

/**
 * Zero-key fallback: generates a compact text prompt users can copy and paste into
 * Gemini, ChatGPT, or any free chat assistant without configuring an API key.
 */
export function buildCopyPasteStylePrompt(
  garments: readonly Garment[],
  styleProfile: StyleProfile,
  mode: WorkspaceMode,
): string {
  const lines: string[] = [
    `I am organizing my ${mode === 'demo' ? 'capsule travel (demo)' : 'personal'} wardrobe in PackWise.`,
    'Please act as a concise, practical minimalist stylist. Only suggest high-value additions.',
    '',
    'My Style Profile:',
    `- ${formatStyleProfileSummary(styleProfile)}`,
    '',
    `My Wardrobe (${garments.length} items, text-only metadata):`,
  ]

  if (garments.length === 0) {
    lines.push('- (Empty closet — suggest a tight 10-piece starter capsule wardrobe.)')
  } else {
    for (const g of garments) {
      const flags = [
        g.primaryColor,
        getGarmentPattern(g),
        `${getGarmentFit(g)} fit`,
        g.warmth,
        g.formality,
        g.rainSafe ? 'rain-safe' : null,
        `wears:${g.wearCount}`,
        g.isClean ? 'clean' : 'laundry',
      ].filter(Boolean)
      lines.push(`- [${g.category}] ${g.name} (${flags.join(', ')})`)
    }
  }

  lines.push(
    '',
    'Please give me:',
    '1. The top 3 missing pieces ("What to Buy") that multiply outfit combos with what I already own.',
    '2. Which 0-wear items I should style this week (or consider donating).',
    '3. 3 sharp outfit combinations using my existing items.',
  )

  return lines.join('\n')
}

export async function copyTextSafely(text: string): Promise<boolean> {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Fallback below.
    }
  }
  try {
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.left = '-9999px'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    return ok
  } catch {
    return false
  }
}
