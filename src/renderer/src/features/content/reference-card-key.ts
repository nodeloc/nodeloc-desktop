import type { ReferenceKind } from '@shared/site-views'
import type { QueryClient } from '@tanstack/react-query'

/** Prefixes cover every language and node-scoped variant of a viewer's card. */
export function referenceCardKey(viewer: string | null | undefined, kind: ReferenceKind, name?: string) {
  const key: (string | null)[] = ['reference-card', viewer ?? null, kind]
  if (name !== undefined) key.push(name.toLowerCase())
  return key
}

/** A block also removes both directions of following and changes content visibility. */
export async function refreshUserBlock(client: QueryClient, viewer: string | undefined) {
  const keys = [referenceCardKey(viewer, 'user'), ['profile'], ['followed-people', viewer],
    ['settings-section', viewer], ['topic'], ['topic-list']]
  await Promise.all(keys.map(queryKey => client.invalidateQueries({ queryKey })))
}
