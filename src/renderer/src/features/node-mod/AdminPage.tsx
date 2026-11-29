import { Shield } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'
import { EmbeddedSitePage } from '../../components/EmbeddedSitePage'
import { StaffAccess } from './SiteReviewPage'
import styles from './NodeModPage.module.css'

export function AdminPage() {
  const { t } = useTranslation()
  const { pathname, search, hash } = useLocation()
  return <StaffAccess>{username => <section className={styles.page}>
    <header className={styles.bar}><Shield /><h1>{t('siteReview.admin')}</h1></header>
    <EmbeddedSitePage key={username} kind="admin" path={pathname + search + hash} username={username} className={styles.content} />
  </section>}</StaffAccess>
}
