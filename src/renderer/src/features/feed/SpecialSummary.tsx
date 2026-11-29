import { ChartNoAxesColumn, Gift, Store, Ticket } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { TopicSpecial } from '../../api/types'
import { formatRelativeTime } from '../../lib/format'
import styles from './TopicItem.module.css'

const icons = { lottery: Ticket, red_envelope: Gift, poll: ChartNoAxesColumn, trade: Store }

export function SpecialSummary({ value }: { value: TopicSpecial }): React.JSX.Element | null {
  const { t, i18n } = useTranslation()
  const Icon = icons[value.kind]
  if (!Icon) return null
  return (
    <div className={styles.special} data-kind={value.kind}>
      <Icon size={15} />
      <b>{t('discover.' + value.kind)}</b>
      <span>
        {t('discover.' + value.status)}
        {value.at && ' · ' + formatRelativeTime(value.at, i18n.language)}
      </span>
    </div>
  )
}
