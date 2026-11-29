import { normalizePaletteColors, paletteColors, type PaletteColors, type PaletteMode } from '@shared/appearance-palette'
import { useMutation, useMutationState, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { accountSettingsRequest } from '../../api/account-settings'
import { useAuthStateQuery } from '../account/use-session'
import {
  editedPair, FALLBACK_CATALOG, fetchCatalog, resolvePair, updateAccountPalette,
  type AccountSettings, type PaletteCatalog, type PaletteEdit
} from './account-palettes'

const changed = 'nodeloc:appearance-palettes'

function subscribe(listener: () => void): () => void {
  window.addEventListener('storage', listener)
  window.addEventListener(changed, listener)
  return () => {
    window.removeEventListener('storage', listener)
    window.removeEventListener(changed, listener)
  }
}

function store(key: string, light: unknown, dark: unknown): void {
  const json = JSON.stringify({ light, dark })
  if (localStorage.getItem(key) === json) return
  localStorage.setItem(key, json)
  window.dispatchEvent(new Event(changed))
}

function readSnapshot(raw: string | null, catalog: PaletteCatalog) {
  let value
  try {
    value = raw ? JSON.parse(raw) : null
  } catch {
    value = null
  }
  return resolvePair(value?.light, value?.dark, catalog)
}

export function useAccountPalettes() {
  const auth = useAuthStateQuery().data
  const signedIn = auth?.status === 'signedIn'
  const username = signedIn ? auth.username : undefined
  const storageKey = 'nodeloc.appearance.palettes.' + (username ? 'account.' + encodeURIComponent(username) : 'guest')
  const client = useQueryClient()
  const catalog = useQuery({
    queryKey: ['appearance-palette-catalog'],
    queryFn: fetchCatalog,
    staleTime: 60 * 60_000,
    retry: false
  }).data ?? FALLBACK_CATALOG
  const settingsKey = ['account-settings', username]
  const settings = useQuery({
    queryKey: settingsKey,
    enabled: Boolean(username),
    queryFn: () => accountSettingsRequest<AccountSettings>(username),
    staleTime: 30_000,
    refetchOnWindowFocus: 'always'
  })
  const account = username ? settings.data?.settings : undefined
  const raw = useSyncExternalStore(subscribe, () => localStorage.getItem(storageKey))
  const confirmed = useMemo(() => account
    ? resolvePair(account.palette_light, account.palette_dark, catalog)
    : readSnapshot(raw, catalog), [account, raw, catalog])

  useEffect(() => {
    if (account) store(storageKey, account.palette_light, account.palette_dark)
  }, [account, storageKey])

  useEffect(() => {
    if (!username) return
    const refresh = (event: StorageEvent): void => {
      if (event.key === storageKey) {
        void client.invalidateQueries({ queryKey: ['account-settings', username], exact: true }, { cancelRefetch: false })
      }
    }
    window.addEventListener('storage', refresh)
    return () => window.removeEventListener('storage', refresh)
  }, [client, storageKey, username])

  const mutationKey = ['appearance-palette-write', username]
  const pending = useMutationState({
    filters: { mutationKey, exact: true, status: 'pending' },
    select: mutation => mutation.state.variables as PaletteEdit
  })
  const palettes = useMemo(() => pending.reduce((pair, edit) => editedPair(pair, edit, catalog), confirmed),
    [pending, confirmed, catalog])
  const write = useMutation({
    mutationKey,
    scope: { id: 'appearance-palette-' + username },
    networkMode: 'always',
    mutationFn: async (edit: PaletteEdit) => {
      await client.cancelQueries({ queryKey: settingsKey, exact: true })
      return updateAccountPalette(username!, edit)
    },
    onSuccess: result => { client.setQueryData(settingsKey, result) }
  })

  const isReady = signedIn ? Boolean(account) : auth !== undefined && auth.status !== 'pending'
  function select(mode: PaletteMode, scheme: string, custom?: PaletteColors): void {
    if (!isReady) return
    if (scheme !== 'custom' && !catalog[mode].some(option => option.key === scheme)) return
    const colors = scheme === 'custom'
      ? normalizePaletteColors(custom ?? palettes[mode].custom ?? paletteColors(mode, palettes[mode], catalog))
      : undefined
    if (colors === null) return
    const edit = { mode, scheme, custom: colors }
    if (signedIn) {
      write.mutate(edit)
    } else {
      const current = readSnapshot(localStorage.getItem(storageKey), catalog)
      const next = editedPair(current, edit, catalog)
      store(storageKey, next.light, next.dark)
    }
  }

  return {
    palettes, catalog, select, isReady, signedIn, isSaving: pending.length > 0,
    error: signedIn ? write.error ?? settings.error : null,
    retry: () => {
      if (write.isError && write.variables) write.mutate(write.variables)
      else if (username) void settings.refetch()
    }
  }
}
