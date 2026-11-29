import type { ReactNode } from 'react'
import styles from './Discover.module.css'

export function DiscoverLayout({
  icon,
  title,
  subtitle,
  action,
  tabs,
  children
}: {
  icon: ReactNode
  title: string
  subtitle?: string
  action?: ReactNode
  tabs?: ReactNode
  children: ReactNode
}): React.JSX.Element {
  return (
    <section className={styles.page}>
      <header className={styles.header}>
        {icon}
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
        {action}
      </header>
      {tabs && <div className={styles.tabs}>{tabs}</div>}
      <div className={styles.body}>{children}</div>
    </section>
  )
}
