import { useTranslation } from 'react-i18next'
import { Award, Layers } from 'lucide-react'
import { Link } from 'react-router'
import { paths } from '../../lib/routes'
import styles from './ProfileSide.module.css'
import type { ProfileResponse, ProfileUser } from './types'

export function ProfileSide({ user, stats }: { user: ProfileUser; stats: ProfileResponse['stats'] }): React.JSX.Element {
  const { t, i18n } = useTranslation()
  return (
    <aside className={styles.side}>
      {user.tier_name && <section><h2>{t('profile.rank')}</h2><p><Layers />{user.tier_name}{user.trust_level != null && <small>Lv.{user.trust_level}</small>}</p></section>}
      {user.achievements_unlocked != null && <section><h2><Link to={paths.user(user.username, 'badges')}>{t('profile.tabs.badges')}</Link></h2>
        <p><Award />{user.achievements_unlocked}{user.achievements_total ? ' / ' + user.achievements_total : ''}</p>
        {Boolean(user.achievements_total) && <progress value={user.achievements_unlocked} max={user.achievements_total} />}</section>}
      {user.owned_nodes.length > 0 && <section><h2>{t('profile.side.nodes')} · {user.owned_nodes.length}</h2>
        <ul className={styles.list}>{user.owned_nodes.map(node => <li key={node.slug}><Link to={paths.node(node.slug)} className={styles.nodeRow} title={node.name}>n/{node.slug}</Link></li>)}</ul></section>}
      {stats && <section><h2>{t('profile.statsTitle')}</h2>
        {stats.votes_received != null && <p>{t('profile.stats.likesReceived')} · {stats.votes_received.toLocaleString(i18n.language)}</p>}
        {stats.days_visited != null && <p>{t('profile.stats.daysVisited')} · {stats.days_visited.toLocaleString(i18n.language)}</p>}</section>}
      {user.created_at && <p className={styles.about}>{t('profile.joined', { date: new Intl.DateTimeFormat(i18n.language, { year: 'numeric', month: 'long' }).format(new Date(user.created_at)) })}</p>}
    </aside>
  )
}
