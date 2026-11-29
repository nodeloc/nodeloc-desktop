import { PanelRightOpen, Users } from 'lucide-react'
import { createContext, useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { IconButton } from '../components/Button'
import styles from './AppShell.module.css'

export const DetailDrawerContext = createContext<{ open: boolean; toggle: () => void; members: boolean } | null>(null)

export function DetailDrawerButton({ fallback = false }: { fallback?: boolean }) {
  const { t } = useTranslation()
  const drawer = useContext(DetailDrawerContext)
  if (!drawer) return null
  return <IconButton className={styles.detailToggle} size="sm" data-detail-trigger={fallback ? 'fallback' : 'page'}
    label={t(drawer.members ? 'nav.memberPanel' : 'nav.detailPanel')} aria-expanded={drawer.open}
    aria-controls="desktop-detail-panel" onClick={drawer.toggle}>
    {drawer.members ? <Users /> : <PanelRightOpen />}
  </IconButton>
}
