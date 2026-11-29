export type PaletteMode = 'light' | 'dark'

export interface PaletteColors {
  bg: string
  text: string
  accent: string
}

export interface PaletteChoice {
  scheme: string
  custom: PaletteColors | null
  tokens?: Record<string, string>
}

export type PalettePair = Record<PaletteMode, PaletteChoice>
export interface PalettePreset extends PaletteColors {
  key: string
  tokens?: Record<string, string>
}
export type PaletteCatalog = Record<PaletteMode, readonly PalettePreset[]>

// Offline defaults mirror the catalog returned by GET /api/v1/palettes.
export const PALETTE_PRESETS: PaletteCatalog = {
  light: [
    { key: 'default', bg: '#FFFFFF', text: '#0F1A1C', accent: '#007A52' },
    { key: 'paper', bg: '#FAF5EA', text: '#3A3126', accent: '#00704B' },
    { key: 'mist', bg: '#F2F4F7', text: '#1F2733', accent: '#00704B' },
    { key: 'snow', bg: '#ECEFF4', text: '#2E3440', accent: '#3D6A8A' },
    { key: 'latte', bg: '#EFF1F5', text: '#4C4F69', accent: '#2F8A26' }
  ],
  dark: [
    { key: 'default', bg: '#22272E', text: '#ADBAC7', accent: '#4DB58E' },
    { key: 'deep', bg: '#141618', text: '#D6DADD', accent: '#3FB98A' },
    { key: 'graphite', bg: '#313338', text: '#C7CBD1', accent: '#4DB58E' },
    { key: 'nord', bg: '#2E3440', text: '#D8DEE9', accent: '#A3BE8C' },
    { key: 'mocha', bg: '#1E1E2E', text: '#CDD6F4', accent: '#A6E3A1' }
  ]
}

export function normalizeHex(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const hex = value.trim().toUpperCase()
  if (/^#[0-9A-F]{6}$/.test(hex)) return hex
  if (/^#[0-9A-F]{3}$/.test(hex)) return hex.replace(/[0-9A-F]/g, '$&$&')
  return null
}

export function normalizePaletteColors(value: unknown): PaletteColors | null {
  if (!value || typeof value !== 'object') return null
  const colors = value as Partial<PaletteColors>
  const bg = normalizeHex(colors.bg)
  const text = normalizeHex(colors.text)
  const accent = normalizeHex(colors.accent)
  return bg && text && accent ? { bg, text, accent } : null
}

function tokenColors(mode: PaletteMode, tokens?: Record<string, string>): PaletteColors | null {
  return normalizePaletteColors({
    bg: tokens?.['--bg'],
    text: tokens?.[mode === 'light' ? '--ink' : '--body'],
    accent: tokens?.['--primary']
  })
}

export function normalizePalette(mode: PaletteMode, value: unknown, catalog = PALETTE_PRESETS): PaletteChoice {
  const choice = value && typeof value === 'object' ? value as Partial<PaletteChoice> : {}
  const custom = normalizePaletteColors(choice.custom)
  const scheme = choice.scheme
  const recognized = typeof scheme === 'string' && scheme.length > 0 && (
    scheme === 'custom' ? !!custom : catalog[mode].some(preset => preset.key === scheme) || !!tokenColors(mode, choice.tokens)
  )
  if (!recognized) return { scheme: 'default', custom }
  return choice.tokens ? { scheme, custom, tokens: choice.tokens } : { scheme, custom }
}

export function paletteColors(mode: PaletteMode, choice: PaletteChoice, catalog = PALETTE_PRESETS): PaletteColors {
  if (choice.scheme === 'custom' && choice.custom) return normalizePaletteColors(choice.custom) ?? PALETTE_PRESETS[mode][0]
  return tokenColors(mode, choice.tokens)
    ?? normalizePaletteColors(catalog[mode].find(preset => preset.key === choice.scheme))
    ?? PALETTE_PRESETS[mode][0]
}

function rgb(hex: string): number[] {
  return [1, 3, 5].map(start => parseInt(hex.slice(start, start + 2), 16))
}

function mix(a: string, b: string, weight: number): string {
  const channels = rgb(b)
  return '#' + rgb(a).map((value, i) =>
    Math.round(value + (channels[i] - value) * weight).toString(16).padStart(2, '0')
  ).join('').toUpperCase()
}

function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map(value => {
    const channel = value / 255
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrastRatio(a: string, b: string): number {
  const first = luminance(a)
  const second = luminance(b)
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05)
}

// Keep this derivation in sync with internal/palette.Derive in nodeloc.
export function deriveWebPalette(mode: PaletteMode, colors: PaletteColors): Record<string, string> {
  const { bg, text, accent } = colors
  const dark = mode === 'dark'
  const surface = (weight: number): string => mix(bg, text, weight)
  const ink = dark ? mix(text, '#FFFFFF', 0.18) : text
  return {
    '--bg': bg,
    '--surface': surface(dark ? 0.045 : 0.0375),
    '--hover': surface(dark ? 0.08 : 0.0375),
    '--fill': surface(dark ? 0.14 : 0.105),
    '--seg-on': dark ? surface(0.245) : bg,
    '--line': surface(dark ? 0.15 : 0.145),
    '--thread': surface(dark ? 0.19 : 0.3),
    '--outline': surface(dark ? 0.3 : 0.45),
    '--panel': `rgba(${rgb(ink).join(', ')}, ${dark ? '.04' : '.035'})`,
    '--ink': ink,
    '--body': dark ? text : mix(text, bg, 0.12),
    '--soft': mix(text, bg, dark ? 0.1 : 0.2),
    '--muted': mix(text, bg, dark ? 0.21 : 0.32),
    '--outline-text': mix(text, bg, dark ? 0.32 : 0.5),
    '--primary': accent,
    '--primary-hover': dark ? mix(accent, '#FFFFFF', 0.3) : mix(accent, '#000000', 0.28),
    '--unread': mix(bg, dark ? '#3FB98A' : '#007A52', dark ? 0.1 : 0.07),
    '--danger-bg': mix(bg, dark ? '#F28B5B' : '#D9480F', dark ? 0.14 : 0.12),
    '--level-bg': mix(bg, dark ? '#F0A860' : '#D97706', dark ? 0.14 : 0.12),
    '--chip-on-bg': ink,
    '--chip-on-fg': bg,
    ...(dark ? { '--night': surface(0.08) } : {})
  }
}

export function bodyContrast(mode: PaletteMode, colors: PaletteColors): number {
  return contrastRatio(colors.bg, deriveWebPalette(mode, colors)['--body'])
}

function buttonText(background: string): string {
  if (contrastRatio(background, '#FFFFFF') >= 4.5) return '#FFFFFF'
  const shade = mix(background, '#000000', 0.82)
  return contrastRatio(background, shade) >= 4.5 ? shade : '#000000'
}

export function deriveDesktopPalette(
  mode: PaletteMode,
  colors: PaletteColors,
  tokens?: Record<string, string>
): Record<`--${string}`, string> {
  const normalized = normalizePaletteColors(colors) ?? PALETTE_PRESETS[mode][0]
  const web = deriveWebPalette(mode, normalized)
  // Only use valid color values for known roles supplied by the account API.
  for (const key of Object.keys(web)) web[key] = normalizeHex(tokens?.[key]) ?? web[key]
  const dark = mode === 'dark'
  const bg = web['--bg']
  const accent = web['--primary']
  const frame = dark ? mix(bg, '#000000', 0.5) : mix('#000000', accent, 0.24)
  const sidebar = dark ? mix(bg, '#000000', 0.18) : mix(bg, web['--ink'], 0.06)
  const selected = mix(bg, accent, dark ? 0.2 : 0.1)
  const accentHover = mix(accent, web['--primary-hover'], 0.6)
  return {
    '--bg': bg,
    '--surface': dark ? sidebar : web['--surface'],
    '--sidebar-surface': sidebar,
    '--card': dark ? web['--surface'] : bg,
    '--field': sidebar,
    '--text': web['--ink'],
    '--divider': web['--fill'],
    '--hover': web['--fill'],
    '--accent': accent,
    '--link': web['--primary-hover'],
    '--on-accent': buttonText(accent),
    '--on-accent-hover': buttonText(accentHover),
    '--on-accent-active': buttonText(web['--primary-hover']),
    '--header-bg': frame,
    '--header-text': mix(frame, '#FFFFFF', 0.78),
    '--rail-chip': mix(frame, '#FFFFFF', 0.11),
    '--selected': selected,
    '--danger': dark ? '#F2867C' : '#B3261E',
    '--muted-45': web['--outline-text'],
    '--muted-55': mix(web['--outline-text'], web['--muted'], 0.6),
    '--muted-62': web['--muted'],
    '--muted-72': web['--soft'],
    '--muted-88': web['--body'],
    '--neutral-200': dark ? web['--ink'] : sidebar,
    '--neutral-300': web['--fill'],
    '--neutral-400': web['--line'],
    '--neutral-500': web['--thread'],
    '--neutral-600': web['--outline'],
    '--neutral-700': web['--muted'],
    '--neutral-800': dark ? sidebar : web['--body'],
    '--neutral-900': dark ? frame : web['--ink'],
    '--accent-100': mix(accent, '#FFFFFF', 0.9),
    '--accent-200': mix(accent, '#FFFFFF', 0.7),
    '--accent-300': mix(accent, '#FFFFFF', 0.5),
    '--accent-400': mix(accent, '#FFFFFF', 0.25),
    '--accent-500': accent,
    '--accent-600': accentHover,
    '--accent-700': web['--primary-hover'],
    '--accent-800': mix(accent, '#000000', 0.65),
    '--accent-900': mix(accent, '#000000', 0.8)
  }
}
