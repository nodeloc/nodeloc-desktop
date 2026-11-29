import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { apiRequest } from '../../api/client'
import type { TopicRemoval } from '../../api/types'
import { useErrorMessage } from '../../api/use-error-message'
import { Button } from '../../components/Button'
import { useAuthState } from '../account/use-session'
import styles from './TopicHeader.module.css'

export function RemovalNotice({
  data,
  topicId,
  postId,
  node
}: {
  data: TopicRemoval
  topicId: number
  postId: number
  node?: string
}) {
  const { t, i18n } = useTranslation()
  const { username } = useAuthState()
  const client = useQueryClient()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const describe = useErrorMessage()
  const appeal = useMutation({
    mutationFn: () =>
      apiRequest({
        path: '/api/v1/appeals',
        method: 'POST',
        expectedUsername: username,
        json: { post_id: postId, text: reason.trim() }
      }),
    onSuccess: () => {
      setOpen(false)
      return client.invalidateQueries({ queryKey: ['topic', topicId] })
    }
  })
  return (
    <section className={styles.removal}>
      <strong>{t('deskAccount.removedHeading')}</strong>
      <p>{data.reason}</p>
      <small>
        {t('deskAccount.handledBy', { name: data.by })} · {new Date(data.at).toLocaleString(i18n.language)}
      </small>
      <small>
        {t('deskAccount.penaltyAmount', { amount: data.reputation_penalty })}
        {data.reputation_before != null &&
          data.reputation_after != null &&
          ' · ' + data.reputation_before + ' → ' + data.reputation_after}
        {data.refunded && ' · ' + t('deskAccount.refunded')}
      </small>
      <small>{t('deskAccount.strikes', { count: data.strikes_90d })}</small>
      {data.appealed || appeal.isSuccess ? (
        <b>{t('deskAccount.appealed')}</b>
      ) : data.can_appeal && username ? (
        <>
          <small>
            {t('deskAccount.appealDeadline')} · {new Date(data.appeal_deadline).toLocaleString(i18n.language)}
          </small>
          {open ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (reason.trim() && !appeal.isPending) appeal.mutate()
              }}
            >
              <label>
                {t('deskAccount.appealReason')}
                <textarea value={reason} required rows={3} onChange={(e) => setReason(e.target.value)} />
              </label>
              <Button disabled={appeal.isPending} onClick={() => setOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={!reason.trim() || Array.from(reason.trim()).length > 1000 || appeal.isPending}
              >
                {t('deskAccount.sendAppeal')}
              </Button>
              {appeal.isError && <p role="alert">{describe(appeal.error)}</p>}
            </form>
          ) : (
            <Button onClick={() => setOpen(true)}>{t('deskAccount.appeal')}</Button>
          )}
        </>
      ) : null}
      {node && <Link to={'/n/' + encodeURIComponent(node) + '/rules'}>{t('deskAccount.viewRules')}</Link>}
    </section>
  )
}
