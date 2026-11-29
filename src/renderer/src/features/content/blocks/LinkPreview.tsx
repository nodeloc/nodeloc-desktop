import { useQuery } from '@tanstack/react-query'
import { apiRequest } from '../../../api/client'
import { absoluteUrl } from '../../../lib/discourse'

interface Preview { url: string; status: string; title?: string; description?: string; site_name?: string }

export function LinkPreview({ href, urls }: { href: string; urls: string[] }): React.JSX.Element {
  const { data } = useQuery({
    queryKey: ['link-previews', urls], staleTime: 300000, retry: false,
    queryFn: () => apiRequest<{ previews: Preview[] }>({ path: '/api/v1/link-previews', query: { url: urls }, priority: 'background' })
  })
  const entry = data?.previews.find(p => p.url === href && p.status === 'ready')
  if (!entry?.title) return <a href={absoluteUrl(href)}>{href}</a>
  return <aside className="onebox">
    {entry.site_name && <header className="source">{entry.site_name}</header>}
    <h3><a href={absoluteUrl(href)}>{entry.title}</a></h3>
    {entry.description && <p>{entry.description}</p>}
  </aside>
}
