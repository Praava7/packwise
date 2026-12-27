import {
  COLOR_HEX_MAP,
  db,
  markDemoSeeded,
  type Garment,
  type GarmentCategory,
  type GarmentColor,
  type GarmentFit,
  type GarmentFormality,
  type GarmentPattern,
  type GarmentWarmth,
} from '../db/wardrobeDb'

type GarmentShape =
  | 'shirt'
  | 'tee'
  | 'polo'
  | 'hoodie'
  | 'sweater'
  | 'overshirt'
  | 'blazer'
  | 'windbreaker'
  | 'puffer'
  | 'chinos'
  | 'jeans'
  | 'shorts'
  | 'sneakers'
  | 'loafers'
  | 'runners'
  | 'belt'
  | 'cap'
  | 'scarf'

interface DemoSpec {
  id: string
  name: string
  category: GarmentCategory
  primaryColor: GarmentColor
  hex: string
  shape: GarmentShape
  warmth: GarmentWarmth
  formality: GarmentFormality
  rainSafe: boolean
  pattern: GarmentPattern
  fit: GarmentFit
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)))
}

function shadeHex(hex: string, percent: number): string {
  const clean = hex.replace('#', '')
  const num = Number.parseInt(clean, 16)
  const r = (num >> 16) & 255
  const g = (num >> 8) & 255
  const b = num & 255
  const factor = percent / 100
  const nr = percent >= 0 ? r + (255 - r) * factor : r * (1 + factor)
  const ng = percent >= 0 ? g + (255 - g) * factor : g * (1 + factor)
  const nb = percent >= 0 ? b + (255 - b) * factor : b * (1 + factor)
  return `#${clampByte(nr).toString(16).padStart(2, '0')}${clampByte(ng).toString(16).padStart(2, '0')}${clampByte(nb).toString(16).padStart(2, '0')}`
}

function isLightColor(hex: string): boolean {
  const clean = hex.replace('#', '')
  const num = Number.parseInt(clean, 16)
  const r = (num >> 16) & 255
  const g = (num >> 8) & 255
  const b = num & 255
  return (r * 299 + g * 587 + b * 114) / 1000 > 195
}

function renderGarmentShape(shape: GarmentShape, base: string): string {
  const light = isLightColor(base)
  const hi = shadeHex(base, light ? -4 : 18)
  const lo = shadeHex(base, light ? -16 : -28)
  const edge = light ? shadeHex(base, -26) : shadeHex(base, -40)
  const stitch = light ? shadeHex(base, -30) : shadeHex(base, 36)
  const detail = light ? '#94A3B8' : 'rgba(255,255,255,0.28)'

  switch (shape) {
    case 'tee':
      return `
        <path d="M74 52 L96 44 Q120 58 144 44 L166 52 L202 82 L182 108 L162 94 L162 194 Q120 200 78 194 L78 94 L58 108 L38 82 Z" fill="${base}" stroke="${edge}" stroke-width="2" stroke-linejoin="round"/>
        <path d="M96 44 Q120 72 144 44 Q120 60 96 44 Z" fill="${lo}" stroke="${edge}" stroke-width="1.5"/>
        <path d="M98 48 Q120 68 142 48" fill="none" stroke="${stitch}" stroke-width="1.2" stroke-dasharray="2 2"/>
        <path d="M78 186 Q120 192 162 186" fill="none" stroke="${detail}" stroke-width="1.2"/>
        <path d="M44 88 L64 102 M196 88 L176 102" fill="none" stroke="${detail}" stroke-width="1.2"/>
      `

    case 'polo':
      return `
        <path d="M76 50 L98 42 Q120 54 142 42 L164 50 L200 82 L180 108 L162 94 L162 194 Q120 200 78 194 L78 94 L60 108 L40 82 Z" fill="${base}" stroke="${edge}" stroke-width="2" stroke-linejoin="round"/>
        <path d="M92 44 L120 66 L104 72 L86 52 Z" fill="${hi}" stroke="${edge}" stroke-width="1.5" stroke-linejoin="round"/>
        <path d="M148 44 L120 66 L136 72 L154 52 Z" fill="${hi}" stroke="${edge}" stroke-width="1.5" stroke-linejoin="round"/>
        <rect x="115" y="66" width="10" height="34" rx="2" fill="${lo}" stroke="${edge}" stroke-width="1.2"/>
        <circle cx="120" cy="76" r="2.2" fill="${light ? '#64748B' : '#E2E8F0'}"/>
        <circle cx="120" cy="89" r="2.2" fill="${light ? '#64748B' : '#E2E8F0'}"/>
        <path d="M46 87 L65 101 M194 87 L175 101" fill="none" stroke="${detail}" stroke-width="2.5"/>
      `

    case 'shirt':
      return `
        <path d="M76 48 L98 38 Q120 46 142 38 L164 48 L200 108 L192 172 L172 174 L170 112 L162 100 L162 196 Q120 204 78 196 L78 100 L70 112 L68 174 L48 172 L40 108 Z" fill="${base}" stroke="${edge}" stroke-width="2" stroke-linejoin="round"/>
        <path d="M96 40 Q120 56 144 40 L144 50 Q120 64 96 50 Z" fill="${lo}" stroke="${edge}" stroke-width="1.2"/>
        <path d="M96 40 L118 66 L98 76 L84 52 Z" fill="${hi}" stroke="${edge}" stroke-width="1.5" stroke-linejoin="round"/>
        <path d="M144 40 L122 66 L142 76 L156 52 Z" fill="${hi}" stroke="${edge}" stroke-width="1.5" stroke-linejoin="round"/>
        <rect x="115" y="64" width="10" height="134" fill="${hi}" stroke="${edge}" stroke-width="1.2"/>
        <circle cx="120" cy="80" r="2.2" fill="${detail}"/>
        <circle cx="120" cy="106" r="2.2" fill="${detail}"/>
        <circle cx="120" cy="132" r="2.2" fill="${detail}"/>
        <circle cx="120" cy="158" r="2.2" fill="${detail}"/>
        <circle cx="120" cy="182" r="2.2" fill="${detail}"/>
        <path d="M132 94 H152 V114 Q142 120 132 114 Z" fill="none" stroke="${detail}" stroke-width="1.4"/>
        <line x1="49" y1="164" x2="68" y2="166" stroke="${edge}" stroke-width="1.4"/>
        <line x1="191" y1="164" x2="172" y2="166" stroke="${edge}" stroke-width="1.4"/>
      `

    case 'hoodie':
      return `
        <path d="M88 64 Q86 28 120 26 Q154 28 152 64 Z" fill="${lo}" stroke="${edge}" stroke-width="2" stroke-linejoin="round"/>
        <path d="M98 62 Q100 38 120 36 Q140 38 142 62 Q120 74 98 62 Z" fill="${shadeHex(lo, -14)}"/>
        <path d="M72 62 L94 56 Q120 70 146 56 L168 62 L202 116 L186 176 L168 174 L164 118 L160 112 L160 196 H80 L80 112 L76 118 L72 174 L54 176 L38 116 Z" fill="${base}" stroke="${edge}" stroke-width="2" stroke-linejoin="round"/>
        <path d="M110 64 V102 M130 64 V98" fill="none" stroke="${light ? '#475569' : '#E2E8F0'}" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M92 142 H148 L156 176 H84 Z" fill="${hi}" stroke="${edge}" stroke-width="1.6" stroke-linejoin="round"/>
        <rect x="80" y="182" width="80" height="14" rx="2" fill="${lo}" stroke="${edge}" stroke-width="1.5"/>
        <line x1="54" y1="166" x2="72" y2="166" stroke="${edge}" stroke-width="5"/>
        <line x1="168" y1="166" x2="186" y2="166" stroke="${edge}" stroke-width="5"/>
      `

    case 'sweater':
      return `
        <path d="M74 54 L96 42 Q120 56 144 42 L166 54 L202 110 L186 174 L168 172 L166 112 L162 104 L162 194 H78 L78 104 L74 112 L72 172 L54 174 L38 110 Z" fill="${base}" stroke="${edge}" stroke-width="2" stroke-linejoin="round"/>
        <path d="M94 42 Q120 68 146 42 Q120 58 94 42 Z" fill="${lo}" stroke="${edge}" stroke-width="2"/>
        <rect x="78" y="180" width="84" height="14" rx="2" fill="${lo}" stroke="${edge}" stroke-width="1.5"/>
        <path d="M94 182 V192 M108 182 V192 M120 182 V192 M132 182 V192 M146 182 V192" stroke="${edge}" stroke-width="1.2" opacity="0.5"/>
        <path d="M84 96 H156 M84 124 H156 M84 152 H156" stroke="${hi}" stroke-width="1.3" opacity="0.5" stroke-dasharray="4 4"/>
        <line x1="54" y1="163" x2="72" y2="164" stroke="${lo}" stroke-width="8"/>
        <line x1="168" y1="164" x2="186" y2="163" stroke="${lo}" stroke-width="8"/>
      `

    case 'overshirt':
      return `
        <path d="M74 50 L96 40 Q120 48 144 40 L166 50 L204 112 L192 178 L170 176 L168 114 L164 102 L164 198 H76 L76 102 L72 114 L70 176 L48 178 L36 112 Z" fill="${base}" stroke="${edge}" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M94 40 L119 66 L96 76 L80 54 Z" fill="${hi}" stroke="${edge}" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M146 40 L121 66 L144 76 L160 54 Z" fill="${hi}" stroke="${edge}" stroke-width="1.8" stroke-linejoin="round"/>
        <line x1="120" y1="66" x2="120" y2="198" stroke="${edge}" stroke-width="2.2"/>
        <circle cx="120" cy="84" r="3" fill="${lo}" stroke="${stitch}" stroke-width="1"/>
        <circle cx="120" cy="116" r="3" fill="${lo}" stroke="${stitch}" stroke-width="1"/>
        <circle cx="120" cy="148" r="3" fill="${lo}" stroke="${stitch}" stroke-width="1"/>
        <circle cx="120" cy="180" r="3" fill="${lo}" stroke="${stitch}" stroke-width="1"/>
        <rect x="86" y="96" width="24" height="30" rx="2" fill="${hi}" stroke="${edge}" stroke-width="1.5"/>
        <path d="M86 96 H110 L98 106 Z" fill="${lo}" stroke="${edge}" stroke-width="1.3"/>
        <rect x="130" y="96" width="24" height="30" rx="2" fill="${hi}" stroke="${edge}" stroke-width="1.5"/>
        <path d="M130 96 H154 L142 106 Z" fill="${lo}" stroke="${edge}" stroke-width="1.3"/>
      `

    case 'blazer':
      return `
        <path d="M70 50 L98 38 L120 82 L142 38 L170 50 L204 114 L192 178 L172 176 L168 114 L164 108 L168 200 L122 200 L120 156 L118 200 L72 200 L76 108 L72 114 L68 176 L48 178 L36 114 Z" fill="${base}" stroke="${edge}" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M98 38 L120 82 L120 128 L96 100 L82 68 L94 60 L86 50 Z" fill="${hi}" stroke="${edge}" stroke-width="1.6" stroke-linejoin="round"/>
        <path d="M142 38 L120 82 L120 128 L144 100 L158 68 L146 60 L154 50 Z" fill="${hi}" stroke="${edge}" stroke-width="1.6" stroke-linejoin="round"/>
        <path d="M98 38 L120 82 L142 38 Q120 44 98 38 Z" fill="#F8FAFC" stroke="${edge}" stroke-width="1.2"/>
        <line x1="136" y1="98" x2="156" y2="98" stroke="${stitch}" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M136 97 L142 89 L148 97 Z" fill="#F8FAFC" opacity="0.85"/>
        <circle cx="120" cy="136" r="3.4" fill="${lo}" stroke="${stitch}" stroke-width="1.1"/>
        <circle cx="120" cy="156" r="3.4" fill="${lo}" stroke="${stitch}" stroke-width="1.1"/>
        <line x1="84" y1="158" x2="106" y2="158" stroke="${edge}" stroke-width="2"/>
        <line x1="134" y1="158" x2="156" y2="158" stroke="${edge}" stroke-width="2"/>
      `

    case 'windbreaker':
      return `
        <path d="M88 58 Q88 26 120 24 Q152 26 152 58 Z" fill="${lo}" stroke="${edge}" stroke-width="2"/>
        <path d="M72 58 L96 48 Q120 60 144 48 L168 58 L204 114 L188 176 L170 174 L166 116 L162 110 L164 198 H76 L78 110 L74 116 L70 174 L52 176 L36 114 Z" fill="${base}" stroke="${edge}" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M96 48 L120 66 L144 48 Q120 38 96 48 Z" fill="${hi}" stroke="${edge}" stroke-width="1.5"/>
        <line x1="120" y1="64" x2="120" y2="198" stroke="#38BDF8" stroke-width="3" stroke-linecap="round"/>
        <path d="M82 134 L106 168 M158 134 L134 168" stroke="${stitch}" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M44 110 Q74 88 94 74" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="3" stroke-linecap="round"/>
      `

    case 'puffer':
      return `
        <rect x="92" y="34" width="56" height="22" rx="8" fill="${lo}" stroke="${edge}" stroke-width="2"/>
        <path d="M72 56 L92 50 H148 L168 56 L204 114 L188 176 L166 174 L164 114 L162 194 Q120 202 78 194 L76 114 L74 174 L52 176 L36 114 Z" fill="${base}" stroke="${edge}" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M78 86 Q120 92 162 86 M78 114 Q120 120 162 114 M78 142 Q120 148 162 142 M78 170 Q120 176 162 170" fill="none" stroke="${edge}" stroke-width="2.2"/>
        <path d="M82 72 Q120 77 158 72 M82 100 Q120 105 158 100 M82 128 Q120 133 158 128 M82 156 Q120 161 158 156" fill="none" stroke="${hi}" stroke-width="3" opacity="0.55"/>
        <path d="M48 106 L74 114 M44 134 L72 140 M192 106 L166 114 M196 134 L168 140" stroke="${edge}" stroke-width="1.8"/>
        <line x1="120" y1="36" x2="120" y2="196" stroke="${shadeHex(base, 40)}" stroke-width="2.6"/>
      `

    case 'chinos':
      return `
        <path d="M76 34 H164 L172 204 H134 L120 98 L106 204 H68 Z" fill="${base}" stroke="${edge}" stroke-width="2.2" stroke-linejoin="round"/>
        <rect x="76" y="34" width="88" height="14" rx="2" fill="${lo}" stroke="${edge}" stroke-width="1.6"/>
        <rect x="92" y="33" width="4" height="16" fill="${hi}"/>
        <rect x="144" y="33" width="4" height="16" fill="${hi}"/>
        <circle cx="120" cy="41" r="2.6" fill="${detail}"/>
        <line x1="120" y1="48" x2="120" y2="96" stroke="${edge}" stroke-width="1.6"/>
        <path d="M78 52 L98 84 M162 52 L142 84" fill="none" stroke="${edge}" stroke-width="1.6"/>
        <line x1="94" y1="90" x2="88" y2="196" stroke="${detail}" stroke-width="1.4" opacity="0.7"/>
        <line x1="146" y1="90" x2="152" y2="196" stroke="${detail}" stroke-width="1.4" opacity="0.7"/>
      `

    case 'jeans':
      return `
        <path d="M74 34 H166 L174 204 H135 L120 100 L105 204 H66 Z" fill="${base}" stroke="${edge}" stroke-width="2.2" stroke-linejoin="round"/>
        <rect x="74" y="34" width="92" height="15" rx="2" fill="${lo}" stroke="${edge}" stroke-width="1.6"/>
        <path d="M74 49 H166" stroke="#D9A05B" stroke-width="1.4" stroke-dasharray="3 2"/>
        <path d="M76 58 Q96 62 100 84 M164 58 Q144 62 140 84" fill="none" stroke="#D9A05B" stroke-width="1.6"/>
        <path d="M120 49 V94 Q120 99 128 96" fill="none" stroke="#D9A05B" stroke-width="1.4"/>
        <ellipse cx="90" cy="128" rx="10" ry="34" fill="${hi}" opacity="0.22"/>
        <ellipse cx="150" cy="128" rx="10" ry="34" fill="${hi}" opacity="0.22"/>
        <path d="M68 196 H104 M136 196 H172" stroke="#D9A05B" stroke-width="1.5" stroke-dasharray="3 2"/>
      `

    case 'shorts':
      return `
        <path d="M66 56 H174 L188 182 H130 L120 128 L110 182 H52 Z" fill="${base}" stroke="${edge}" stroke-width="2.2" stroke-linejoin="round"/>
        <rect x="66" y="56" width="108" height="18" rx="3" fill="${lo}" stroke="${edge}" stroke-width="1.8"/>
        <path d="M68 65 H172" stroke="${detail}" stroke-width="1.2" stroke-dasharray="3 3"/>
        <path d="M114 74 Q108 92 104 102 M126 74 Q132 92 136 102" fill="none" stroke="#E2E8F0" stroke-width="2.2" stroke-linecap="round"/>
        <line x1="60" y1="168" x2="108" y2="168" stroke="${stitch}" stroke-width="1.6" stroke-dasharray="4 3"/>
        <line x1="132" y1="168" x2="180" y2="168" stroke="${stitch}" stroke-width="1.6" stroke-dasharray="4 3"/>
      `

    case 'sneakers':
      return `
        <path d="M36 144 C36 122 46 102 60 98 L94 114 C116 116 142 106 164 114 C188 122 204 132 206 144 Z" fill="${base}" stroke="${edge}" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M34 144 H206 C208 156 200 162 188 162 H50 C36 162 32 156 34 144 Z" fill="#F8FAFC" stroke="#94A3B8" stroke-width="2"/>
        <path d="M38 154 H200" stroke="#CBD5E1" stroke-width="1.2"/>
        <path d="M98 114 L112 106 M112 117 L126 109 M126 120 L140 112" stroke="${light ? '#94A3B8' : '#E2E8F0'}" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M44 106 Q56 124 84 128" fill="none" stroke="${edge}" stroke-width="1.4" opacity="0.5"/>
        <path d="M56 102 L48 92 L62 96 Z" fill="${shadeHex(base, -18)}" stroke="${edge}" stroke-width="1.4"/>
      `

    case 'loafers':
      return `
        <path d="M34 138 C36 116 50 104 68 104 C82 118 104 118 122 106 C144 112 174 118 198 130 C206 135 208 144 204 148 H36 Z" fill="${base}" stroke="${edge}" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M36 148 H204 V156 H104 L94 164 H38 Z" fill="#2A1C15" stroke="#1E140F" stroke-width="1.6" stroke-linejoin="round"/>
        <path d="M110 116 L138 112 L144 132 L116 134 Z" fill="${lo}" stroke="${edge}" stroke-width="1.6" stroke-linejoin="round"/>
        <line x1="120" y1="122" x2="134" y2="120" stroke="${hi}" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M150 124 Q176 130 198 138" fill="none" stroke="${hi}" stroke-width="1.6" opacity="0.5"/>
      `

    case 'runners':
      return `
        <path d="M34 140 C38 116 50 100 66 96 L96 114 C118 114 146 102 168 112 C188 120 202 130 206 140 Z" fill="${base}" stroke="${edge}" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M32 140 H208 L204 156 L192 152 L180 158 L166 152 L152 158 L138 152 L124 158 L110 152 L96 158 L82 152 L68 158 L54 152 L40 156 Z" fill="#E2E8F0" stroke="#64748B" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M36 144 H204" stroke="#334155" stroke-width="2.2"/>
        <path d="M72 136 L112 118 L142 134" fill="none" stroke="${hi}" stroke-width="4" stroke-linecap="round" opacity="0.7"/>
        <path d="M104 114 L118 106 M120 116 L134 108" stroke="#F8FAFC" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M174 118 Q194 126 204 140" fill="none" stroke="${lo}" stroke-width="4" stroke-linecap="round"/>
      `

    case 'belt':
      return `
        <ellipse cx="120" cy="120" rx="74" ry="52" fill="none" stroke="${base}" stroke-width="22"/>
        <ellipse cx="120" cy="120" rx="74" ry="52" fill="none" stroke="${edge}" stroke-width="2.2"/>
        <ellipse cx="120" cy="120" rx="63" ry="41" fill="none" stroke="${edge}" stroke-width="1.8"/>
        <ellipse cx="120" cy="120" rx="74" ry="52" fill="none" stroke="${hi}" stroke-width="1.5" stroke-dasharray="3 3" opacity="0.5"/>
        <rect x="102" y="152" width="36" height="32" rx="5" fill="#CBD5E1" stroke="#475569" stroke-width="2.2"/>
        <rect x="110" y="159" width="20" height="18" rx="3" fill="${shadeHex('#CBD5E1', -20)}"/>
        <line x1="120" y1="158" x2="120" y2="176" stroke="#475569" stroke-width="3" stroke-linecap="round"/>
        <circle cx="88" cy="166" r="2.2" fill="#0F172A"/>
        <circle cx="76" cy="160" r="2.2" fill="#0F172A"/>
      `

    case 'cap':
      return `
        <path d="M46 136 C46 84 82 64 124 64 C166 64 188 92 188 136 Z" fill="${base}" stroke="${edge}" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M124 64 C104 82 96 108 96 136 M124 64 C144 82 152 108 152 136" fill="none" stroke="${edge}" stroke-width="1.5" opacity="0.65"/>
        <circle cx="124" cy="64" r="5" fill="${lo}" stroke="${edge}" stroke-width="1.5"/>
        <path d="M120 132 C156 126 196 128 212 146 C194 156 146 154 110 144 Z" fill="${lo}" stroke="${edge}" stroke-width="2" stroke-linejoin="round"/>
        <path d="M46 134 Q100 140 162 132" fill="none" stroke="${stitch}" stroke-width="1.5" stroke-dasharray="3 2"/>
      `

    case 'scarf':
      return `
        <path d="M84 44 H146 L142 184 H88 Z" fill="${lo}" stroke="${edge}" stroke-width="2" stroke-linejoin="round"/>
        <path d="M74 68 Q120 88 166 68 L174 166 H128 L120 112 L112 166 H66 Z" fill="${base}" stroke="${edge}" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M70 114 H116 M124 114 H170 M68 144 H114 M126 144 H172" stroke="${hi}" stroke-width="3" opacity="0.5"/>
        <path d="M72 166 V186 M82 166 V188 M92 166 V186 M102 166 V188 M136 166 V188 M146 166 V186 M156 166 V188 M166 166 V186" stroke="${edge}" stroke-width="2.4" stroke-linecap="round"/>
      `
  }
}

export function buildGarmentSvgDataUri(shape: GarmentShape, hex: string): string {
  const light = isLightColor(hex)
  const bgTop = light ? '#E8ECF2' : '#F6F7F9'
  const bgBottom = light ? '#DCE2EA' : '#ECEFF3'
  const shadow = light ? 'rgba(15,23,42,0.10)' : 'rgba(15,23,42,0.12)'

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240" preserveAspectRatio="xMidYMid slice">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${bgTop}"/>
      <stop offset="100%" stop-color="${bgBottom}"/>
    </linearGradient>
    <filter id="drop" x="-15%" y="-15%" width="130%" height="135%">
      <feDropShadow dx="0" dy="8" stdDeviation="6" flood-color="${shadow}"/>
    </filter>
  </defs>
  <rect width="240" height="240" fill="url(#bg)"/>
  <g filter="url(#drop)">
    ${renderGarmentShape(shape, hex)}
  </g>
</svg>`

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

const DEFAULT_SHAPE_BY_CATEGORY: Record<GarmentCategory, GarmentShape> = {
  top: 'tee',
  bottom: 'chinos',
  outerwear: 'overshirt',
  footwear: 'sneakers',
  accessory: 'cap',
}

export function generateGarmentPlaceholderSvg(
  category: GarmentCategory,
  color: GarmentColor,
): string {
  return buildGarmentSvgDataUri(DEFAULT_SHAPE_BY_CATEGORY[category], COLOR_HEX_MAP[color])
}

const DEMO_SPECS: readonly DemoSpec[] = [
  // Tops (6)
  {
    id: 'demo-01',
    name: 'White Linen Shirt',
    category: 'top',
    primaryColor: 'white',
    hex: '#F8FAFC',
    shape: 'shirt',
    warmth: 'light',
    formality: 'smart_casual',
    rainSafe: false,
    pattern: 'solid',
    fit: 'relaxed',
  },
  {
    id: 'demo-02',
    name: 'Black Crewneck Tee',
    category: 'top',
    primaryColor: 'black',
    hex: '#1E293B',
    shape: 'tee',
    warmth: 'light',
    formality: 'casual',
    rainSafe: false,
    pattern: 'solid',
    fit: 'slim',
  },
  {
    id: 'demo-03',
    name: 'Crisp Blue Dress Shirt',
    category: 'top',
    primaryColor: 'blue',
    hex: '#60A5FA',
    shape: 'shirt',
    warmth: 'light',
    formality: 'formal',
    rainSafe: false,
    pattern: 'striped',
    fit: 'tailored',
  },
  {
    id: 'demo-04',
    name: 'Navy Performance Polo',
    category: 'top',
    primaryColor: 'navy',
    hex: '#1E3A5F',
    shape: 'polo',
    warmth: 'light',
    formality: 'active',
    rainSafe: true,
    pattern: 'solid',
    fit: 'regular',
  },
  {
    id: 'demo-05',
    name: 'Grey Cotton Hoodie',
    category: 'top',
    primaryColor: 'grey',
    hex: '#6B7280',
    shape: 'hoodie',
    warmth: 'heavy',
    formality: 'casual',
    rainSafe: false,
    pattern: 'solid',
    fit: 'relaxed',
  },
  {
    id: 'demo-06',
    name: 'Burgundy Knit Sweater',
    category: 'top',
    primaryColor: 'burgundy',
    hex: '#7F1D3A',
    shape: 'sweater',
    warmth: 'medium',
    formality: 'smart_casual',
    rainSafe: false,
    pattern: 'solid',
    fit: 'regular',
  },

  // Bottoms (4)
  {
    id: 'demo-07',
    name: 'Navy Chinos',
    category: 'bottom',
    primaryColor: 'navy',
    hex: '#1E3A5F',
    shape: 'chinos',
    warmth: 'medium',
    formality: 'smart_casual',
    rainSafe: false,
    pattern: 'solid',
    fit: 'slim',
  },
  {
    id: 'demo-08',
    name: 'Dark Indigo Jeans',
    category: 'bottom',
    primaryColor: 'blue',
    hex: '#28426B',
    shape: 'jeans',
    warmth: 'medium',
    formality: 'casual',
    rainSafe: false,
    pattern: 'solid',
    fit: 'regular',
  },
  {
    id: 'demo-09',
    name: 'Beige Linen Trousers',
    category: 'bottom',
    primaryColor: 'beige',
    hex: '#D6C4A5',
    shape: 'chinos',
    warmth: 'light',
    formality: 'formal',
    rainSafe: false,
    pattern: 'solid',
    fit: 'relaxed',
  },
  {
    id: 'demo-10',
    name: 'Charcoal Track Shorts',
    category: 'bottom',
    primaryColor: 'black',
    hex: '#27303F',
    shape: 'shorts',
    warmth: 'light',
    formality: 'active',
    rainSafe: true,
    pattern: 'solid',
    fit: 'regular',
  },

  // Outerwear (4)
  {
    id: 'demo-11',
    name: 'Olive Overshirt',
    category: 'outerwear',
    primaryColor: 'olive',
    hex: '#556B2F',
    shape: 'overshirt',
    warmth: 'medium',
    formality: 'smart_casual',
    rainSafe: false,
    pattern: 'checked',
    fit: 'regular',
  },
  {
    id: 'demo-12',
    name: 'Charcoal Blazer',
    category: 'outerwear',
    primaryColor: 'grey',
    hex: '#475569',
    shape: 'blazer',
    warmth: 'medium',
    formality: 'formal',
    rainSafe: false,
    pattern: 'solid',
    fit: 'tailored',
  },
  {
    id: 'demo-13',
    name: 'Waterproof Windbreaker',
    category: 'outerwear',
    primaryColor: 'black',
    hex: '#18202F',
    shape: 'windbreaker',
    warmth: 'light',
    formality: 'active',
    rainSafe: true,
    pattern: 'solid',
    fit: 'relaxed',
  },
  {
    id: 'demo-14',
    name: 'Navy Quilted Puffer',
    category: 'outerwear',
    primaryColor: 'navy',
    hex: '#1E3A5F',
    shape: 'puffer',
    warmth: 'heavy',
    formality: 'casual',
    rainSafe: true,
    pattern: 'solid',
    fit: 'regular',
  },

  // Footwear (3)
  {
    id: 'demo-15',
    name: 'White Minimal Sneakers',
    category: 'footwear',
    primaryColor: 'white',
    hex: '#F8FAFC',
    shape: 'sneakers',
    warmth: 'light',
    formality: 'casual',
    rainSafe: false,
    pattern: 'solid',
    fit: 'regular',
  },
  {
    id: 'demo-16',
    name: 'Brown Penny Loafers',
    category: 'footwear',
    primaryColor: 'brown',
    hex: '#7C4A2D',
    shape: 'loafers',
    warmth: 'medium',
    formality: 'formal',
    rainSafe: false,
    pattern: 'solid',
    fit: 'tailored',
  },
  {
    id: 'demo-17',
    name: 'Olive Trail Runners',
    category: 'footwear',
    primaryColor: 'olive',
    hex: '#556B2F',
    shape: 'runners',
    warmth: 'medium',
    formality: 'active',
    rainSafe: true,
    pattern: 'solid',
    fit: 'regular',
  },

  // Accessories (3)
  {
    id: 'demo-18',
    name: 'Brown Leather Belt',
    category: 'accessory',
    primaryColor: 'brown',
    hex: '#7C4A2D',
    shape: 'belt',
    warmth: 'light',
    formality: 'formal',
    rainSafe: false,
    pattern: 'solid',
    fit: 'regular',
  },
  {
    id: 'demo-19',
    name: 'Black Baseball Cap',
    category: 'accessory',
    primaryColor: 'black',
    hex: '#1E293B',
    shape: 'cap',
    warmth: 'light',
    formality: 'casual',
    rainSafe: true,
    pattern: 'printed',
    fit: 'regular',
  },
  {
    id: 'demo-20',
    name: 'Burgundy Wool Scarf',
    category: 'accessory',
    primaryColor: 'burgundy',
    hex: '#7F1D3A',
    shape: 'scarf',
    warmth: 'heavy',
    formality: 'smart_casual',
    rainSafe: false,
    pattern: 'checked',
    fit: 'relaxed',
  },
]

export const DEMO_ITEM_COUNT = DEMO_SPECS.length

export function createDemoGarments(): Garment[] {
  const baseTime = 1700000000000
  return DEMO_SPECS.map((spec, index) => ({
    id: spec.id,
    name: spec.name,
    category: spec.category,
    primaryColor: spec.primaryColor,
    warmth: spec.warmth,
    formality: spec.formality,
    rainSafe: spec.rainSafe,
    pattern: spec.pattern,
    fit: spec.fit,
    imageData: buildGarmentSvgDataUri(spec.shape, spec.hex),
    isClean: true,
    wearCount: 0,
    isDemo: true,
    // Keep stable descending order matching the curated catalog list.
    createdAt: baseTime + (DEMO_SPECS.length - index) * 1000,
  }))
}

/**
 * Idempotently seeds the 20 bundled demo garments using deterministic IDs
 * so repeated calls or page reloads never create duplicates.
 */
export async function seedDemoCloset(): Promise<Garment[]> {
  const items = createDemoGarments()
  await db.transaction('rw', db.garments, async () => {
    await db.garments.bulkPut(items)
  })
  markDemoSeeded()
  return items
}
