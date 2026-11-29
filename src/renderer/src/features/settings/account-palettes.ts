import {
  PALETTE_PRESETS, bodyContrast, deriveWebPalette, normalizePaletteColors, normalizePalette, paletteColors,
  type PaletteChoice, type PaletteColors, type PaletteMode, type PalettePreset
} from '@shared/appearance-palette'
import { ApiException, apiRequest } from '../../api/client'
import { accountSettingsRequest } from '../../api/account-settings'

type Tokens = Record<string, string>
type Verdict = 'strong' | 'clear' | 'soft' | 'faint'
type PaletteOption = PalettePreset & { tokens: Tokens; contrast: number; verdict: Verdict }
type ResolvedChoice = PaletteChoice & { tokens: Tokens }
export type PaletteCatalog = Record<PaletteMode, readonly PaletteOption[]>
export type ResolvedPair = Record<PaletteMode, ResolvedChoice>
export type PaletteEdit = { mode: PaletteMode; scheme: string; custom?: PaletteColors }
export type AccountSettings = { settings: { palette_light?: unknown; palette_dark?: unknown } }

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

function readTokens(value: unknown): Tokens {
  return Object.fromEntries(Object.entries(record(value)).filter((entry): entry is [string, string] =>
    entry[0].startsWith('--') && typeof entry[1] === 'string'))
}

function options(mode: PaletteMode, value: unknown): PaletteOption[] {
  if (!Array.isArray(value)) return []
  return value.flatMap(item => {
    const colors = normalizePaletteColors(item)
    const raw = record(item)
    if (!colors || typeof raw.key !== 'string' || !raw.key || raw.key === 'custom') return []
    const contrast = typeof raw.contrast === 'number' ? raw.contrast : bodyContrast(mode, colors)
    const verdict = raw.verdict === 'strong' || raw.verdict === 'clear' || raw.verdict === 'soft' || raw.verdict === 'faint'
      ? raw.verdict : contrast >= 15 ? 'strong' : contrast >= 7 ? 'clear' : contrast >= 4.5 ? 'soft' : 'faint'
    const tokens = { ...deriveWebPalette(mode, colors), ...readTokens(raw.tokens) }
    return [{ key: raw.key, ...colors, tokens, contrast, verdict }]
  })
}

export const FALLBACK_CATALOG: PaletteCatalog = {
  light: options('light', PALETTE_PRESETS.light), dark: options('dark', PALETTE_PRESETS.dark)
}

export async function fetchCatalog(): Promise<PaletteCatalog> {
  const data = await apiRequest<Record<PaletteMode, unknown>>({ path: '/api/v1/palettes' })
  const light = options('light', data.light)
  const dark = options('dark', data.dark)
  if (!light.length || !dark.length) throw new ApiException({ kind: 'decode' })
  return { light, dark }
}

function resolveChoice(mode: PaletteMode, value: unknown, catalog: PaletteCatalog): ResolvedChoice {
  const choice = normalizePalette(mode, value, catalog)
  const preset = catalog[mode].find(item => item.key === choice.scheme)
  const base = preset?.tokens ?? deriveWebPalette(mode, paletteColors(mode, choice, catalog))
  return { ...choice, tokens: { ...base, ...readTokens(choice.tokens) } }
}

export function resolvePair(light: unknown, dark: unknown, catalog: PaletteCatalog): ResolvedPair {
  return { light: resolveChoice('light', light, catalog), dark: resolveChoice('dark', dark, catalog) }
}

export function editedPair(previous: ResolvedPair, edit: PaletteEdit, catalog: PaletteCatalog): ResolvedPair {
  const { mode, scheme } = edit
  const custom = edit.custom ?? previous[mode].custom
  return { ...previous, [mode]: resolveChoice(mode, { scheme, custom }, catalog) }
}

export function updateAccountPalette(username: string, edit: PaletteEdit): Promise<AccountSettings> {
  const { mode, scheme, custom } = edit
  const value = scheme === 'custom' ? { scheme, custom } : scheme
  return accountSettingsRequest<AccountSettings>(username, { ['palette_' + mode]: value })
}
