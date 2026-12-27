import {
  getGarmentFit,
  getGarmentPattern,
  type Garment,
  type GarmentColor,
} from '../db/wardrobeDb'
import type { StyleProfile } from '../utils/settingsStore'

const NEUTRAL_COLORS = new Set<GarmentColor>([
  'white',
  'black',
  'grey',
  'navy',
  'beige',
  'brown',
])

const EARTH_COLORS = new Set<GarmentColor>(['beige', 'brown', 'olive'])

const LOUD_ACCENTS = new Set<GarmentColor>(['blue', 'burgundy', 'green', 'olive'])

const STRONG_ACCENTS = new Set<GarmentColor>(['burgundy', 'green'])

const WARM_UNDERTONE_COLORS = new Set<GarmentColor>([
  'olive',
  'beige',
  'brown',
  'burgundy',
  'white',
])

const COOL_UNDERTONE_COLORS = new Set<GarmentColor>([
  'navy',
  'grey',
  'blue',
  'black',
  'white',
])

const DEEP_SKIN_POP_COLORS = new Set<GarmentColor>([
  'white',
  'beige',
  'blue',
  'olive',
])

const LIGHT_SKIN_RICH_COLORS = new Set<GarmentColor>([
  'navy',
  'burgundy',
  'olive',
  'black',
  'green',
])

const MEDIUM_SKIN_FLATTERING_COLORS = new Set<GarmentColor>([
  'olive',
  'burgundy',
  'brown',
  'beige',
  'white',
  'navy',
])

const LIGHT_COLORS = new Set<GarmentColor>(['white', 'beige'])
const DARK_COLORS = new Set<GarmentColor>([
  'black',
  'navy',
  'brown',
  'burgundy',
  'olive',
])
const STRUCTURED_DARK_NEUTRALS = new Set<GarmentColor>([
  'black',
  'navy',
  'grey',
  'brown',
  'olive',
])

export interface HarmonyResult {
  score: number
  colorNote: string
}

export interface CompleteOutfitScore {
  score: number
  note: string
}

export type ScoreableGarment = Pick<Garment, 'category' | 'primaryColor'> &
  Partial<Pick<Garment, 'pattern' | 'fit' | 'formality'>>

function colorBucket(color: GarmentColor): 'light' | 'dark' | 'mid' {
  if (LIGHT_COLORS.has(color)) return 'light'
  if (DARK_COLORS.has(color)) return 'dark'
  return 'mid'
}

export function isNeutralColor(color: GarmentColor): boolean {
  return NEUTRAL_COLORS.has(color)
}

export function scoreOutfitHarmony(
  garments: readonly Pick<Garment, 'category' | 'primaryColor'>[],
): HarmonyResult {
  if (garments.length === 0) {
    return { score: 0, colorNote: 'No pieces selected' }
  }
  if (garments.length === 1) {
    return { score: 80, colorNote: 'Solo staple' }
  }

  let score = 82
  const notes: { priority: number; text: string }[] = []

  const tops = garments.filter((g) => g.category === 'top')
  const bottoms = garments.filter((g) => g.category === 'bottom')
  const outerwear = garments.filter((g) => g.category === 'outerwear')
  const upperLayers = [...tops, ...outerwear]
  const allColors = garments.map((g) => g.primaryColor)
  const uniqueColors = new Set(allColors)

  // Check black + navy clash directly between primary top/outerwear and bottom.
  const hasWhiteBreaker =
    allColors.includes('white') || allColors.includes('beige') || allColors.includes('grey')
  const topBottomBlackNavy =
    (tops.some((t) => t.primaryColor === 'black') &&
      bottoms.some((b) => b.primaryColor === 'navy')) ||
    (tops.some((t) => t.primaryColor === 'navy') &&
      bottoms.some((b) => b.primaryColor === 'black'))
  const outerBottomBlackNavy =
    !topBottomBlackNavy &&
    ((outerwear.some((o) => o.primaryColor === 'black') &&
      bottoms.some((b) => b.primaryColor === 'navy')) ||
      (outerwear.some((o) => o.primaryColor === 'navy') &&
        bottoms.some((b) => b.primaryColor === 'black')))

  if (topBottomBlackNavy) {
    score -= hasWhiteBreaker ? 10 : 22
    notes.push({
      priority: 10,
      text: hasWhiteBreaker
        ? 'Dark contrast softened by neutral'
        : 'Black + navy clash — try lighter layer',
    })
  } else if (outerBottomBlackNavy) {
    score -= hasWhiteBreaker ? 4 : 12
    if (!hasWhiteBreaker) {
      notes.push({ priority: 8, text: 'Black + navy outer pairing' })
    }
  }

  // Distinct non-neutral accents competing with each other.
  const distinctLoudAccents = [...uniqueColors].filter((c) => LOUD_ACCENTS.has(c))
  const distinctStrongAccents = [...uniqueColors].filter((c) => STRONG_ACCENTS.has(c))
  if (distinctStrongAccents.length >= 2) {
    score -= 24
    notes.push({ priority: 9, text: 'Competing bold accents' })
  } else if (distinctLoudAccents.length >= 2) {
    // Olive + blue denim works okay, so soften penalty when olive anchors denim.
    const oliveAndBlueOnly =
      distinctLoudAccents.length === 2 &&
      distinctLoudAccents.includes('olive') &&
      distinctLoudAccents.includes('blue')
    if (oliveAndBlueOnly) {
      score += 4
      notes.push({ priority: 6, text: 'Earth-tone anchor' })
    } else {
      score -= 16
      notes.push({ priority: 8, text: 'Two loud accents together' })
    }
  }

  // Unknown color mild uncertainty.
  if (uniqueColors.has('other')) {
    score -= 2
  }

  // Positive harmonies.
  const coreUnique = new Set(
    [...upperLayers, ...bottoms].map((g) => g.primaryColor),
  )

  if (coreUnique.size === 1 && uniqueColors.size <= 2) {
    score += 12
    notes.push({ priority: 7, text: 'Monochrome clean' })
  } else {
    const allNeutral = allColors.every((c) => isNeutralColor(c))
    const hasLightNeutral =
      uniqueColors.has('white') || uniqueColors.has('beige') || uniqueColors.has('grey')
    const hasDarkAnchor =
      uniqueColors.has('black') || uniqueColors.has('navy') || uniqueColors.has('brown')
    const earthCount = [...uniqueColors].filter((c) => EARTH_COLORS.has(c)).length

    if (earthCount >= 2 && !notes.some((n) => n.priority >= 8)) {
      score += 11
      notes.push({ priority: 7, text: 'Earth-tone anchor' })
    } else if (hasLightNeutral && hasDarkAnchor && uniqueColors.size <= 4) {
      score += 12
      notes.push({ priority: 6, text: 'Crisp neutral contrast' })
    } else if (allNeutral) {
      score += 9
      notes.push({ priority: 5, text: 'Clean neutral base' })
    } else if (distinctLoudAccents.length === 1 && allColors.some((c) => isNeutralColor(c))) {
      score += 10
      notes.push({ priority: 6, text: 'Balanced accent + neutral' })
    } else if (coreUnique.size <= 2) {
      score += 6
      notes.push({ priority: 4, text: 'Tonal layered look' })
    }
  }

  const clamped = Math.max(0, Math.min(100, Math.round(score)))
  const bestNote =
    notes.sort((a, b) => b.priority - a.priority)[0]?.text ?? 'Balanced classic palette'

  return { score: clamped, colorNote: bestNote }
}

/**
 * Full stylist scorer combining color harmony, undertone/contrast alignment,
 * pattern-clash guarding, and silhouette/body-proportion rules.
 * Safe for legacy garments missing `pattern`, `fit`, or `formality`.
 */
export function scoreOutfitComplete(
  garments: readonly ScoreableGarment[],
  styleProfile?: Partial<StyleProfile>,
): CompleteOutfitScore {
  if (garments.length === 0) {
    return { score: 0, note: 'No pieces selected' }
  }
  if (garments.length === 1) {
    return { score: 80, note: 'Solo staple' }
  }

  const harmony = scoreOutfitHarmony(garments)
  let score = harmony.score
  const notes: { priority: number; text: string }[] = [
    { priority: 5, text: harmony.colorNote },
  ]

  // Preserve high-priority clash warnings from base color harmony.
  const hasBaseClash =
    harmony.colorNote.includes('clash') || harmony.colorNote.includes('Competing')
  if (hasBaseClash) {
    notes.push({ priority: 10, text: harmony.colorNote })
  } else if (harmony.colorNote.includes('Two loud accents')) {
    notes.push({ priority: 9, text: harmony.colorNote })
  }

  const tops = garments.filter((g) => g.category === 'top')
  const bottoms = garments.filter((g) => g.category === 'bottom')
  const outerwear = garments.filter((g) => g.category === 'outerwear')
  const upperFaceItems = [...tops, ...outerwear]
  const primaryTop = tops[0]
  const primaryBottom = bottoms[0]

  // 1. Undertone alignment (check items worn near face).
  const undertone = styleProfile?.skinUndertone ?? 'unsure'
  if (undertone === 'warm' && upperFaceItems.some((g) => WARM_UNDERTONE_COLORS.has(g.primaryColor))) {
    score += 5
    notes.push({ priority: 6, text: 'Flatters warm undertone' })
  } else if (
    undertone === 'cool' &&
    upperFaceItems.some((g) => COOL_UNDERTONE_COLORS.has(g.primaryColor))
  ) {
    score += 5
    notes.push({ priority: 6, text: 'Flatters cool undertone' })
  }

  // Skin tone alignment for tops/outerwear near the face.
  const skinTone = styleProfile?.skinTone ?? 'unsure'
  if (skinTone === 'deep' || skinTone === 'rich_brown') {
    if (upperFaceItems.some((g) => DEEP_SKIN_POP_COLORS.has(g.primaryColor))) {
      score += 4
      notes.push({ priority: 5.5, text: 'Crisp pop against deep skin' })
    }
  } else if (skinTone === 'light' || skinTone === 'fair') {
    const hasDarkOuterwear = outerwear.some((o) => DARK_COLORS.has(o.primaryColor))
    if (tops.some((t) => t.primaryColor === 'beige') && !hasDarkOuterwear) {
      score -= 6
      notes.push({ priority: 7.5, text: 'Add dark layer to frame beige' })
    } else if (upperFaceItems.some((g) => LIGHT_SKIN_RICH_COLORS.has(g.primaryColor))) {
      score += 4
      notes.push({ priority: 5.5, text: 'Rich top frames fair skin' })
    }
  } else if (skinTone === 'medium' || skinTone === 'medium_deep') {
    if (upperFaceItems.some((g) => MEDIUM_SKIN_FLATTERING_COLORS.has(g.primaryColor))) {
      score += 3
      notes.push({ priority: 5.5, text: 'Flatters medium skin tone' })
    }
  }

  // Contrast pairing check between primary upper piece and primary bottom.
  const contrastAnchor = primaryTop ?? outerwear[0]
  let isCrispContrast = false
  let isTonalPairing = false
  if (contrastAnchor && primaryBottom) {
    const upperBucket = colorBucket(contrastAnchor.primaryColor)
    const lowerBucket = colorBucket(primaryBottom.primaryColor)
    isCrispContrast =
      (upperBucket === 'light' && lowerBucket === 'dark') ||
      (upperBucket === 'dark' && lowerBucket === 'light')
    isTonalPairing = upperBucket === lowerBucket && !hasBaseClash
  }

  const contrastPref = styleProfile?.contrastLevel ?? 'unsure'
  if (contrastPref === 'high' && isCrispContrast) {
    score += 6
    notes.push({ priority: 7, text: 'Crisp high-contrast frame' })
  } else if (contrastPref === 'low' && isTonalPairing) {
    score += 6
    notes.push({ priority: 7, text: 'Tonal low-contrast harmony' })
  }

  // 2. Pattern-clash guard.
  const patternedItems = garments.filter((g) => getGarmentPattern(g) !== 'solid')
  const solidCount = garments.length - patternedItems.length
  if (patternedItems.length >= 2) {
    score -= 25
    notes.push({ priority: 12, text: 'Pattern clash — pair with solid' })
  } else if (patternedItems.length === 1 && solidCount >= 1) {
    score += 5
    notes.push({ priority: 6, text: 'Pattern anchored by solids' })
  }

  // 3. Silhouette & body-proportion math.
  const isActiveOutfit =
    (primaryTop?.formality === 'active' || primaryBottom?.formality === 'active') &&
    garments.every((g) => g.formality === undefined || g.formality === 'active' || g.formality === 'casual')

  if (primaryTop && primaryBottom) {
    const topFit = getGarmentFit(primaryTop)
    const bottomFit = getGarmentFit(primaryBottom)

    const balancedRelaxedTop =
      topFit === 'relaxed' && (bottomFit === 'slim' || bottomFit === 'regular')
    const balancedSlimTop =
      (topFit === 'slim' || topFit === 'tailored') &&
      (bottomFit === 'regular' || bottomFit === 'relaxed')

    if (balancedRelaxedTop || balancedSlimTop) {
      score += 6
      notes.push({ priority: 6, text: 'Balanced silhouette' })
    } else if (topFit === 'relaxed' && bottomFit === 'relaxed' && !isActiveOutfit) {
      score -= 8
      notes.push({ priority: 8, text: 'Relaxed top + bottom — balance fit' })
    }

    const heightBracket = styleProfile?.heightBracket ?? 'unsure'
    if (heightBracket === 'under_170' && isTonalPairing) {
      score += 6
      notes.push({ priority: 7.5, text: 'Elongating tonal column' })
    }

    const bodyShape = styleProfile?.bodyShape ?? 'unsure'
    if (
      bodyShape === 'athletic_broad' &&
      topFit !== 'relaxed' &&
      (bottomFit === 'regular' || bottomFit === 'relaxed')
    ) {
      score += 5
      notes.push({ priority: 7, text: 'Balances broad shoulders' })
    } else if (
      bodyShape === 'broad_midsection' &&
      (outerwear.length > 0 || STRUCTURED_DARK_NEUTRALS.has(primaryTop.primaryColor))
    ) {
      score += 6
      notes.push({ priority: 7, text: 'Structured clean line' })
    } else if (bodyShape === 'slim_lean' && (outerwear.length > 0 || isCrispContrast)) {
      score += 6
      notes.push({ priority: 7, text: 'Adds visual structure' })
    }
  } else if (
    styleProfile?.bodyShape === 'broad_midsection' &&
    outerwear.length > 0
  ) {
    score += 5
    notes.push({ priority: 7, text: 'Structured clean line' })
  }

  const clamped = Math.max(0, Math.min(100, Math.round(score)))
  const bestNote =
    notes.sort((a, b) => b.priority - a.priority)[0]?.text ?? harmony.colorNote

  return { score: clamped, note: bestNote }
}
