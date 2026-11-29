import { Send } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { apiRequest } from '../../api/client'
import { useErrorMessage } from '../../api/use-error-message'
import { Button } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import { EmptyState } from '../../components/EmptyState'
import { NodeIcon } from '../../components/NodeIcon'
import { SkeletonGroup, SkeletonLine } from '../../components/Skeleton'
import { showToast } from '../../components/toast-store'
import { cx } from '../../lib/cx'
import { useAuthState } from '../account/use-session'
import styles from './InviteToNodeDialog.module.css'

interface InviteNode { slug: string; name: string; color: string }

export function InviteToNodeDialog({ username, onClose }: { username: string; onClose: () => void }): React.JSX.Element {
  const me = useAuthState().username
  return (
    <Dialog open onClose={onClose} title={<InviteTitle username={username} />} width={440}>
      {me ? <InviteToNodeContent owner={me} username={username} onClose={onClose} /> : null}
    </Dialog>
  )
}

function InviteTitle({ username }: { username: string }): React.JSX.Element {
  const { t } = useTranslation()
  return <>{t('profile.invite.title', { username })}</>
}

function InviteToNodeContent({ owner, username, onClose }: { owner: string; username: string; onClose: () => void }): React.JSX.Element {
  const { t } = useTranslation()
  const errorMessage = useErrorMessage()
  const nodes = useQuery({
    queryKey: ['profile-invite-nodes', owner],
    queryFn: () => apiRequest<{ joined: InviteNode[] }>({ path: '/api/v1/me/nodes' })
  })
  const [selected, setSelected] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const choices = nodes.data?.joined ?? []
  const chosen = choices.find(node => node.slug === selected)

  const invite = async (): Promise<void> => {
    if (!chosen || busy) return
    setBusy(true)
    setError(null)
    try {
      await apiRequest({
        method: 'POST',
        path: '/api/v1/nodes/' + encodeURIComponent(chosen.slug) + '/invitees',
        json: { username },
        priority: 'user'
      })
      showToast(t('profile.invite.success', { username, node: chosen.name }), 'success')
      onClose()
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  if (nodes.isPending) {
    return <SkeletonGroup className={styles.skeleton}><SkeletonLine /><SkeletonLine width={0.8} /></SkeletonGroup>
  }

  if (nodes.isError) {
    return <EmptyState title={errorMessage(nodes.error)} action={<Button onClick={() => void nodes.refetch()}>{t('common.retry')}</Button>} />
  }

  if (choices.length === 0) return <EmptyState title={t('profile.invite.noNodes')} />

  return (
    <div className={styles.content}>
      <div className={styles.nodes} role="radiogroup" aria-label={t('profile.invite.chooseNode')}>
        {choices.map((node) => (
          <button
            key={node.slug}
            type="button"
            role="radio"
            aria-checked={selected === node.slug}
            className={cx(styles.node, selected === node.slug && styles.selected)}
            onClick={() => setSelected(node.slug)}
          >
            <NodeIcon name={node.name} color={node.color} size={32} />
            <span><strong>{node.name}</strong><small>n/{node.slug}</small></span>
          </button>
        ))}
      </div>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <div className={styles.actions}>
        <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
        <Button variant="primary" icon={<Send />} disabled={!chosen || busy} onClick={() => void invite()}>
          {t('profile.invite.action')}
        </Button>
      </div>
    </div>
  )
}
