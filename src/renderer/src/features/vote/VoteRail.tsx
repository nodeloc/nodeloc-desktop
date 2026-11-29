import { ArrowBigDown, ArrowBigUp } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { VoteDirection } from '../../api/types'
import { cx } from '../../lib/cx'
import { formatCount } from '../../lib/format'
import styles from './VoteRail.module.css'

interface VoteRailProps {
  score: number
  direction: VoteDirection
  canVoteUp: boolean
  canVoteDown: boolean
  /** Omitted while voting isn't available; the buttons then stay disabled. */
  onVote?: (direction: VoteDirection) => void
  orientation?: 'vertical' | 'horizontal'
  busy?: boolean
}

/**
 * Reddit-style ▲ score ▼. Clicking the active arrow sends `none`, matching
 * discourse-vote, where `direction` is the state to end in.
 */
export function VoteRail({
  score,
  direction,
  canVoteUp,
  canVoteDown,
  onVote,
  orientation = 'vertical',
  busy = false
}: VoteRailProps): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const toggle = (target: Exclude<VoteDirection, 'none'>): void => onVote?.(direction === target ? 'none' : target)
  const upEnabled = canVoteUp && onVote !== undefined && !busy
  const downEnabled = canVoteDown && onVote !== undefined && !busy
  return (
    <div className={cx(styles.rail, styles[orientation])} data-direction={direction}>
      <button
        type="button"
        className={cx(styles.arrow, styles.up)}
        aria-label={t('vote.up')}
        aria-pressed={direction === 'up'}
        title={onVote ? t('vote.up') : t('vote.signInToVote')}
        disabled={!upEnabled}
        onClick={() => toggle('up')}
      >
        <ArrowBigUp fill={direction === 'up' ? 'currentColor' : 'none'} />
      </button>
      <span className={styles.score}>{formatCount(score, i18n.language)}</span>
      <button
        type="button"
        className={cx(styles.arrow, styles.down)}
        aria-label={t('vote.down')}
        aria-pressed={direction === 'down'}
        title={onVote ? (canVoteDown ? t('vote.down') : t('vote.cannotDownvote')) : t('vote.signInToVote')}
        disabled={!downEnabled}
        onClick={() => toggle('down')}
      >
        <ArrowBigDown fill={direction === 'down' ? 'currentColor' : 'none'} />
      </button>
    </div>
  )
}
