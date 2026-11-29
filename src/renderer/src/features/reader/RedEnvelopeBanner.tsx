import { Button } from '../../components/Button'
import { useAuthState, useRequireSignIn } from '../account/use-session'
import { useComposer } from '../composer/composer-store'
import { Wallet } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { RedEnvelope } from '../../api/types'
import styles from './RedEnvelopeBanner.module.css'

/** Energy split among people who reply to this topic. */
export function RedEnvelopeBanner({
  envelope,
  owner,
  title,
  canReply
}: {
  envelope: RedEnvelope
  owner: string
  title: string
  canReply: boolean
}): React.JSX.Element {
  const { t } = useTranslation()
  const auth = useAuthState()
  const signIn = useRequireSignIn()
  const openReply = useComposer((s) => s.openReply)
  const self = auth.username?.toLowerCase()
  const mine = self && envelope.claims?.find((c) => c.username.toLowerCase() === self)
  const all = envelope.claimed_count >= envelope.total_count
  const progress = envelope.total_count > 0 ? (envelope.claimed_count / envelope.total_count) * 100 : 0

  return (
    <section className={styles.banner} data-exhausted={envelope.exhausted}>
      <span className={styles.icon}>
        <Wallet />
      </span>
      <div className={styles.body}>
        <div className={styles.titleLine}>
          <strong>{t('reader.envelope.title')}</strong>
          <span>{t('reader.envelope.summary', { points: envelope.total_points, count: envelope.total_count })}</span>
        </div>
        <div
          className={styles.progress}
          role="progressbar"
          aria-valuenow={Math.round(progress)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <span style={{ width: `${progress}%` }} />
        </div>
        <div className={styles.meta}>
          <span>{t('reader.envelope.progress', { claimed: envelope.claimed_count, total: envelope.total_count })}</span>
          <span>
            {envelope.exhausted || all
              ? all
                ? t('reader.envelope.exhausted')
                : t('reader.envelope.ended')
              : `${t('reader.envelope.remaining', { points: envelope.remaining_points })} · ${t('reader.envelope.hint')}`}
          </span>
        </div>
        {mine ? (
          <strong>{t('reader.envelope.received', { points: mine.points })}</strong>
        ) : self === owner.toLowerCase() ? (
          <span>{t('reader.envelope.owner')}</span>
        ) : (
          !all &&
          !envelope.exhausted &&
          (canReply || !self) && (
            <Button
              size="sm"
              onClick={() => {
                if (signIn()) openReply({ topicId: envelope.topic_id, topicTitle: title })
              }}
            >
              {t(self ? 'reader.envelope.reply' : 'reader.envelope.login')}
            </Button>
          )
        )}
        {Number(envelope.refunded_points) > 0 && (
          <small>{t('reader.envelope.refunded', { points: envelope.refunded_points })}</small>
        )}
      </div>
    </section>
  )
}
