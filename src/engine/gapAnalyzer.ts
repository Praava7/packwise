import type { Garment, GarmentCategory } from '../db/wardrobeDb'
import { isNeutralColor } from './colorHarmony'

export type GapPriority = 'high' | 'medium' | 'low'

export interface WardrobeGap {
  id: string
  priority: GapPriority
  title: string
  reason: string
  suggestedItem: string
  category: GarmentCategory
}

export interface WardrobeInsights {
  gaps: WardrobeGap[]
  dustCollectors: Garment[]
  topStaples: Garment[]
  neutralRatio: number
  totalItems: number
  totalWears: number
}

const PRIORITY_RANK: Record<GapPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
}

export function analyzeWardrobeGaps(garments: readonly Garment[]): WardrobeInsights {
  const totalItems = garments.length
  const totalWears = garments.reduce((sum, g) => sum + g.wearCount, 0)
  const dustCollectors = garments
    .filter((g) => g.wearCount === 0)
    .sort((a, b) => a.createdAt - b.createdAt)
  const topStaples = garments
    .filter((g) => g.wearCount > 0)
    .sort((a, b) => b.wearCount - a.wearCount || a.name.localeCompare(b.name))
    .slice(0, 5)

  const neutralCount = garments.filter((g) => isNeutralColor(g.primaryColor)).length
  const neutralRatio = totalItems > 0 ? neutralCount / totalItems : 0

  if (totalItems === 0) {
    return {
      gaps: [
        {
          id: 'starter-top',
          priority: 'high',
          title: 'Build your core neutral top',
          reason: 'Your closet is empty. A versatile neutral top unlocks dozens of easy pairings.',
          suggestedItem: 'White or navy breathable cotton tee / Oxford shirt',
          category: 'top',
        },
        {
          id: 'starter-bottom',
          priority: 'high',
          title: 'Add a go-to everyday bottom',
          reason: 'One neutral pair of bottoms anchors both casual and smart-casual looks.',
          suggestedItem: 'Navy or beige straight-fit chinos',
          category: 'bottom',
        },
        {
          id: 'starter-footwear',
          priority: 'medium',
          title: 'Add versatile daily footwear',
          reason: 'A clean neutral sneaker handles travel days, sightseeing, and smart-casual dinners.',
          suggestedItem: 'White or black minimalist leather sneakers',
          category: 'footwear',
        },
      ],
      dustCollectors,
      topStaples,
      neutralRatio,
      totalItems,
      totalWears,
    }
  }

  const tops = garments.filter((g) => g.category === 'top')
  const bottoms = garments.filter((g) => g.category === 'bottom')
  const outerwear = garments.filter((g) => g.category === 'outerwear')
  const footwear = garments.filter((g) => g.category === 'footwear')
  const accessories = garments.filter((g) => g.category === 'accessory')

  const gaps: WardrobeGap[] = []

  // 1. Rain-safe outerwear
  const hasRainSafeOuter = outerwear.some((g) => g.rainSafe)
  if (!hasRainSafeOuter) {
    gaps.push({
      id: 'missing-rain-outerwear',
      priority: 'high',
      title: 'Missing rain-safe outerwear',
      reason: 'None of your outerwear is marked rain-safe, leaving you exposed on wet trips or commutes.',
      suggestedItem: 'Packable black or navy waterproof shell / windbreaker',
      category: 'outerwear',
    })
  }

  // 2. Cold-weather layer
  const hasHeavyLayer = garments.some(
    (g) => g.warmth === 'heavy' && (g.category === 'outerwear' || g.category === 'top'),
  )
  const hasAnyOuterwear = outerwear.length > 0
  if (!hasAnyOuterwear) {
    gaps.push({
      id: 'missing-outerwear',
      priority: 'high',
      title: 'No outerwear layer yet',
      reason: 'Layering pieces handle temperature drops, AC offices, and flight cabins.',
      suggestedItem: 'Neutral overshirt or lightweight zip jacket',
      category: 'outerwear',
    })
  } else if (!hasHeavyLayer) {
    gaps.push({
      id: 'missing-cold-layer',
      priority: 'medium',
      title: 'Missing heavy cold-weather layer',
      reason: 'No heavy top or outerwear detected for chilly evenings or winter destinations.',
      suggestedItem: 'Charcoal wool sweater or packable insulated puffer jacket',
      category: 'outerwear',
    })
  }

  // 3. Core category completeness & top-to-bottom ratio
  if (tops.length === 0) {
    gaps.push({
      id: 'missing-tops',
      priority: 'high',
      title: 'No tops in closet',
      reason: 'Add at least 3–5 tops so outfits rotate cleanly without daily laundry.',
      suggestedItem: 'White crewneck tee & light blue Oxford shirt',
      category: 'top',
    })
  } else if (bottoms.length === 0) {
    gaps.push({
      id: 'missing-bottoms',
      priority: 'high',
      title: 'No bottoms in closet',
      reason: 'At least 2 neutral bottoms double your outfit combinations immediately.',
      suggestedItem: 'Dark navy chinos or raw indigo jeans',
      category: 'bottom',
    })
  } else if (bottoms.length >= 2 && tops.length / bottoms.length < 1.5) {
    gaps.push({
      id: 'top-bottom-imbalance-tops',
      priority: 'medium',
      title: 'Top-to-bottom imbalance',
      reason: `You have ${tops.length} top${tops.length === 1 ? '' : 's'} for ${bottoms.length} bottoms. Aim for roughly 2–3 tops per bottom.`,
      suggestedItem: 'Versatile neutral knit polo or crisp cotton button-down',
      category: 'top',
    })
  } else if (tops.length >= 5 && bottoms.length === 1) {
    gaps.push({
      id: 'top-bottom-imbalance-bottoms',
      priority: 'medium',
      title: 'One bottom carrying too many tops',
      reason: `You have ${tops.length} tops paired against just 1 bottom. Adding a second bottom doubles rotation and extends wash cycles.`,
      suggestedItem: 'Beige chinos or black tailored trousers',
      category: 'bottom',
    })
  }

  // 4. Footwear gaps (missing, dressy, rain-safe)
  if (footwear.length === 0) {
    gaps.push({
      id: 'missing-footwear',
      priority: 'high',
      title: 'No footwear logged',
      reason: 'Adding shoes lets packing checklists and daily harmony checks cover head-to-toe looks.',
      suggestedItem: 'Clean white or black everyday sneakers',
      category: 'footwear',
    })
  } else {
    const hasDressyFootwear = footwear.some(
      (g) => g.formality === 'formal' || g.formality === 'smart_casual',
    )
    if (!hasDressyFootwear) {
      gaps.push({
        id: 'missing-smart-footwear',
        priority: 'medium',
        title: 'Missing smart-casual or formal shoes',
        reason: 'Only casual/active footwear is available for dinners, meetings, or weddings.',
        suggestedItem: 'Dark brown suede loafers or black leather derby shoes',
        category: 'footwear',
      })
    }
    const hasRainFootwear = footwear.some((g) => g.rainSafe)
    if (!hasRainFootwear) {
      gaps.push({
        id: 'missing-rain-footwear',
        priority: 'low',
        title: 'No rain-safe footwear',
        reason: 'Monsoon or wet travel days benefit from one water-resistant shoe option.',
        suggestedItem: 'Weather-treated leather boots or dark trail runners',
        category: 'footwear',
      })
    }
  }

  // 5. Formal / Smart-casual top & bottom coverage
  const hasDressyTop = [...tops, ...outerwear].some(
    (g) => g.formality === 'formal' || g.formality === 'smart_casual',
  )
  const hasDressyBottom = bottoms.some(
    (g) => g.formality === 'formal' || g.formality === 'smart_casual',
  )
  if (tops.length > 0 && !hasDressyTop) {
    gaps.push({
      id: 'missing-smart-top',
      priority: 'medium',
      title: 'Missing smart-casual or formal top',
      reason: 'Your tops lean strictly casual/active, limiting dinner or office-ready outfits.',
      suggestedItem: 'Crisp white or navy button-down Oxford shirt',
      category: 'top',
    })
  }
  if (bottoms.length > 0 && !hasDressyBottom) {
    gaps.push({
      id: 'missing-smart-bottom',
      priority: 'medium',
      title: 'Missing smart-casual or formal bottom',
      reason: 'Add one tailored trouser or chino to elevate tees and shirts effortlessly.',
      suggestedItem: 'Slim navy or charcoal tailored chinos',
      category: 'bottom',
    })
  }

  // 6. Color balance / neutral anchors
  const hasLightNeutralTop = tops.some(
    (g) =>
      g.primaryColor === 'white' ||
      g.primaryColor === 'beige' ||
      g.primaryColor === 'grey',
  )
  const hasDarkNeutralBottom = bottoms.some(
    (g) =>
      g.primaryColor === 'black' ||
      g.primaryColor === 'navy' ||
      g.primaryColor === 'grey',
  )
  if (totalItems >= 4 && neutralRatio < 0.5) {
    gaps.push({
      id: 'low-neutral-ratio',
      priority: 'medium',
      title: 'Heavy on accent colors',
      reason: `Only ${Math.round(neutralRatio * 100)}% of your closet is neutral. Adding neutrals makes bold pieces much easier to pair.`,
      suggestedItem: 'White tee, grey sweater, or charcoal trousers',
      category: 'top',
    })
  } else if (tops.length >= 2 && !hasLightNeutralTop) {
    gaps.push({
      id: 'missing-light-neutral-top',
      priority: 'low',
      title: 'No light neutral top anchor',
      reason: 'A white, grey, or beige top breaks up dark bottoms and jackets cleanly.',
      suggestedItem: 'Heavyweight white cotton t-shirt or oatmeal knit',
      category: 'top',
    })
  } else if (bottoms.length >= 2 && !hasDarkNeutralBottom) {
    gaps.push({
      id: 'missing-dark-neutral-bottom',
      priority: 'low',
      title: 'No dark neutral bottom anchor',
      reason: 'A black, navy, or charcoal bottom pairs with almost every top color.',
      suggestedItem: 'Black or navy straight-leg trousers',
      category: 'bottom',
    })
  }

  // 7. Activewear check
  const hasActive = garments.some((g) => g.formality === 'active')
  if (totalItems >= 6 && !hasActive) {
    gaps.push({
      id: 'missing-activewear',
      priority: 'low',
      title: 'No dedicated activewear piece',
      reason: 'Having one workout or outdoor piece saves your everyday clothes on hikes and travel days.',
      suggestedItem: 'Moisture-wicking tee or athletic shorts',
      category: 'top',
    })
  }

  // 8. Accessories check
  if (totalItems >= 8 && accessories.length === 0) {
    gaps.push({
      id: 'missing-accessories',
      priority: 'low',
      title: 'No accessories logged',
      reason: 'A belt, cap, or scarf ties capsule outfits together with almost zero bag space.',
      suggestedItem: 'Reversible brown/black leather belt or compact cap',
      category: 'accessory',
    })
  }

  gaps.sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority])

  return {
    gaps,
    dustCollectors,
    topStaples,
    neutralRatio,
    totalItems,
    totalWears,
  }
}
