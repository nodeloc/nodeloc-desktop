import { useId, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { NavLink } from 'react-router'
import { cx } from '../lib/cx'
import styles from './SidebarNav.module.css'

/** Building blocks shared by every sidebar variant (home, node, inbox…). */
export function SidebarHeader({ children }: { children: ReactNode }): React.JSX.Element {
  return <header className={styles.header}>{children}</header>
}

export function SidebarSection({
  title,
  action,
  children
}: {
  title?: string
  action?: ReactNode
  children: ReactNode
}): React.JSX.Element {
  const [expanded, setExpanded] = useState(true)
  const contentId = useId()
  return (
    <nav className={styles.section} aria-label={title}>
      {title && (
        <div className={styles.sectionHeading}>
          <h2 className={styles.sectionTitle}><button type="button" aria-expanded={expanded} aria-controls={contentId}
            className={styles.sectionToggle} onClick={() => setExpanded(value => !value)}>{title}<ChevronDown aria-hidden="true" /></button></h2>
          {action}
        </div>
      )}
      {title ? <div className={styles.sectionContent} id={contentId} hidden={!expanded}>{children}</div> : children}
    </nav>
  )
}

interface SidebarLinkProps {
  to: string
  icon?: ReactNode
  children: ReactNode
  end?: boolean
  trailing?: ReactNode
}

export function SidebarLink({ to, icon, children, end = true, trailing }: SidebarLinkProps): React.JSX.Element {
  return (
    <NavLink to={to} end={end} className={({ isActive }) => cx(styles.link, isActive && styles.linkActive)}>
      {icon && <span className={styles.icon}>{icon}</span>}
      <span className={styles.label}>{children}</span>
      {trailing && <span className={styles.trailing}>{trailing}</span>}
    </NavLink>
  )
}
