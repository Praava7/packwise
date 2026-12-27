import type {
  Essential,
  EssentialId,
  Garment,
  PackedEssential,
  PackedGarment,
  SuggestedOutfit,
  WeatherSnapshot,
} from '../db/wardrobeDb'
import { isNeutralColor, scoreOutfitComplete } from './colorHarmony'
import type { StyleProfile } from '../utils/settingsStore'

export interface PackingInput {
  garments: Garment[]
  essentials: Essential[]
  isDemo: boolean
  days: number
  fancyNights: number
  hasActiveOutdoor: boolean
  weather: WeatherSnapshot
  styleProfile?: StyleProfile
}

export interface EssentialRequirement {
  essentialId: EssentialId
  label: string
  requiredQty: number
  ownedCount: number
  cleanCount: number
  shortage: number
}

export interface PackingResult {
  packedGarments: PackedGarment[]
  packedEssentials: PackedEssential[]
  essentialDetails: EssentialRequirement[]
  suggestedOutfits: SuggestedOutfit[]
  insights: string[]
  usedDirtyFallback: boolean
}

function formalityRank(garment: Garment): number {
  switch (garment.formality) {
    case 'formal':
      return 3
    case 'smart_casual':
      return 2
    case 'casual':
      return 1
    case 'active':
      return 0
  }
}

function isDressy(garment: Garment): boolean {
  return garment.formality === 'formal' || garment.formality === 'smart_casual'
}

function warmthMatchScore(
  garment: Garment,
  isHot: boolean,
  isCold: boolean,
): number {
  if (isHot) {
    if (garment.warmth === 'light') return 12
    if (garment.warmth === 'medium') return 2
    return -10
  }
  if (isCold) {
    if (garment.warmth === 'heavy') return 16
    if (garment.warmth === 'medium') return 10
    return -12
  }
  // Mild
  if (garment.warmth === 'medium') return 10
  if (garment.warmth === 'light') return 8
  return -2
}

interface PoolResult {
  items: Garment[]
  usedDirty: boolean
}

function pickBestFromPool(
  allCategory: Garment[],
  alreadyPickedIds: Set<string>,
  scorer: (g: Garment) => number,
): { garment: Garment; usedDirty: boolean } | null {
  const remainingClean = allCategory.filter(
    (g) => g.isClean && !alreadyPickedIds.has(g.id),
  )
  const pool =
    remainingClean.length > 0
      ? remainingClean
      : allCategory.filter((g) => !alreadyPickedIds.has(g.id))

  if (pool.length === 0) return null

  const sorted = [...pool].sort((a, b) => {
    const diff = scorer(b) - scorer(a)
    if (diff !== 0) return diff
    return a.wearCount - b.wearCount || a.name.localeCompare(b.name)
  })
  return {
    garment: sorted[0],
    usedDirty: !sorted[0].isClean,
  }
}

function byCategory(garments: Garment[]): Record<Garment['category'], Garment[]> {
  return {
    top: garments.filter((g) => g.category === 'top'),
    bottom: garments.filter((g) => g.category === 'bottom'),
    outerwear: garments.filter((g) => g.category === 'outerwear'),
    footwear: garments.filter((g) => g.category === 'footwear'),
    accessory: garments.filter((g) => g.category === 'accessory'),
  }
}

function computeEssentials(
  essentials: Essential[],
  days: number,
  isDemo: boolean,
): { packed: PackedEssential[]; details: EssentialRequirement[] } {
  const qtyById: Record<EssentialId, number> = {
    boxers: Math.min(8, days + 1),
    socks: Math.min(8, days + 1),
    undershirts: Math.min(6, days),
    handkerchiefs: Math.min(6, Math.max(1, Math.ceil(days * 0.75))),
  }

  const labelFallback: Record<EssentialId, string> = {
    boxers: 'Boxers',
    socks: 'Socks',
    undershirts: 'Undershirts',
    handkerchiefs: 'Handkerchiefs',
  }

  const order: EssentialId[] = ['boxers', 'socks', 'undershirts', 'handkerchiefs']
  const byId = new Map(essentials.map((e) => [e.id, e]))

  const details: EssentialRequirement[] = order.map((id) => {
    const record = byId.get(id)
    const requiredQty = qtyById[id]
    const ownedCount = record?.ownedCount ?? 0
    const cleanCount = record?.cleanCount ?? 0
    const shortage =
      !isDemo && ownedCount > 0 && cleanCount < requiredQty
        ? requiredQty - cleanCount
        : 0
    return {
      essentialId: id,
      label: record?.label ?? labelFallback[id],
      requiredQty,
      ownedCount,
      cleanCount,
      shortage,
    }
  })

  const packed: PackedEssential[] = details.map((d) => ({
    essentialId: d.essentialId,
    label: d.label,
    requiredQty: d.requiredQty,
    outboundPacked: false,
    returnChecked: false,
  }))

  return { packed, details }
}

export interface OutfitGenerationOptions {
  days: number
  fancyNights: number
  hasActiveOutdoor: boolean
  weather: WeatherSnapshot
  styleProfile?: StyleProfile
}

export function generateSuggestedOutfits(
  packedGarments: readonly PackedGarment[],
  garmentsById: ReadonlyMap<string, Garment>,
  { days, fancyNights, hasActiveOutdoor, weather, styleProfile }: OutfitGenerationOptions,
): SuggestedOutfit[] {
  const packedItems = packedGarments
    .map((p) => garmentsById.get(p.garmentId))
    .filter((g): g is Garment => Boolean(g))

  const tops = packedItems.filter((g) => g.category === 'top')
  const bottoms = packedItems.filter((g) => g.category === 'bottom')
  const outerwear = packedItems.filter((g) => g.category === 'outerwear')
  const footwear = packedItems.filter((g) => g.category === 'footwear')
  const accessories = packedItems.filter((g) => g.category === 'accessory')

  if (tops.length === 0 && bottoms.length === 0) {
    return []
  }

  const isCold = weather.destMinC < 15
  const isRainy = weather.destRainProb >= 40

  const casualTops = [...tops].sort((a, b) => formalityRank(a) - formalityRank(b))
  const dressyTops = [...tops].sort((a, b) => formalityRank(b) - formalityRank(a))
  const casualBottoms = [...bottoms].sort((a, b) => formalityRank(a) - formalityRank(b))
  const dressyBottoms = [...bottoms].sort((a, b) => formalityRank(b) - formalityRank(a))
  const casualFootwear = [...footwear].sort((a, b) => {
    if (isRainy && a.rainSafe !== b.rainSafe) return a.rainSafe ? -1 : 1
    return formalityRank(a) - formalityRank(b)
  })
  const dressyFootwear = [...footwear].sort((a, b) => formalityRank(b) - formalityRank(a))

  const pickBestBottomForTop = (
    top: Garment | undefined,
    pool: Garment[],
    dayIdx: number,
  ): Garment | undefined => {
    if (pool.length === 0) return undefined
    if (!top || pool.length === 1) return pool[dayIdx % pool.length]
    const scored = pool.map((b, idx) => ({
      bottom: b,
      score:
        scoreOutfitComplete([top, b], styleProfile).score -
        (idx === dayIdx % pool.length ? -3 : 0),
    }))
    scored.sort((a, b) => b.score - a.score)
    return scored[0].bottom
  }

  const pickBestAddition = (
    current: Garment[],
    candidates: Garment[],
    preferredIdx = 0,
  ): Garment | undefined => {
    if (candidates.length === 0) return undefined
    const scored = candidates.map((cand, idx) => ({
      cand,
      score:
        scoreOutfitComplete([...current, cand], styleProfile).score +
        (idx === preferredIdx % candidates.length ? 2 : 0),
    }))
    scored.sort((a, b) => b.score - a.score)
    return scored[0].cand
  }

  const outfits: SuggestedOutfit[] = []
  const usedTopCounts = new Map<string, number>()

  for (let day = 1; day <= days; day += 1) {
    const dayIdx = day - 1
    // Rotate least-used tops first for variety.
    const topPool = casualTops.length > 0 ? casualTops : tops
    const top = [...topPool].sort((a, b) => {
      const ca = usedTopCounts.get(a.id) ?? 0
      const cb = usedTopCounts.get(b.id) ?? 0
      if (ca !== cb) return ca - cb
      return topPool.indexOf(a) - topPool.indexOf(b)
    })[0]
    if (top) usedTopCounts.set(top.id, (usedTopCounts.get(top.id) ?? 0) + 1)

    const bottom = pickBestBottomForTop(
      top,
      casualBottoms.length > 0 ? casualBottoms : bottoms,
      dayIdx,
    )

    const chosen: Garment[] = []
    if (top) chosen.push(top)
    if (bottom) chosen.push(bottom)

    // Add outerwear when destination is cold or rainy (prefer rain-safe on rainy days, avoid clashes).
    if (outerwear.length > 0 && (isCold || isRainy)) {
      const outerPool = isRainy
        ? [...outerwear].sort((a, b) => Number(b.rainSafe) - Number(a.rainSafe))
        : outerwear
      const layer = pickBestAddition(chosen, outerPool, dayIdx)
      if (layer) chosen.push(layer)
    }

    if (casualFootwear[0]) {
      chosen.push(casualFootwear[0])
    }

    if (accessories.length > 0) {
      const accPool = accessories.filter((a) => !isDressy(a))
      const eligibleAcc = accPool.length > 0 ? accPool : isCold ? accessories : []
      if (eligibleAcc.length > 0) {
        const bestAcc = pickBestAddition(chosen, eligibleAcc)
        if (
          bestAcc &&
          scoreOutfitComplete([...chosen, bestAcc], styleProfile).score >=
            scoreOutfitComplete(chosen, styleProfile).score - 5
        ) {
          chosen.push(bestAcc)
        }
      }
    }

    const complete = scoreOutfitComplete(chosen, styleProfile)
    const occasion =
      day === 1
        ? 'Arrival / Day'
        : hasActiveOutdoor && day === 2
          ? 'Active / Outdoor'
          : 'Daytime Explore'

    outfits.push({
      day,
      occasion,
      garmentIds: chosen.map((g) => g.id),
      colorNote: `${complete.note} (${complete.score})`,
    })
  }

  // Add dedicated Fancy Night outfits paired with the dressiest capsule items.
  for (let n = 0; n < Math.min(fancyNights, days); n += 1) {
    const nightDay = Math.max(1, days - fancyNights + n + 1)
    const top = dressyTops[n % Math.max(1, dressyTops.length)]
    const bottom = pickBestBottomForTop(top, dressyBottoms, n) ?? dressyBottoms[0]
    const chosen: Garment[] = []
    if (top) chosen.push(top)
    if (bottom) chosen.push(bottom)

    const dressOuters = outerwear.filter((o) => isDressy(o))
    if (dressOuters.length > 0) {
      const bestOuter = pickBestAddition(chosen, dressOuters)
      if (bestOuter) chosen.push(bestOuter)
    }

    if (dressyFootwear[0]) chosen.push(dressyFootwear[0])
    const dressAccs = accessories.filter((a) => isDressy(a))
    if (dressAccs.length > 0) {
      const bestAcc = pickBestAddition(chosen, dressAccs)
      if (
        bestAcc &&
        scoreOutfitComplete([...chosen, bestAcc], styleProfile).score >=
          scoreOutfitComplete(chosen, styleProfile).score - 5
      ) {
        chosen.push(bestAcc)
      }
    }

    const complete = scoreOutfitComplete(chosen, styleProfile)
    outfits.push({
      day: nightDay,
      occasion: fancyNights > 1 ? `Fancy Night ${n + 1}` : 'Fancy Night',
      garmentIds: chosen.map((g) => g.id),
      colorNote: `${complete.note} (${complete.score})`,
    })
  }

  return outfits.sort((a, b) => {
    if (a.day !== b.day) return a.day - b.day
    const aFancy = a.occasion.startsWith('Fancy') ? 1 : 0
    const bFancy = b.occasion.startsWith('Fancy') ? 1 : 0
    return aFancy - bFancy
  })
}

export function generatePackingPlan({
  garments,
  essentials,
  isDemo,
  days,
  fancyNights,
  hasActiveOutdoor,
  weather,
  styleProfile,
}: PackingInput): PackingResult {
  const safeDays = Math.max(1, Math.min(14, Math.round(days)))
  const safeFancy = Math.max(0, Math.min(safeDays, Math.round(fancyNights)))

  const { packed: packedEssentials, details: essentialDetails } = computeEssentials(
    essentials,
    safeDays,
    isDemo,
  )

  const insights: string[] = []
  let usedDirtyFallback = false

  if (garments.length === 0) {
    insights.push('Add garments to your closet to generate a visual packing capsule.')
    return {
      packedGarments: [],
      packedEssentials,
      essentialDetails,
      suggestedOutfits: [],
      insights,
      usedDirtyFallback: false,
    }
  }

  const avgDestTemp = (weather.destMinC + weather.destMaxC) / 2
  const isHot = weather.destMaxC > 25 || avgDestTemp > 24
  const isCold = weather.destMinC < 15
  const isRainy = weather.destRainProb >= 40
  const isOriginCold =
    weather.originMinC !== null &&
    weather.originMinC < 16 &&
    weather.originMinC < weather.destMinC - 3

  const pools = byCategory(garments)
  const pickedIds = new Set<string>()
  const packed: PackedGarment[] = []

  const addPicked = (
    item: Garment,
    usedDirty: boolean,
    roleReason: string,
    wearingInTransit = false,
  ) => {
    pickedIds.add(item.id)
    if (usedDirty) usedDirtyFallback = true
    packed.push({
      garmentId: item.id,
      roleReason: usedDirty ? `${roleReason} · Laundry` : roleReason,
      outboundPacked: false,
      wearingInTransit,
      returnChecked: false,
    })
  }

  // 1. TOPS: Hot >25°C = days (max 7); Mild/Cold = ceil(days * 0.75) (min 2, max 7)
  const targetTops = isHot
    ? Math.min(7, safeDays)
    : Math.min(7, Math.max(2, Math.ceil(safeDays * 0.75)))

  const selectedTops: Garment[] = []
  const fancyTopCount = Math.min(safeFancy, Math.max(1, targetTops - 1))

  if (safeFancy > 0) {
    for (let i = 0; i < fancyTopCount && selectedTops.length < targetTops; i += 1) {
      const pick = pickBestFromPool(pools.top, pickedIds, (g) => {
        let s = formalityRank(g) * 15 + warmthMatchScore(g, isHot, isCold)
        if (isNeutralColor(g.primaryColor)) s += 5
        if (isRainy && g.rainSafe) s += 4
        return s
      })
      if (pick) {
        selectedTops.push(pick.garment)
        addPicked(
          pick.garment,
          pick.usedDirty,
          isDressy(pick.garment) ? 'Fancy night' : 'Evening pick',
        )
      }
    }
  }

  if (hasActiveOutdoor && selectedTops.length < targetTops) {
    const activePool = isCold
      ? pools.top.filter((g) => g.formality === 'active' && g.warmth !== 'light')
      : pools.top.filter((g) => g.formality === 'active')
    const activePick = pickBestFromPool(
      activePool,
      pickedIds,
      (g) => warmthMatchScore(g, isHot, isCold) + (isRainy && g.rainSafe ? 8 : 0),
    )
    if (activePick) {
      selectedTops.push(activePick.garment)
      addPicked(activePick.garment, activePick.usedDirty, 'Active / outdoor')
    }
  }

  while (selectedTops.length < targetTops) {
    const pick = pickBestFromPool(pools.top, pickedIds, (g) => {
      let s = warmthMatchScore(g, isHot, isCold)
      if (isNeutralColor(g.primaryColor)) s += 6
      if (g.formality === 'casual') s += 4
      if (isRainy && g.rainSafe) s += 6
      // Avoid picking duplicate colors back-to-back if alternatives exist.
      const sameColorCount = selectedTops.filter((t) => t.primaryColor === g.primaryColor).length
      s -= sameColorCount * 4
      return s
    })
    if (!pick) break
    selectedTops.push(pick.garment)
    addPicked(
      pick.garment,
      pick.usedDirty,
      isRainy && pick.garment.rainSafe ? 'Rain-safe' : isCold ? 'Warm staple' : 'Everyday',
    )
  }

  // 2. BOTTOMS: max(1, min(4, ceil(days / 3))) + dressy bottom if fancyNights > 0
  const baseBottomTarget = Math.max(1, Math.min(4, Math.ceil(safeDays / 3)))
  const selectedBottoms: Garment[] = []

  // True Capsule Cross-Scoring: evaluate each candidate bottom against ALL selected tops together.
  const harmonyWithTops = (bottom: Garment): number => {
    if (selectedTops.length === 0) return isNeutralColor(bottom.primaryColor) ? 90 : 75
    const scores = selectedTops.map(
      (top) => scoreOutfitComplete([top, bottom], styleProfile).score,
    )
    const avg = scores.reduce((acc, s) => acc + s, 0) / scores.length
    const minScore = Math.min(...scores)
    const strongPairs = scores.filter((s) => s >= 78).length
    // Reward bottoms that mix cleanly across all tops (penalize weak worst-pair).
    return avg * 0.75 + minScore * 0.25 + strongPairs * 2
  }

  if (safeFancy > 0) {
    const dressyBottomPick = pickBestFromPool(
      pools.bottom.filter((g) => isDressy(g)),
      pickedIds,
      (g) => harmonyWithTops(g) + formalityRank(g) * 6 + warmthMatchScore(g, isHot, isCold) * 0.5,
    )
    if (dressyBottomPick) {
      selectedBottoms.push(dressyBottomPick.garment)
      addPicked(dressyBottomPick.garment, dressyBottomPick.usedDirty, 'Fancy night')
    }
  }

  if (hasActiveOutdoor && selectedBottoms.length < baseBottomTarget + (safeFancy > 0 ? 1 : 0)) {
    const activeBottomPool = isCold
      ? pools.bottom.filter((g) => g.formality === 'active' && g.warmth !== 'light')
      : pools.bottom.filter((g) => g.formality === 'active')
    const activeBottom = pickBestFromPool(
      activeBottomPool,
      pickedIds,
      (g) =>
        harmonyWithTops(g) +
        warmthMatchScore(g, isHot, isCold) +
        (isRainy && g.rainSafe ? 8 : 0),
    )
    if (activeBottom && (selectedBottoms.length < baseBottomTarget || isHot)) {
      selectedBottoms.push(activeBottom.garment)
      addPicked(activeBottom.garment, activeBottom.usedDirty, 'Active / outdoor')
    }
  }

  while (selectedBottoms.length < baseBottomTarget) {
    const pick = pickBestFromPool(pools.bottom, pickedIds, (g) => {
      let s = harmonyWithTops(g) + warmthMatchScore(g, isHot, isCold)
      if (isNeutralColor(g.primaryColor)) s += 6
      if (isRainy && !isCold && g.rainSafe) s += 8
      if (g.formality === 'smart_casual' || g.formality === 'casual') s += 4
      return s
    })
    if (!pick) break
    selectedBottoms.push(pick.garment)
    addPicked(
      pick.garment,
      pick.usedDirty,
      isRainy && pick.garment.rainSafe ? 'Rain-safe' : 'Capsule core',
    )
  }

  // 3. OUTERWEAR
  const packedOuterwear: Garment[] = []
  if (isCold) {
    const targetLayers = weather.destMinC < 8 || safeDays >= 4 ? 2 : 1
    // First layer: heaviest warm outer (plus rain-safe bonus if rainy)
    const heavyPick = pickBestFromPool(pools.outerwear, pickedIds, (g) => {
      let s = warmthMatchScore(g, false, true) * 1.6
      if (isRainy && g.rainSafe) s += 20
      if (isNeutralColor(g.primaryColor)) s += 4
      return s
    })
    if (heavyPick) {
      packedOuterwear.push(heavyPick.garment)
      addPicked(
        heavyPick.garment,
        heavyPick.usedDirty,
        isRainy && heavyPick.garment.rainSafe ? 'Cold + rain' : 'Cold layer',
        true,
      )
    }
    if (targetLayers > 1) {
      const midPick = pickBestFromPool(pools.outerwear, pickedIds, (g) => {
        let s = g.warmth === 'medium' ? 16 : g.warmth === 'light' ? 8 : 6
        if (safeFancy > 0 && isDressy(g)) s += 14
        if (isRainy && g.rainSafe && !packedOuterwear.some((o) => o.rainSafe)) s += 22
        if (isNeutralColor(g.primaryColor)) s += 5
        return s
      })
      if (midPick) {
        packedOuterwear.push(midPick.garment)
        addPicked(
          midPick.garment,
          midPick.usedDirty,
          safeFancy > 0 && isDressy(midPick.garment)
            ? 'Fancy night'
            : isRainy && midPick.garment.rainSafe
              ? 'Rain-safe'
              : 'Mid layer',
        )
      }
    }
  } else if (isRainy) {
    const rainPick = pickBestFromPool(
      pools.outerwear.filter((g) => g.rainSafe),
      pickedIds,
      (g) => warmthMatchScore(g, isHot, isCold) + (g.warmth === 'light' ? 6 : 0),
    )
    if (rainPick) {
      packedOuterwear.push(rainPick.garment)
      addPicked(rainPick.garment, rainPick.usedDirty, 'Rain-safe')
    } else {
      const fallbackOuter = pickBestFromPool(pools.outerwear, pickedIds, (g) =>
        warmthMatchScore(g, isHot, isCold),
      )
      if (fallbackOuter) {
        packedOuterwear.push(fallbackOuter.garment)
        addPicked(fallbackOuter.garment, fallbackOuter.usedDirty, 'Weather layer')
      }
    }
  } else if (isOriginCold) {
    const transitPick = pickBestFromPool(
      pools.outerwear,
      pickedIds,
      (g) => {
        let s = g.warmth === 'medium' ? 14 : g.warmth === 'light' ? 12 : 4
        if (isNeutralColor(g.primaryColor)) s += 5
        return s
      },
    )
    if (transitPick) {
      packedOuterwear.push(transitPick.garment)
      addPicked(transitPick.garment, transitPick.usedDirty, 'Origin transit', true)
    }
  } else if (safeFancy > 0 && weather.destMinC < 22) {
    const smartPick = pickBestFromPool(
      pools.outerwear.filter((g) => isDressy(g) && g.warmth !== 'heavy'),
      pickedIds,
      (g) => formalityRank(g) * 10,
    )
    if (smartPick) {
      packedOuterwear.push(smartPick.garment)
      addPicked(smartPick.garment, smartPick.usedDirty, 'Fancy night')
    }
  }

  // 4. FOOTWEAR: 1 everyday + 1 dressy (if fancyNights > 0) or rain-safe (if rainy)
  const dailyShoePick = pickBestFromPool(pools.footwear, pickedIds, (g) => {
    let s = 10
    if (isRainy && g.rainSafe) s += 20
    if (hasActiveOutdoor && (g.formality === 'active' || g.rainSafe)) s += 12
    if (!hasActiveOutdoor && g.formality === 'casual') s += 10
    if (isNeutralColor(g.primaryColor)) s += 5
    return s
  })
  if (dailyShoePick) {
    addPicked(
      dailyShoePick.garment,
      dailyShoePick.usedDirty,
      isRainy && dailyShoePick.garment.rainSafe ? 'Rain-safe' : 'Everyday',
      true,
    )
  }

  if (safeFancy > 0) {
    const dressShoePick = pickBestFromPool(
      pools.footwear.filter((g) => isDressy(g)),
      pickedIds,
      (g) => formalityRank(g) * 10,
    )
    if (dressShoePick) {
      addPicked(dressShoePick.garment, dressShoePick.usedDirty, 'Fancy night')
    }
  } else if (isRainy && dailyShoePick && !dailyShoePick.garment.rainSafe) {
    const rainShoePick = pickBestFromPool(
      pools.footwear.filter((g) => g.rainSafe),
      pickedIds,
      () => 10,
    )
    if (rainShoePick) {
      addPicked(rainShoePick.garment, rainShoePick.usedDirty, 'Rain-safe')
    }
  }

  // 5. ACCESSORIES: up to 2 weather/occasion matches
  let accCount = 0
  if (safeFancy > 0 && accCount < 2) {
    const dressAcc = pickBestFromPool(
      pools.accessory.filter((g) => isDressy(g)),
      pickedIds,
      (g) => formalityRank(g) * 10,
    )
    if (dressAcc) {
      addPicked(dressAcc.garment, dressAcc.usedDirty, 'Fancy night')
      accCount += 1
    }
  }
  if (isCold && accCount < 2) {
    const coldAcc = pickBestFromPool(
      pools.accessory.filter((g) => g.warmth === 'heavy' || g.warmth === 'medium'),
      pickedIds,
      (g) => warmthMatchScore(g, false, true),
    )
    if (coldAcc) {
      addPicked(coldAcc.garment, coldAcc.usedDirty, 'Cold layer')
      accCount += 1
    }
  }
  if ((isHot || isRainy || hasActiveOutdoor) && accCount < 2) {
    const sunRainAcc = pickBestFromPool(
      pools.accessory.filter((g) => g.rainSafe || g.formality === 'casual' || g.formality === 'active'),
      pickedIds,
      (g) => (isRainy && g.rainSafe ? 14 : 6) + (g.warmth === 'light' ? 4 : 0),
    )
    if (sunRainAcc) {
      addPicked(
        sunRainAcc.garment,
        sunRainAcc.usedDirty,
        isRainy && sunRainAcc.garment.rainSafe ? 'Rain-safe' : 'Sun / active',
      )
    }
  }

  const garmentsById = new Map(garments.map((g) => [g.id, g]))
  const suggestedOutfits = generateSuggestedOutfits(packed, garmentsById, {
    days: safeDays,
    fancyNights: safeFancy,
    hasActiveOutdoor,
    weather,
    styleProfile,
  })

  // Packing insights
  if (selectedBottoms.length > 0) {
    insights.push(
      `${selectedBottoms.length} versatile ${selectedBottoms.length === 1 ? 'bottom covers' : 'bottoms cover'} all ${safeDays} ${safeDays === 1 ? 'day' : 'days'}`,
    )
  }

  if (isOriginCold && !isCold) {
    const originLayer = packed.find((p) => p.roleReason.startsWith('Origin transit'))
    const originName = originLayer
      ? garmentsById.get(originLayer.garmentId)?.name ?? 'light layer'
      : 'warm layer'
    insights.push(
      `Origin is cold (${weather.originMinC}°C) — wear your ${originName} in transit`,
    )
  }

  if (isRainy) {
    const rainLayer = packed.find((p) => p.roleReason.includes('Rain-safe') || p.roleReason.includes('rain'))
    const rainName = rainLayer ? garmentsById.get(rainLayer.garmentId)?.name : null
    insights.push(
      rainName
        ? `Rain likely (${weather.destRainProb}%) — added ${rainName}`
        : `Rain likely (${weather.destRainProb}%) — pack an umbrella or rain shell`,
    )
  } else if (isHot && packedOuterwear.length === 0) {
    insights.push('Hot & dry forecast — skipped bulky outerwear to save space')
  }

  if (isCold) {
    insights.push(
      `Chilly nights (${weather.destMinC}°C) — packed ${packedOuterwear.length || 1} warm ${packedOuterwear.length === 1 ? 'layer' : 'layers'}`,
    )
  }

  if (safeDays > 7) {
    insights.push('Mid-trip laundry recommended — innerwear capped at 8 pairs')
  }

  if (usedDirtyFallback) {
    insights.push('Some clean items ran short — laundry items shown as fallback')
  }

  const shortEssentials = essentialDetails.filter((e) => e.shortage > 0)
  if (shortEssentials.length > 0) {
    const summary = shortEssentials
      .map((e) => `${e.label} (short ${e.shortage})`)
      .join(', ')
    insights.push(`Need laundry: ${summary}`)
  }

  return {
    packedGarments: packed,
    packedEssentials,
    essentialDetails,
    suggestedOutfits,
    insights,
    usedDirtyFallback,
  }
}

export function getSwapCandidates(
  garments: readonly Garment[],
  targetCategory: Garment['category'],
  packedIds: ReadonlySet<string>,
  currentGarmentId: string,
): PoolResult {
  const sameCategory = garments.filter(
    (g) =>
      g.category === targetCategory &&
      (g.id !== currentGarmentId && !packedIds.has(g.id)),
  )
  const cleanFirst = [...sameCategory].sort((a, b) => {
    if (a.isClean !== b.isClean) return a.isClean ? -1 : 1
    return a.name.localeCompare(b.name)
  })
  return {
    items: cleanFirst,
    usedDirty: cleanFirst.some((g) => !g.isClean),
  }
}
