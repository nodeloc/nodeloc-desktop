import { Trophy } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { apiRequest } from '../../api/client'
import type { TopicView } from '../../api/types'
import { useErrorMessage } from '../../api/use-error-message'
import { Button } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import { showToast } from '../../components/toast-store'
import { useCurrentUser } from '../account/use-session'
import styles from './PostDialogs.module.css'

export function useCanFeatureTopic(topic: TopicView | undefined): boolean {
  const user = useCurrentUser()
  if (!topic || !user || topic.archetype === 'private_message') return false
  return Boolean(user.can_feature_topics || user.admin)
}

/**
 * `POST /discourse-featured-topic/toggle/:topicId` with optional
 * `bonus_points` for the author. Staff bonuses are minted by the system;
 * anyone else pays from their own balance. Unfeaturing takes the bonus back.
 */
export function FeatureTopicDialog({ topic, open, onClose }: { topic: TopicView; open: boolean; onClose: () => void }): React.JSX.Element {
  const { t } = useTranslation()
  const errorMessage = useErrorMessage()
  const queryClient = useQueryClient()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const featured = Boolean(topic.is_featured)
  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await apiRequest({ method: 'PUT', path: `/api/v1/topics/${topic.id}/featured`, json: { featured: !featured }, priority: 'user' })
      showToast(t(featured ? 'interactions.feature.unfeatured' : 'interactions.feature.featured'), 'success')
      void queryClient.invalidateQueries({ queryKey: ['topic', topic.id] })
      onClose()
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={featured ? t('interactions.feature.unfeatureTitle') : t('interactions.feature.featureTitle')}
      width={420}
    >
      <form className={styles.form} onSubmit={(event) => void submit(event)}>
        <p className={styles.text}>
          {featured ? t('interactions.feature.unfeatureDescription') : t('interactions.feature.featureDescription')}
        </p>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <div className={styles.actions}>
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" variant="primary" disabled={busy} icon={<Trophy />}>
            {featured ? t('interactions.feature.unfeature') : t('interactions.feature.feature')}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
