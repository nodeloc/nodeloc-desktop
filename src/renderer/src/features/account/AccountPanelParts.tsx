import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { SITE_ORIGIN } from '@shared/site'
import { Button } from '../../components/Button'
import { Spinner } from '../../components/Spinner'
import { useErrorMessage } from '../../api/use-error-message'
import { siteUrlToRoute } from '../../lib/routes'
import { useOpenLink } from '../../lib/open-link'
import styles from './DeskAccount.module.css'

export function LoadState({ error, retry }: { error?: unknown; retry?: () => void }) {
  const { t } = useTranslation()
  const describe = useErrorMessage()
  return (
    <div className={styles.state}>
      {error ? (
        <>
          {describe(error)}
          <Button onClick={retry}>{t('common.retry')}</Button>
        </>
      ) : (
        <Spinner />
      )}
    </div>
  )
}
export function Metrics({ items }: { items: Array<[string, string | number]> }) {
  return (
    <dl className={styles.metrics}>
      {items.map(([label, value]) => (
        <div key={label}>
          <dd>{typeof value === 'number' ? value.toLocaleString() : value}</dd>
          <dt>{label}</dt>
        </div>
      ))}
    </dl>
  )
}
export function TableLabels({ labels }: { labels: string[] }) {
  return (
    <div className={styles.labels} aria-hidden="true">
      {labels.map((label) => (
        <span key={label}>{label}</span>
      ))}
    </div>
  )
}
export function ReferenceLink({ url, label }: { url?: string; label: string }) {
  const openLink = useOpenLink()
  if (!url || !url.startsWith('/') || url.startsWith('//')) return <>{label}</>
  const target = siteUrlToRoute(new URL(url, SITE_ORIGIN))
  if (target) return <Link to={target}>{label}</Link>
  return (
    <button className={styles.textLink} onClick={() => openLink(url)}>
      {label}
    </button>
  )
}
export function More({ more, busy, load }: { more: boolean; busy: boolean; load: () => void }) {
  const { t } = useTranslation()
  return more ? (
    <div className={styles.state}>
      <Button disabled={busy} onClick={load}>
        {t('nodes.loadMore')}
      </Button>
    </div>
  ) : null
}
