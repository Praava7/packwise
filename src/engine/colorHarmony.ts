import type { Garment, GarmentColor } from '../db/wardrobeDb'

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

export interface HarmonyResult {
  score: number
  colorNote: string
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
