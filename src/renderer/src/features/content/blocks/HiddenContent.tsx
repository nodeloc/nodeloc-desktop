import { Coins, LockKeyhole, LogIn, MessageSquareText } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Post } from '../../../api/types'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { apiRequest } from '../../../api/client'
import { useErrorMessage } from '../../../api/use-error-message'
import { Button } from '../../../components/Button'
import { usePostOverrides } from '../../interactions/post-overrides'
import { showToast } from '../../../components/toast-store'
import { useAuthState, useRequireSignIn } from '../../account/use-session'
import { referenceCardKey } from '../reference-card-key'
import styles from './HiddenContent.module.css'

type HiddenKind = 'reply' | 'login' | 'pay' | 'payClosed' | 'trust'

const ICONS: Record<HiddenKind, ReactNode> = {
  reply: <MessageSquareText />,
  login: <LogIn strokeWidth={2.5} />,
  pay: <Coins />,
  payClosed: <Coins />,
  trust: <LockKeyhole />
}

/** discourse-permission / read-permission placeholders for content the reader can't see yet. */
export function HiddenPlaceholder({
  kind,
  amount,
  text,
  post,
  node
}: {
  kind: HiddenKind
  amount?: number
  text?: string
  /** For `pay`: the post it belongs to, which enables the unlock button. */
  post?: Post
  node?: string | null
}): React.JSX.Element {
  const { t } = useTranslation()
  const requireSignIn = useRequireSignIn()
  const { username } = useAuthState()
  const queryClient = useQueryClient()
  const errorMessage = useErrorMessage()
  const join = useMutation({
    mutationFn: () => apiRequest({ method: 'PUT', path: '/api/v1/nodes/' + encodeURIComponent(node!) + '/membership', expectedUsername: username, priority: 'user' }),
    onSuccess: async () => {
      if (post) {
        const fresh = await apiRequest<{ posts: Array<{ id: number; html: string }> }>({
          path: '/api/v1/topics/' + post.topic_id, query: { after: post.post_number - 1, limit: 1 }, expectedUsername: username
        })
        const unlocked = fresh.posts.find(p => p.id === post.id)
        if (unlocked) usePostOverrides.getState().patchLocal(post, { cooked: unlocked.html })
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['topic', post?.topic_id] }),
        queryClient.invalidateQueries({ queryKey: ['node', node] }),
        queryClient.invalidateQueries({ queryKey: ['node-memberships'] }),
        queryClient.invalidateQueries({ queryKey: ['nodes', 'joined'] }),
        queryClient.invalidateQueries({ queryKey: referenceCardKey(username, 'node', node ?? undefined) })
      ])
    }, onError: err => showToast(errorMessage(err), 'danger')
  })
  const label = kind === 'trust' && text ? text : t(`content.hidden.${kind}`, { amount: amount ?? 0 })
  return (
    <span className={styles.placeholder} data-kind={kind}>
      {ICONS[kind]}
      {label}
      {kind === 'login' && <Button size="sm" onClick={() => requireSignIn()}>{t('account.signIn')}</Button>}
      {node && post && <Button size="sm" disabled={join.isPending} onClick={() => { if (requireSignIn()) join.mutate() }}>{t('content.hidden.join')}</Button>}
    </span>
  )
}

/** Hidden content the reader has unlocked, shown with a small label so it's clear why it was hidden. */
export function UnlockedContent({ type, children }: { type?: string; children: ReactNode }): React.JSX.Element {
  const { t } = useTranslation()
  const label =
    type === 'login' ? t('content.hidden.unlockedLogin') : type === 'reply' ? t('content.hidden.unlockedReply') : t('content.hidden.unlockedPay')
  return (
    <div className={styles.unlocked}>
      <div className={styles.unlockedLabel}>{label}</div>
      {children}
    </div>
  )
}
