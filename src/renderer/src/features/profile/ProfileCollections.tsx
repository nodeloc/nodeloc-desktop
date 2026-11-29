import { useOpenLink } from '../../lib/open-link'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { apiRequest } from '../../api/client'
import { useErrorMessage } from '../../api/use-error-message'
import { Button } from '../../components/Button'
import { paths } from '../../lib/routes'
import { useAuthState } from '../account/use-session'
import { SkeletonLine } from '../../components/Skeleton'
import styles from './ProfileCollections.module.css'

export function ProfileCollections({ username, tab }: { username: string; tab: 'nodes' | 'bookmarks' }) {
  const { t } = useTranslation()
  const openLink = useOpenLink()
  const auth = useAuthState()
  const own = auth.status === 'signedIn' && auth.username?.toLowerCase() === username.toLowerCase()
  const describe = useErrorMessage()
  const list = useQuery({
    queryKey: ['profile-collections', username, tab],
    enabled: own,
    queryFn: async () => {
      if (tab === 'nodes') {
        const { joined } = await apiRequest<{ joined: { name: string; slug: string }[] }>({
          path: '/api/v1/me/nodes',
          expectedUsername: auth.username
        })
        return joined.map((n) => ({
          id: n.slug,
          label: n.name || 'n/' + n.slug,
          url: paths.node(n.slug),
          count: undefined as number | undefined
        }))
      }
      const { folders } = await apiRequest<{ folders: { id: number; name: string; count: number }[] }>({
        path: '/api/v1/bookmark-folders',
        expectedUsername: auth.username
      })
      return folders.map((f) => ({
        id: String(f.id),
        label: f.name,
        count: f.count,
        url: '/feed/bookmarks?folder=' + f.id
      }))
    }
  })
  const actor = auth.status === 'signedIn' ? (auth.username ?? null) : null
  const shared = useQuery({
    queryKey: ['site-profile', actor, username],
    enabled: !own,
    staleTime: 60000,
    retry: false,
    queryFn: () => window.nodeloc.siteViews.profile(username, actor)
  })
  const result = own ? list : shared
  if (result.isPending) return <SkeletonLine width={0.5} />
  if (result.isError)
    return (
      <p role="alert">
        {describe(result.error)} <Button onClick={() => void result.refetch()}>{t('common.retry')}</Button>
      </p>
    )
  const rows = own
    ? (list.data ?? [])
    : tab === 'nodes'
      ? (shared.data?.nodes ?? []).map((n) => ({
          id: n.slug,
          label: n.name || n.slug,
          url: paths.node(n.slug),
          count: undefined
        }))
      : (shared.data?.folders ?? []).map((f) => ({
          id: String(f.id),
          label: f.name,
          url: '/u/' + encodeURIComponent(username) + '/saved/' + f.id,
          count: undefined
        }))
  return (
    <div className={styles.list}>
      {own && tab === 'bookmarks' && <Link to="/feed/bookmarks">{t('settings.menu.showAll')}</Link>}
      {!rows.length && <p>{t('settings.menu.empty')}</p>}
      {rows.map((item) =>
        !own && tab === 'bookmarks' ? (
          <Button key={item.id} onClick={() => openLink(item.url)}>
            {item.label}
          </Button>
        ) : (
          <Link key={item.id} to={item.url}>
            <span>{item.label}</span>
            <small>{item.count}</small>
          </Link>
        )
      )}
    </div>
  )
}
