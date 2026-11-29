import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { paths } from '../../lib/routes'
import { useJoinedNodes } from '../social/use-joined-nodes'
import styles from './UserCardDialog.module.css'

export function SharedNodes({ account, username, onOpen }: { account: string; username: string; onOpen?: () => void }) {
  const { t } = useTranslation()
  const joined = useJoinedNodes()
  const peer = useQuery({
    queryKey: ['site-profile', account, username],
    queryFn: () => window.nodeloc.siteViews.profile(username, account),
    staleTime: 60_000,
    retry: false
  })
  if (!peer.data || !joined.data) return null
  const visible = new Set(peer.data.nodes.map(node => node.slug))
  const shared = joined.data.communities.filter(node => visible.has(node.slug))
  if (!shared.length) return null
  return <section className={styles.sharedNodes}><h3>{t('nodeMod.sharedNodes')}</h3>
    {shared.map(node => <Link key={node.slug} to={paths.node(node.slug)} onClick={onOpen}>n/{node.slug}</Link>)}
  </section>
}
