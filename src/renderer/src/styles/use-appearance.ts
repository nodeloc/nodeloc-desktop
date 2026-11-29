import { useLayoutEffect } from 'react'
import { useReadingMode } from '../features/feed/reading-mode-store'
import { useReaderLayout } from '../features/reader/reader-store'
import { useAccountPalettes } from '../features/settings/use-account-palettes'
import { applyPaletteChoices } from './apply-palette'

export function useAppearance(): void {
  const { palettes, catalog } = useAccountPalettes()
  const density = useReadingMode(state => state.density)

  useLayoutEffect(() => {
    applyPaletteChoices(palettes, catalog)
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const syncChrome = (): void => {
      const style = getComputedStyle(document.documentElement)
      void window.nodeloc.theme?.setWindowColors?.({
        background: style.getPropertyValue('--bg').trim(),
        header: style.getPropertyValue('--header-bg').trim(),
        symbol: style.getPropertyValue('--header-text').trim()
      })
    }
    syncChrome()
    media.addEventListener('change', syncChrome)
    return () => media.removeEventListener('change', syncChrome)
  }, [palettes, catalog])

  const bodyTextSize = useReadingMode(state => state.bodyTextSize)
  const reducedMotion = useReadingMode(state => state.reducedMotion)
  useLayoutEffect(() => {
    const root = document.documentElement
    root.dataset.density = density
    root.dataset.bodyTextSize = bodyTextSize
    root.dataset.reducedMotion = String(reducedMotion)
  }, [density, bodyTextSize, reducedMotion])

  useLayoutEffect(() => {
    const syncReadingPreferences = (event: StorageEvent): void => {
      if (event.key === useReadingMode.persist.getOptions().name) void useReadingMode.persist.rehydrate()
      if (event.key === useReaderLayout.persist.getOptions().name) void useReaderLayout.persist.rehydrate()
    }
    window.addEventListener('storage', syncReadingPreferences)
    return () => window.removeEventListener('storage', syncReadingPreferences)
  }, [])
}
