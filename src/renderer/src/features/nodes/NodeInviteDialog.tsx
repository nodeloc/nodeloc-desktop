import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { apiRequest } from '../../api/client'
import { Avatar } from '../../components/Avatar'
import { Button } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import { InlineRetry } from './NodeLoadError'
import { useDebouncedValue } from '../search/use-search'
import { ActionFeedback } from '../node-mod/NodeEditors'
import { PersonalInviteLink } from '../node-mod/NodeManagementLists'
import { managementKey, nodeBase, useNodeAction } from '../node-mod/management'
import styles from '../node-mod/NodeModPage.module.css'

interface Candidate { username: string; name: string | null; avatar_url?: string; member: boolean; invited: boolean }
export function NodeInviteDialog({ slug, onClose }: { slug: string; onClose: () => void }) {
  const { t } = useTranslation()
  const [term, setTerm] = useState('')
  const q = useDebouncedValue(term, 200)
  const action = useNodeAction(slug)
  const candidates = useQuery({ queryKey: [...managementKey(slug), 'invitees', q], queryFn: () => apiRequest<{ users: Candidate[] }>({
    path: nodeBase(slug) + '/invitees', query: { q }
  }) })
  return <Dialog open onClose={onClose} title={t('nodeMod.inviteFriends', { slug })}>
    <input type="search" className={styles.search} aria-label={t('nodeMod.searchFollowees')} placeholder={t('nodeMod.searchFollowees')} maxLength={50} value={term} onChange={event => setTerm(event.target.value)} />
    {candidates.isError && <InlineRetry error={candidates.error} onRetry={() => void candidates.refetch()} />}
    {candidates.data?.users.map(user => <div className={styles.row} key={user.username}>
      <Avatar size={30} username={user.username} template={user.avatar_url} /><span>{user.name || user.username}</span>
      <Button size="sm" disabled={action.isPending || user.member || user.invited} onClick={() => action.mutate({
        path: '/invitees', method: 'POST', json: { username: user.username }
      })}>{t(user.member ? 'nodeMod.alreadyJoined' : user.invited ? 'nodeMod.alreadyInvited' : 'nodeMod.invite')}</Button>
    </div>)}
    {candidates.data?.users.length === 0 && <p>{t('nodeMod.noCandidates')}</p>}
    <ActionFeedback error={action.error}/>
    <h3>{t('nodeMod.invites')}</h3><PersonalInviteLink slug={slug} />
  </Dialog>
}
