import {
  deriveDesktopPalette,
  normalizePalette,
  PALETTE_PRESETS,
  paletteColors,
  type PaletteMode,
  type PalettePair
} from '@shared/appearance-palette'

export function applyPaletteChoices(pair: PalettePair, catalog = PALETTE_PRESETS): void {
  const root = document.documentElement
  const rule = (mode: PaletteMode): string => {
    const choice = normalizePalette(mode, pair[mode], catalog)
    const preset = catalog[mode].find(item => item.key === choice.scheme)
    const palette = deriveDesktopPalette(mode, paletteColors(mode, choice, catalog), { ...preset?.tokens, ...choice.tokens })
    root.setAttribute(`data-palette-${mode}`, choice.scheme)
    const declarations = Object.entries(palette).map(([key, value]) => `${key}:${value};`).join('')
    return `:root[data-palette-${mode}] {${declarations}}`
  }
  const css = rule('light') + '\n@media (prefers-color-scheme: dark) {' + rule('dark') + '}'
  let style = document.getElementById('desktop-appearance-palette')
  if (!style) {
    style = document.createElement('style')
    style.id = 'desktop-appearance-palette'
    document.head.appendChild(style)
  }
  if (style.textContent !== css) style.textContent = css
}
