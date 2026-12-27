import type { Garment, GarmentFormality } from '../db/wardrobeDb'
import type { StyleProfile } from '../utils/settingsStore'
import { scoreOutfitComplete } from './colorHarmony'

export type EverydayOccasion = GarmentFormality

export interface EverydayWeather {
  tempMinC: number
  tempMaxC: number
  rainProb: number
  conditionSummary?: string
}

export interface EverydayOutfitSuggestion {
  id: string
  garmentIds: string[]
  garments: Garment[]
  score: number
  colorNote: string
  reasonNote: string
  hasOuterwear: boolean
  hasAccessory: boolean
}

export type EverydayInsufficientReason =
  | 'no_garments'
  | 'no_clean_tops'
  | 'no_clean_bottoms'
  | 'no_clean_footwear'

export interface EverydayEngineResult {
  suggestions: EverydayOutfitSuggestion[]
  insufficientReason: EverydayInsufficientReason | null
  cleanCount: number
  dirtyCount: number
}

const MAX_SUGGESTIONS = 5

function warmthScore(garment: Garment, avgTempC: number): number {
  const isHot = avgTempC >= 26
  const isCold = avgTempC < 18
  if (isHot) {
    if (garment.warmth === 'light') return 10
    if (garment.warmth === 'medium') return 1
    return -14
  }
  if (isCold) {
    if (garment.warmth === 'heavy') return 12
    if (garment.warmth === 'medium') return 8
    return -10
  }
  // Mild 18-25°C
  if (garment.warmth === 'medium') return 9
  if (garment.warmth === 'light') return 8
  return -6
}

function occasionScore(garment: Garment, occasion: EverydayOccasion): number {
  if (garment.formality === occasion) return 18

  if (occasion === 'casual') {
    if (garment.formality === 'smart_casual') return 8
    if (garment.formality === 'active') return 4
    return -10
  }
  if (occasion === 'smart_casual') {
    if (garment.formality === 'formal') return 8
    if (garment.formality === 'casual') return 5
    return -14
  }
  if (occasion === 'formal') {
    if (garment.formality === 'smart_casual') return 8
    if (garment.formality === 'casual') return -12
    return -20
  }
  // active
  if (garment.formality === 'casual') return 6
  if (garment.formality === 'smart_casual') return -8
  return -18
}

function rainScore(garment: Garment, isRainy: boolean): number {
  if (!isRainy) return 0
  return garment.rainSafe ? 10 : -4
}

function buildReasonNote(
  occasion: EverydayOccasion,
  isCold: boolean,
  isRainy: boolean,
  hasOuterwear: boolean,
  hasRainSafe: boolean,
): string {
  const parts: string[] = []
  const occLabel = occasion === 'smart_casual' ? 'Smart casual' : occasion[0].toUpperCase() + occasion.slice(1)
  parts.push(occLabel)
  if (isRainy && hasRainSafe) {
    parts.push('rain-ready')
  } else if (isCold && hasOuterwear) {
    parts.push('layered for cool weather')
  } else if (!isCold && !isRainy) {
    parts.push('breathable fit')
  }
  return parts.join(' · ')
}

export function generateEverydayOutfits(
  garments: readonly Garment[],
  weather: EverydayWeather,
  occasion: EverydayOccasion,
  styleProfile?: StyleProfile,
): EverydayEngineResult {
  const cleanGarments = garments.filter((g) => g.isClean)
  const cleanCount = cleanGarments.length
  const dirtyCount = garments.length - cleanCount

  if (garments.length === 0) {
    return {
      suggestions: [],
      insufficientReason: 'no_garments',
      cleanCount: 0,
      dirtyCount: 0,
    }
  }

  const tops = cleanGarments.filter((g) => g.category === 'top')
  const bottoms = cleanGarments.filter((g) => g.category === 'bottom')
  const footwear = cleanGarments.filter((g) => g.category === 'footwear')
  const outerwear = cleanGarments.filter((g) => g.category === 'outerwear')
  const accessories = cleanGarments.filter((g) => g.category === 'accessory')

  if (tops.length === 0) {
    return { suggestions: [], insufficientReason: 'no_clean_tops', cleanCount, dirtyCount }
  }
  if (bottoms.length === 0) {
    return { suggestions: [], insufficientReason: 'no_clean_bottoms', cleanCount, dirtyCount }
  }
  if (footwear.length === 0) {
    return { suggestions: [], insufficientReason: 'no_clean_footwear', cleanCount, dirtyCount }
  }

  const avgTempC = (weather.tempMinC + weather.tempMaxC) / 2
  const isCold = avgTempC < 18 || weather.tempMaxC < 18
  const isRainy = weather.rainProb >= 50
  const needsOuterwear = isCold || isRainy

  // Wear-freshness rotation: gently penalize high wearCount relative to clean low-wear items.
  const wearCounts = cleanGarments.map((g) => g.wearCount)
  const minWear = Math.min(...wearCounts)
  const maxWear = Math.max(...wearCounts)
  const wearSpread = maxWear - minWear

  const freshnessPenalty = (g: Garment): number => {
    const relativePenalty =
      wearSpread > 0 ? ((g.wearCount - minWear) / wearSpread) * 10 : 0
    return relativePenalty + Math.min(g.wearCount * 0.4, 4)
  }

  const scoreSingle = (g: Garment) =>
    occasionScore(g, occasion) +
    warmthScore(g, avgTempC) +
    rainScore(g, isRainy) -
    freshnessPenalty(g)

  const rankedTops = [...tops].sort((a, b) => scoreSingle(b) - scoreSingle(a)).slice(0, 6)
  const rankedBottoms = [...bottoms].sort((a, b) => scoreSingle(b) - scoreSingle(a)).slice(0, 5)
  const rankedFootwear = [...footwear].sort((a, b) => scoreSingle(b) - scoreSingle(a)).slice(0, 4)
  const rankedOuter = needsOuterwear
    ? [...outerwear].sort((a, b) => scoreSingle(b) - scoreSingle(a)).slice(0, 3)
    : []
  const rankedAccessories = [...accessories].sort((a, b) => scoreSingle(b) - scoreSingle(a)).slice(0, 3)

  const candidates: (EverydayOutfitSuggestion & { rank: number })[] = []
  const seenKeys = new Set<string>()

  for (const top of rankedTops) {
    for (const bottom of rankedBottoms) {
      for (const shoe of rankedFootwear) {
        const outerChoices: (Garment | null)[] =
          rankedOuter.length > 0 ? [rankedOuter[0], ...(rankedOuter[1] ? [rankedOuter[1]] : [])] : [null]

        for (const outer of outerChoices) {
          const baseItems: Garment[] = outer ? [top, bottom, outer, shoe] : [top, bottom, shoe]
          const baseComplete = scoreOutfitComplete(baseItems, styleProfile)

          // Optionally attach best matching accessory if it doesn't hurt score.
          let chosenAccessory: Garment | null = null
          let finalComplete = baseComplete
          if (rankedAccessories.length > 0) {
            for (const acc of rankedAccessories) {
              const withAcc = scoreOutfitComplete([...baseItems, acc], styleProfile)
              if (withAcc.score >= baseComplete.score - 2) {
                if (!chosenAccessory || withAcc.score > finalComplete.score) {
                  chosenAccessory = acc
                  finalComplete = withAcc
                }
              }
            }
          }

          const finalItems = chosenAccessory ? [...baseItems, chosenAccessory] : baseItems
          const id = [...finalItems.map((g) => g.id)].sort().join('|')
          if (seenKeys.has(id)) continue
          seenKeys.add(id)

          const fitTotal = finalItems.reduce((sum, g) => sum + scoreSingle(g), 0)
          const avgFit = fitTotal / finalItems.length
          const avgWearPenalty =
            finalItems.reduce((sum, g) => sum + freshnessPenalty(g), 0) / finalItems.length
          const combinedScore =
            finalComplete.score * 0.65 + avgFit * 2.2 - avgWearPenalty * 0.8

          const hasRainSafe = finalItems.some((g) => g.rainSafe && (g.category === 'outerwear' || g.category === 'footwear'))
          candidates.push({
            id,
            garmentIds: finalItems.map((g) => g.id),
            garments: finalItems,
            score: finalComplete.score,
            colorNote: finalComplete.note,
            reasonNote: buildReasonNote(occasion, isCold, isRainy, Boolean(outer), hasRainSafe),
            hasOuterwear: Boolean(outer),
            hasAccessory: Boolean(chosenAccessory),
            rank: combinedScore,
          })
        }
      }
    }
  }

  const ranked = candidates.sort(
    (a, b) => b.rank - a.rank || b.score - a.score || a.id.localeCompare(b.id),
  )

  // Pick up to MAX_SUGGESTIONS with diversity preference across tops and bottoms.
  const picked: EverydayOutfitSuggestion[] = []
  const topUseCount = new Map<string, number>()
  const bottomUseCount = new Map<string, number>()
  const pickedIds = new Set<string>()

  const cleanStrip = ({ rank: _rank, ...rest }: EverydayOutfitSuggestion & { rank: number }): EverydayOutfitSuggestion => rest

  // First pass: prefer combos with unseen top AND unseen bottom.
  for (const c of ranked) {
    if (picked.length >= MAX_SUGGESTIONS) break
    const top = c.garments.find((g) => g.category === 'top')
    const bottom = c.garments.find((g) => g.category === 'bottom')
    if (top && bottom && !topUseCount.has(top.id) && !bottomUseCount.has(bottom.id)) {
      picked.push(cleanStrip(c))
      pickedIds.add(c.id)
      topUseCount.set(top.id, 1)
      bottomUseCount.set(bottom.id, 1)
    }
  }

  // Second pass: prefer unseen top.
  for (const c of ranked) {
    if (picked.length >= MAX_SUGGESTIONS) break
    if (pickedIds.has(c.id)) continue
    const top = c.garments.find((g) => g.category === 'top')
    if (top && !topUseCount.has(top.id)) {
      picked.push(cleanStrip(c))
      pickedIds.add(c.id)
      topUseCount.set(top.id, 1)
    }
  }

  // Third pass: fill remaining distinct combos.
  for (const c of ranked) {
    if (picked.length >= MAX_SUGGESTIONS) break
    if (pickedIds.has(c.id)) continue
    picked.push(cleanStrip(c))
    pickedIds.add(c.id)
  }

  return {
    suggestions: picked,
    insufficientReason: null,
    cleanCount,
    dirtyCount,
  }
}
