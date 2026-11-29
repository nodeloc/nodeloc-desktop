import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { useFeedPreferences } from './use-feed-preferences'

/** How topic lists render. Shared by the home feed, nodes, tags and custom feeds. */
export type ReadingMode = 'compact' | 'expanded' | 'card' | 'title'
export type BodyTextSize = 'small' | 'standard' | 'large'
export type InterfaceDensity = 'comfortable' | 'standard' | 'compact'

export const READING_MODES: readonly ReadingMode[] = ['compact', 'expanded', 'card', 'title']

interface ReadingModeState {
  mode: ReadingMode
  /** The user picked a mode on this device; the account preference no longer applies. */
  chosen: boolean
  density: InterfaceDensity
  bodyTextSize: BodyTextSize
  reducedMotion: boolean
  setBodyTextSize: (size: BodyTextSize) => void
  setReducedMotion: (reduce: boolean) => void
  setDensity: (density: InterfaceDensity) => void
  setMode: (mode: ReadingMode) => void
}

/**
 * Priority (per requirements FEED-02): this device's choice, then the
 * account's feed_view once signed in, then the screen default.
 */
export const useReadingMode = create<ReadingModeState>()(
  persist(
    (set) => ({
      mode: 'compact',
      chosen: false,
      density: 'standard',
      bodyTextSize: 'standard',
      reducedMotion: false,
      setBodyTextSize: (bodyTextSize) => set({ bodyTextSize }),
      setReducedMotion: (reducedMotion) => set({ reducedMotion }),
      setDensity: (density) => set({ density }),
      setMode: (mode) => set({ mode, chosen: true })
    }),
    {
      name: 'nodeloc.reading-mode',
      version: 1,
      // Version 0 stored only `mode`, and was only ever written by an explicit choice.
      migrate: (persisted, version) =>
        (version === 0 ? { ...(persisted as object), chosen: true } : persisted) as ReadingModeState
    }
  )
)

/** This device's explicit selection takes priority over an account or screen default. */
function usePreferredReadingMode(): ReadingMode | undefined {
  const preference = useFeedPreferences()?.feed_view
  return useReadingMode(state => state.chosen ? state.mode : preference || undefined)
}

export function useEffectiveReadingMode(fallback: ReadingMode): ReadingMode {
  return usePreferredReadingMode() ?? fallback
}

export function useDesktopListPreferences() {
  const listStyle = usePreferredReadingMode()
  const setListStyle = useReadingMode(state => state.setMode)
  const density = useReadingMode(state => state.density)
  const setDensity = useReadingMode(state => state.setDensity)
  return { listStyle, setListStyle, density, setDensity }
}
