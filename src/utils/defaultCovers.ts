function toSvgDataUrl(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg.trim())}`;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function createDarkSouls3Cover(): string {
  return toSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600" width="400" height="600">
  <defs>
    <linearGradient id="dsBg" x1="0" y1="0" x2="0.4" y2="1">
      <stop offset="0%" stop-color="#1E1710"/>
      <stop offset="48%" stop-color="#13100E"/>
      <stop offset="100%" stop-color="#090807"/>
    </linearGradient>
    <radialGradient id="dsEmber" cx="52%" cy="40%" r="48%">
      <stop offset="0%" stop-color="#E5A93C" stop-opacity="0.58"/>
      <stop offset="45%" stop-color="#B94B1A" stop-opacity="0.24"/>
      <stop offset="100%" stop-color="#090807" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="dsArmor" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#4A3B2C"/>
      <stop offset="55%" stop-color="#231D18"/>
      <stop offset="100%" stop-color="#110E0C"/>
    </linearGradient>
  </defs>
  <rect width="400" height="600" fill="url(#dsBg)"/>
  <rect width="400" height="600" fill="url(#dsEmber)"/>
  <!-- Eclipse ring -->
  <circle cx="204" cy="184" r="96" fill="none" stroke="#E5A93C" stroke-opacity="0.35" stroke-width="2"/>
  <circle cx="204" cy="184" r="88" fill="#0B0908" fill-opacity="0.55"/>
  <!-- Knight silhouette -->
  <path d="M204 128 C222 128 234 146 234 168 L244 198 L272 246 L262 365 L146 365 L136 246 L166 198 L174 168 C174 146 186 128 204 128 Z" fill="url(#dsArmor)" stroke="#E5A93C" stroke-opacity="0.28" stroke-width="1.2"/>
  <path d="M188 150 L204 134 L220 150 L214 176 L194 176 Z" fill="#171310" stroke="#E5A93C" stroke-opacity="0.55" stroke-width="1"/>
  <!-- Coiled sword & embers -->
  <path d="M132 455 L268 308" stroke="#E5A93C" stroke-width="4" stroke-linecap="round" stroke-opacity="0.8"/>
  <path d="M248 314 L276 342" stroke="#D4932A" stroke-width="3" stroke-linecap="round"/>
  <circle cx="152" cy="390" r="3" fill="#F59E0B" fill-opacity="0.85"/>
  <circle cx="288" cy="226" r="2.2" fill="#FBBF24" fill-opacity="0.75"/>
  <circle cx="116" cy="242" r="2.5" fill="#EA580C" fill-opacity="0.7"/>
  <circle cx="242" cy="128" r="1.8" fill="#FDE68A" fill-opacity="0.8"/>
  <circle cx="312" cy="318" r="2.4" fill="#F59E0B" fill-opacity="0.65"/>
  <!-- Bottom vignette & title -->
  <rect y="360" width="400" height="240" fill="#090807" fill-opacity="0.72"/>
  <line x1="64" y1="306" x2="336" y2="306" stroke="#E5A93C" stroke-opacity="0.32" stroke-width="1"/>
  <text x="200" y="346" text-anchor="middle" fill="#F3E6CE" font-family="Georgia, serif" font-size="25" font-weight="700" letter-spacing="2">DARK SOULS III</text>
</svg>
`);
}

export function createEldenRingCover(): string {
  return toSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600" width="400" height="600">
  <defs>
    <linearGradient id="erBg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#121C1A"/>
      <stop offset="55%" stop-color="#0E1517"/>
      <stop offset="100%" stop-color="#080B0D"/>
    </linearGradient>
    <radialGradient id="erGlow" cx="50%" cy="42%" r="46%">
      <stop offset="0%" stop-color="#F6C86E" stop-opacity="0.5"/>
      <stop offset="50%" stop-color="#2C6E5B" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#080B0D" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="400" height="600" fill="url(#erBg)"/>
  <rect width="400" height="600" fill="url(#erGlow)"/>
  <!-- Great Rune Rings -->
  <g stroke="#EAB34B" fill="none" stroke-opacity="0.78">
    <circle cx="200" cy="245" r="76" stroke-width="3"/>
    <circle cx="174" cy="274" r="56" stroke-width="2.2" stroke-opacity="0.68"/>
    <circle cx="226" cy="274" r="56" stroke-width="2.2" stroke-opacity="0.68"/>
    <line x1="200" y1="126" x2="200" y2="380" stroke-width="2.8" stroke-opacity="0.75"/>
    <path d="M138 190 Q200 226 262 190" stroke-width="2.4" stroke-opacity="0.65"/>
  </g>
  <!-- Distant Erdtree silhouette -->
  <path d="M180 540 L194 420 L152 385 L196 400 L200 320 L204 400 L248 385 L206 420 L220 540 Z" fill="#0B1112" stroke="#EAB34B" stroke-opacity="0.25" stroke-width="1"/>
  <path d="M0 530 Q120 495 200 520 Q300 495 400 535 L400 600 L0 600 Z" fill="#06080A"/>
  <text x="200" y="96" text-anchor="middle" fill="#F2D79B" font-family="Georgia, serif" font-size="28" font-weight="700" letter-spacing="3">ELDEN RING</text>
</svg>
`);
}

export function createBaldursGate3Cover(): string {
  return toSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600" width="400" height="600">
  <defs>
    <linearGradient id="bg3Bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#1E1833"/>
      <stop offset="50%" stop-color="#14182B"/>
      <stop offset="100%" stop-color="#0B0C14"/>
    </linearGradient>
    <radialGradient id="bg3Core" cx="55%" cy="38%" r="48%">
      <stop offset="0%" stop-color="#E5A93C" stop-opacity="0.45"/>
      <stop offset="55%" stop-color="#7C3AED" stop-opacity="0.25"/>
      <stop offset="100%" stop-color="#0B0C14" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="400" height="600" fill="url(#bg3Bg)"/>
  <rect width="400" height="600" fill="url(#bg3Core)"/>
  <!-- Arcane Gate Arch -->
  <path d="M108 460 L108 245 A92 92 0 0 1 292 245 L292 460" fill="none" stroke="#E5A93C" stroke-opacity="0.45" stroke-width="2.5"/>
  <path d="M128 460 L128 250 A72 72 0 0 1 272 250 L272 460" fill="#0C0D16" fill-opacity="0.55" stroke="#A78BFA" stroke-opacity="0.32" stroke-width="1.5"/>
  <!-- D20 / Astral Prism Motif -->
  <polygon points="200,178 262,226 238,302 162,302 138,226" fill="#1F1938" stroke="#E5A93C" stroke-opacity="0.78" stroke-width="2.2"/>
  <polygon points="200,178 238,302 162,302" fill="none" stroke="#F3C264" stroke-opacity="0.45" stroke-width="1.3"/>
  <line x1="138" y1="226" x2="262" y2="226" stroke="#A78BFA" stroke-opacity="0.45" stroke-width="1.2"/>
  <!-- Title -->
  <text x="200" y="102" text-anchor="middle" fill="#F8E7C0" font-family="Georgia, serif" font-size="24" font-weight="700" letter-spacing="1.5">BALDUR'S GATE 3</text>
  <circle cx="200" cy="400" r="3" fill="#E5A93C" fill-opacity="0.8"/>
</svg>
`);
}

export function createObsStudioCover(): string {
  return toSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600" width="400" height="600">
  <defs>
    <linearGradient id="obsBg" x1="0" y1="0" x2="0.8" y2="1">
      <stop offset="0%" stop-color="#171B26"/>
      <stop offset="52%" stop-color="#10131C"/>
      <stop offset="100%" stop-color="#080A0F"/>
    </linearGradient>
    <radialGradient id="obsGlow" cx="50%" cy="38%" r="48%">
      <stop offset="0%" stop-color="#E5A93C" stop-opacity="0.34"/>
      <stop offset="48%" stop-color="#334155" stop-opacity="0.24"/>
      <stop offset="100%" stop-color="#080A0F" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="400" height="600" fill="url(#obsBg)"/>
  <rect width="400" height="600" fill="url(#obsGlow)"/>
  <!-- Outer studio lens ring -->
  <circle cx="200" cy="235" r="98" fill="#0B0E15" fill-opacity="0.72" stroke="#94A3B8" stroke-opacity="0.26" stroke-width="2"/>
  <circle cx="200" cy="235" r="76" fill="none" stroke="#E5A93C" stroke-opacity="0.52" stroke-width="2.5"/>
  <!-- Stylized 3-blade aperture emblem -->
  <path d="M200 170 A65 65 0 0 1 258 205 L218 228 A26 26 0 0 0 190 212 Z" fill="#E2E8F0" fill-opacity="0.82"/>
  <path d="M256 268 A65 65 0 0 1 186 298 L194 252 A26 26 0 0 0 222 246 Z" fill="#CBD5E1" fill-opacity="0.72"/>
  <path d="M142 252 A65 65 0 0 1 172 178 L188 220 A26 26 0 0 0 182 250 Z" fill="#94A3B8" fill-opacity="0.68"/>
  <circle cx="200" cy="235" r="14" fill="#E5A93C" fill-opacity="0.88"/>
  <!-- Recording indicator bar -->
  <rect x="132" y="380" width="136" height="32" rx="16" fill="#0F141F" stroke="#E5A93C" stroke-opacity="0.35" stroke-width="1.2"/>
  <circle cx="158" cy="396" r="5" fill="#EF4444"/>
  <text x="210" y="401" text-anchor="middle" fill="#E2E8F0" font-family="Segoe UI, system-ui, sans-serif" font-size="13" font-weight="700" letter-spacing="2">STUDIO</text>
  <text x="200" y="468" text-anchor="middle" fill="#F8FAFC" font-family="Segoe UI, system-ui, sans-serif" font-size="27" font-weight="700" letter-spacing="1.5">OBS STUDIO</text>
</svg>
`);
}

export function createDiscordCover(): string {
  return toSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600" width="400" height="600">
  <defs>
    <linearGradient id="dcBg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#1C2042"/>
      <stop offset="50%" stop-color="#13162D"/>
      <stop offset="100%" stop-color="#090B16"/>
    </linearGradient>
    <radialGradient id="dcGlow" cx="50%" cy="38%" r="50%">
      <stop offset="0%" stop-color="#818CF8" stop-opacity="0.48"/>
      <stop offset="55%" stop-color="#4F46E5" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#090B16" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="400" height="600" fill="url(#dcBg)"/>
  <rect width="400" height="600" fill="url(#dcGlow)"/>
  <!-- Acoustic wave rings -->
  <circle cx="200" cy="236" r="108" fill="none" stroke="#818CF8" stroke-opacity="0.18" stroke-width="1.5"/>
  <circle cx="200" cy="236" r="84" fill="#0F1329" fill-opacity="0.72" stroke="#818CF8" stroke-opacity="0.45" stroke-width="2"/>
  <!-- Minimalist comms/controller silhouette -->
  <rect x="148" y="202" width="104" height="68" rx="26" fill="#6366F1" fill-opacity="0.88"/>
  <circle cx="180" cy="236" r="10" fill="#0F1329"/>
  <circle cx="220" cy="236" r="10" fill="#0F1329"/>
  <!-- Voice equalizer bars -->
  <g fill="#A5B4FC" fill-opacity="0.7">
    <rect x="150" y="380" width="8" height="22" rx="4"/>
    <rect x="168" y="370" width="8" height="42" rx="4"/>
    <rect x="186" y="362" width="8" height="58" rx="4"/>
    <rect x="204" y="372" width="8" height="38" rx="4"/>
    <rect x="222" y="366" width="8" height="50" rx="4"/>
    <rect x="240" y="382" width="8" height="18" rx="4"/>
  </g>
  <text x="200" y="472" text-anchor="middle" fill="#EEF2FF" font-family="Segoe UI, system-ui, sans-serif" font-size="28" font-weight="700" letter-spacing="2.5">DISCORD</text>
</svg>
`);
}

/**
 * Generates an offline deterministic 2:3 dark obsidian SVG cover for any user-added item
 * when no custom image file is uploaded.
 */
export function generateFallbackCover(
  itemName: string,
  itemType: 'game' | 'app' = 'game'
): string {
  const defaultTitle = itemType === 'app' ? 'Нова програма' : 'Нова гра';
  const cleanTitle = (itemName.trim() || defaultTitle).slice(0, 32);
  const words = cleanTitle.split(/\s+/);
  const shouldSplit = cleanTitle.length > 14 && words.length > 1;
  const line1 = shouldSplit
    ? words.slice(0, Math.ceil(words.length / 2)).join(' ')
    : cleanTitle;
  const line2 = shouldSplit
    ? words.slice(Math.ceil(words.length / 2)).join(' ')
    : '';

  // Deterministic hue tint from name
  let hash = 0;
  for (let i = 0; i < cleanTitle.length; i += 1) {
    hash = (hash * 31 + cleanTitle.charCodeAt(i)) % 360;
  }
  const accentColors = ['#E5A93C', '#34D399', '#60A5FA', '#F472B6', '#A78BFA'];
  const accent = accentColors[Math.abs(hash) % accentColors.length];

  return toSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600" width="400" height="600">
  <defs>
    <linearGradient id="fbBg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#19202E"/>
      <stop offset="55%" stop-color="#11151F"/>
      <stop offset="100%" stop-color="#090B10"/>
    </linearGradient>
    <radialGradient id="fbGlow" cx="50%" cy="35%" r="55%">
      <stop offset="0%" stop-color="${accent}" stop-opacity="0.26"/>
      <stop offset="100%" stop-color="#090B10" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="400" height="600" fill="url(#fbBg)"/>
  <rect width="400" height="600" fill="url(#fbGlow)"/>
  <rect x="24" y="24" width="352" height="552" rx="14" fill="none" stroke="${accent}" stroke-opacity="0.18" stroke-width="1.5"/>
  <circle cx="200" cy="215" r="54" fill="none" stroke="${accent}" stroke-opacity="0.38" stroke-width="2"/>
  <path d="M174 215 L200 185 L226 215 L200 245 Z" fill="${accent}" fill-opacity="0.22" stroke="${accent}" stroke-opacity="0.7" stroke-width="1.5"/>
  <text x="200" y="346" text-anchor="middle" fill="#F1F5F9" font-family="Segoe UI, system-ui, sans-serif" font-size="24" font-weight="700">${escapeXml(line1)}</text>
  ${line2 ? `<text x="200" y="380" text-anchor="middle" fill="#CBD5E1" font-family="Segoe UI, system-ui, sans-serif" font-size="21" font-weight="600">${escapeXml(line2)}</text>` : ''}
</svg>
`);
}
