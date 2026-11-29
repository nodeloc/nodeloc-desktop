import { useQuery } from '@tanstack/react-query'
import { apiRequest } from '../../api/client'
import { absoluteUrl } from '../../lib/discourse'


/** Discourse names a few emoji by their alias in reactions settings. */
const ALIASES: Record<string, string> = {
  '+1': 'thumbsup',
  '-1': 'thumbsdown'
}


/** Standard and custom emoji by name, from `/emojis.json` (loaded once per session). */
export function useEmojiIndex(): Map<string, string> | undefined {
  return useQuery({
    queryKey: ['emojis'],
    queryFn: () => apiRequest<{ emojis: Record<string, string> }>({ path: '/api/v1/emojis', priority: 'background' }),
    staleTime: Infinity,
    gcTime: Infinity,
    select: result => new Map(Object.entries(result.emojis))
  }).data
}

export function emojiUrl(emoji: Map<string, string> | undefined, name: string): string {
  const resolved = emoji?.get(name) ?? emoji?.get(ALIASES[name] ?? '') ?? `/images/emoji/unicode/${ALIASES[name] ?? name}.png?v=15`
  return absoluteUrl(resolved)
}
