import { SITE_ORIGIN } from '@shared/site'
import { useTranslation } from 'react-i18next'
import { useOpenLink } from '../lib/open-link'
import styles from './SidebarNav.module.css'

export const resources = [
  ['about', '/about'], ['faq', '/faq'], ['permissions', '/permissions'],
  ['guidelines', '/guidelines'], ['terms', '/tos'], ['privacy', '/privacy'], ['promotion', '/promotion']
] as const
export const services = [['openLogin', '/oauth/apps'], ['energyPlanet', '/pay/apps'], ['partners', '/merchants']] as const

export function SiteResources(): React.JSX.Element {
  const { t } = useTranslation()
  const openLink = useOpenLink()
  const link = ([key, path]: readonly [string, string]) => (
    <a key={path} href={SITE_ORIGIN + path} className={styles.link}
      onClick={event => { event.preventDefault(); openLink(path) }}>
      {t('nav.resources.' + key)}
    </a>
  )
  return (
    <nav className={styles.resources} aria-label={t('nav.resources.title')}>
      <details className={styles.utilities}>
        <summary>{t('nav.resources.title')}</summary>
        {resources.map(link)}
      </details>
      <div className={styles.serviceLinks}>{services.map(link)}</div>
    </nav>
  )
}
