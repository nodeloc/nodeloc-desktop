import { Circle, CircleCheck, Square, SquareCheck } from 'lucide-react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { apiRequest } from '../../../api/client'
import type { Post } from '../../../api/types'
import { useErrorMessage } from '../../../api/use-error-message'
import { Button } from '../../../components/Button'
import { showToast } from '../../../components/toast-store'
import { cx } from '../../../lib/cx'
import { useRequireSignIn } from '../../account/use-session'
import styles from './PollBlock.module.css'

interface PollBlockProps {
  name: string
  post?: Post
}

interface Poll {
  id: number
  name: string
  type: string
  min: number
  max: number
  results: string
  closed: boolean
  close_at?: string
  voters: number
  results_visible: boolean
  options: Array<{ id: number; text: string; chosen: boolean; votes: number | null }>
}

export function PollBlock({ name, post }: PollBlockProps): React.JSX.Element | null {
  const { t, i18n } = useTranslation()
  const errorMessage = useErrorMessage()
  const queryClient = useQueryClient()
  const requireSignIn = useRequireSignIn()
  const key = ['post-polls', post?.id]
  const query = useQuery({
    queryKey: key, enabled: Boolean(post),
    queryFn: () => apiRequest<{ polls: Poll[] }>({ path: '/api/v1/posts/' + post!.id + '/polls' })
  })
  const poll = query.data?.polls.find(candidate => candidate.name === name)
  const voted = useMemo(() => new Set(poll?.options.filter(option => option.chosen).map(option => option.id)), [poll])
  const [selection, setSelection] = useState<Set<number>>(voted)
  const [busy, setBusy] = useState(false)

  // Server state wins after each refetch.
  useEffect(() => setSelection(voted), [voted])

  if (query.isError) return <Button onClick={() => void query.refetch()}>{t('common.retry')}</Button>
  if (!poll || !post) return null

  const multiple = poll.type === 'multiple'
  const closed = poll.closed
  const hasVoted = voted.size > 0
  const showResults = poll.results_visible
  const totalVotes = poll.options.reduce((sum, option) => sum + (option.votes ?? 0), 0)
  const denominator = multiple ? Math.max(poll.voters, 1) : Math.max(totalVotes, 1)
  const min = poll.min ?? 1
  const max = poll.max ?? poll.options.length

  const submit = async (options: number[]): Promise<void> => {
    if (!requireSignIn() || busy) return
    setBusy(true)
    try {
      const result = await apiRequest<{ poll: Poll }>({
        method: 'PUT', path: '/api/v1/polls/' + poll.id + '/votes', json: { option_ids: options }, priority: 'user'
      })
      queryClient.setQueryData<{ polls: Poll[] }>(key, old => old && ({ polls: old.polls.map(p => p.id === poll.id ? result.poll : p) }))
      showToast(t(options.length ? 'interactions.poll.voted' : 'interactions.poll.removed'), 'success')
    } catch (error) {
      showToast(errorMessage(error), 'danger')
      setSelection(voted)
    } finally { setBusy(false) }
  }

  const onOption = (id: number): void => {
    if (closed || busy) return
    if (!multiple) {
      if (!voted.has(id)) void submit([id])
      return
    }
    setSelection((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else if (next.size < max) next.add(id)
      return next
    })
  }

  return (
    <div className={styles.poll}>
      <ul className={styles.options}>
        {poll.options.map((option) => {
          const votes = option.votes ?? 0
          const percent = showResults ? Math.round((votes / denominator) * 100) : 0
          const selected = multiple ? selection.has(option.id) : voted.has(option.id)
          const Icon = multiple ? (selected ? SquareCheck : Square) : selected ? CircleCheck : Circle
          return (
            <li key={option.id}>
              <button
                type="button"
                className={cx(styles.option, selected && styles.selected)}
                disabled={closed || busy}
                title={t('content.poll.vote')}
                aria-pressed={selected}
                onClick={() => onOption(option.id)}
              >
                {showResults && <span className={styles.bar} style={{ width: `${percent}%` }} />}
                <Icon className={styles.icon} strokeWidth={selected ? 2.5 : 2} />
                <span className={styles.label}>{option.text}</span>
                {showResults && (
                  <span className={styles.percent}>
                    {percent}% <span className={styles.votes}>({votes})</span>
                  </span>
                )}
              </button>
            </li>
          )
        })}
      </ul>
      <footer className={styles.footer}>
        <span>{t('content.poll.voters', { count: poll.voters })}</span>
        <span className={styles.status} data-closed={closed}>
          {closed ? t('content.poll.closed') : t('content.poll.open')}
        </span>
        {multiple && <span>{t('content.poll.multiple', { min, max })}</span>}
        {poll.close_at && !closed && (
          <span>{t('content.poll.closesAt', { time: new Date(poll.close_at).toLocaleString(i18n.language) })}</span>
        )}
        {!showResults && (
          <span>{poll.results === 'on_close' ? t('content.poll.resultsOnClose') : t('content.poll.resultsHidden')}</span>
        )}
        {!closed && (
          <span className={styles.footerActions}>
            {multiple && (
              <Button
                size="sm"
                variant="primary"
                disabled={busy || selection.size < min}
                onClick={() => void submit([...selection])}
              >
                {t('interactions.poll.submit')}
              </Button>
            )}
            {hasVoted && (
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => void submit([])}>
                {t('content.poll.removeVote')}
              </Button>
            )}
          </span>
        )}
      </footer>
    </div>
  )
}
