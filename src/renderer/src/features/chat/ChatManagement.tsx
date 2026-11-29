import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { MoreHorizontal, Users } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import type { ApiRequest } from '@shared/api'
import { apiRequest } from '../../api/client'
import { useErrorMessage } from '../../api/use-error-message'
import { Avatar } from '../../components/Avatar'
import { Button, IconButton } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import { DropdownMenu, type MenuItem } from '../../components/DropdownMenu'
import { Spinner } from '../../components/Spinner'
import { showToast } from '../../components/toast-store'
import { paths } from '../../lib/routes'
import { useAuthState, useCurrentUser } from '../account/use-session'
import { useDebouncedValue } from '../search/use-search'
import { CHANNELS_KEY, fetchMessages, searchUsers } from './chat-api'
import type { ChatChannel } from './types'
import styles from './ChatManagement.module.css'

type Member = { username: string; avatar?: string | null; name?: string; owner?: boolean; me?: boolean }
interface Roster { members: Member[]; owner_me: boolean; max_members: number }
const rosterKey = (id: number, username?: string) => ['chat', 'members', id, username] as const

export function GroupRoster({ channel }: { channel: ChatChannel }) {
  const { t } = useTranslation()
  const describe = useErrorMessage()
  const navigate = useNavigate()
  const client = useQueryClient()
  const { username } = useAuthState()
  const [mode, setMode] = useState<'list'|'add'|'rename'|'transfer'>('list')
  const [term, setTerm] = useState('')
  const [name, setName] = useState('')
  const lookup = useDebouncedValue(term.trim(), 200)
  const url = '/api/v1/chat/groups/' + channel.id
  const query = useQuery({ queryKey: rosterKey(channel.id, username), queryFn: () => apiRequest<Roster>({ path: url + '/members', expectedUsername: username }) })
  const owner = query.data?.owner_me === true
  const picking = owner ? mode : 'list'
  const people = useQuery({ queryKey: ['chat','invite-users',username,lookup], queryFn: () => searchUsers(lookup), enabled: picking === 'add' && Boolean(lookup) })
  const write = useMutation({
    mutationFn: (request: Pick<ApiRequest,'path'|'method'|'json'>) => apiRequest({ ...request, expectedUsername: username, priority: 'user' }),
    onSuccess: async (_, request) => {
      if (request.method === 'DELETE' && (request.path === url || request.path.endsWith('/membership'))) {
        client.removeQueries({ queryKey: rosterKey(channel.id, username) })
        navigate(paths.chat(), { replace: true })
      } else {
        setMode('list'); setTerm('')
        await client.invalidateQueries({ queryKey: rosterKey(channel.id, username) })
      }
      await client.invalidateQueries({ queryKey: CHANNELS_KEY })
    }
  })
  if (query.isPending) return <Spinner/>
  if (!query.data || query.isError) return <p role="alert">{describe(query.error)} <Button onClick={() => void query.refetch()}>{t('common.retry')}</Button></p>
  const members = query.data.members
  const existing = new Set(members.map(m => m.username.toLowerCase()))
  const candidates = people.data?.filter(person => !existing.has(person.username.toLowerCase())) ?? []
  return <div className={styles.roster}>
    {picking === 'add' && <><label>{t('chat.manage.find')}<input autoFocus type="search" value={term} onChange={e => setTerm(e.target.value)} /></label>
      {people.isFetching && <Spinner/>}{people.isError && <p role="alert">{describe(people.error)}</p>}
      {lookup && people.isSuccess && !candidates.length && <p>{t('chat.noMatches')}</p>}
      {candidates.map(person => <Button key={person.username} size="sm" disabled={write.isPending} onClick={() => write.mutate({ method: 'POST', path: url + '/members', json: { usernames: [person.username] } })}>{t('chat.manage.invite')} @{person.username}</Button>)}</>}
    {picking === 'rename' && <form onSubmit={event => { event.preventDefault(); if (!write.isPending && name.trim()) write.mutate({ method: 'PUT', path: url, json: { name: name.trim() } }) }}>
      <label>{t('chat.manage.groupName')}<input required maxLength={30} value={name} onChange={event => setName(event.target.value)}/></label>
      <Button size="sm" type="submit" disabled={write.isPending || !name.trim() || name.trim() === channel.title}>{t('common.save')}</Button>
    </form>}
    {(picking === 'list' || picking === 'transfer') && members.map(member => <div className={styles.member} key={member.username}>
      <Link to={paths.user(member.username)}><Avatar size={28} username={member.username} template={member.avatar}/>{member.name || member.username}</Link>
      {member.owner && <small>{t('chat.owner')}</small>}
      {owner && !member.me && !member.owner && <Button size="sm" disabled={write.isPending} onClick={() => {
        if (picking === 'transfer') {
          if (window.confirm(t('chat.manage.transferConfirm', { username: member.username }))) write.mutate({ method: 'PUT', path: url, json: { owner: member.username } })
        } else if (window.confirm(t('chat.manage.kickConfirm', { username: member.username }))) write.mutate({ method: 'DELETE', path: url + '/members/' + encodeURIComponent(member.username) })
      }}>{t(picking === 'transfer' ? 'chat.manage.transfer' : 'chat.manage.remove')}</Button>}
    </div>)}
    <div className={styles.controls}>
      {picking !== 'list' ? <Button size="sm" onClick={() => setMode('list')}>{t('common.cancel')}</Button> : <>
        {owner && <>
          {members.length < query.data.max_members && <Button size="sm" onClick={() => setMode('add')}>{t('chat.manage.add')}</Button>}
          <Button size="sm" onClick={() => { setName(channel.title); setMode('rename') }}>{t('chat.manage.rename')}</Button>
          {members.some(member => !member.owner && !member.me) && <Button size="sm" onClick={() => setMode('transfer')}>{t('chat.manage.transfer')}</Button>}
        </>}
        <Button size="sm" disabled={write.isPending} onClick={() => {
          if (window.confirm(t(owner ? 'chat.manage.dissolveConfirm' : 'chat.manage.leaveConfirm')))
            write.mutate({ method: 'DELETE', path: owner ? url : '/api/v1/chat/channels/' + channel.id + '/membership' })
        }}>{t(owner ? 'chat.manage.dissolve' : 'chat.manage.leaveGroup')}</Button>
      </>}
    </div>
    {write.isError && <p role="alert">{describe(write.error)}</p>}
  </div>
}

export function ChannelForm({ channel, onClose }: { channel?: ChatChannel; onClose: () => void }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const client = useQueryClient()
  const describe = useErrorMessage()
  const { username } = useAuthState()
  const [name, setName] = useState(channel?.sourceName ?? channel?.title ?? '')
  const [slug, setSlug] = useState(channel?.slug ?? '')
  const [description, setDescription] = useState(channel?.sourceDescription ?? channel?.description ?? '')
  const [staff, setStaff] = useState(Boolean(channel?.staffOnly))
  const write = useMutation({
    mutationFn: () => apiRequest<{channel?: {id: number}}>({ path: '/api/v1/chat/channels' + (channel ? '/' + channel.id : ''), method: channel ? 'PUT' : 'POST', expectedUsername: username,
      json: channel ? { name: name.trim(), description: description.trim(), staff_only: staff } : { name: name.trim(), slug, description: description.trim() }, priority: 'user' }),
    onSuccess: async result => {
      await client.invalidateQueries({ queryKey: CHANNELS_KEY })
      onClose()
      if (!channel && result?.channel) navigate(paths.chat(result.channel.id))
    }
  })
  return <Dialog open onClose={onClose} title={t(channel ? 'chat.manage.editChannel' : 'chat.manage.createChannel')}>
    <form className={styles.form} onSubmit={event => { event.preventDefault(); if (!write.isPending) write.mutate() }}>
      <label>{t('chat.manage.channelName')}<input required minLength={2} maxLength={20} value={name} onChange={e => setName(e.target.value)} /></label>
      <label>{t('chat.manage.slug')}<input required disabled={!!channel} maxLength={24} pattern={'[a-z0-9][a-z0-9\\x2d]{0,22}[a-z0-9]'} value={slug} onChange={e => setSlug(e.target.value.toLowerCase())}/></label>
      <label>{t('chat.manage.description')}<textarea maxLength={60} value={description} onChange={e => setDescription(e.target.value)}/></label>
      {channel && <label className={styles.checked}><input type="checkbox" checked={staff} onChange={event => setStaff(event.target.checked)}/>{t('chat.manage.staffOnly')}</label>}
      {write.isError && <p role="alert">{describe(write.error)}</p>}
      <Button type="submit" variant="primary" disabled={write.isPending || name.trim().length < 2}>{t(channel ? 'common.save' : 'chat.manage.createChannel')}</Button>
    </form>
  </Dialog>
}

export function ConversationMenu({ channel }: { channel: ChatChannel }) {
  const { t } = useTranslation()
  const { username } = useAuthState()
  const me = useCurrentUser()
  const describe = useErrorMessage()
  const navigate = useNavigate()
  const client = useQueryClient()
  const [open, setOpen] = useState<'members'|'edit' | null>(null)
  const joined = channel.current_user_membership?.following !== false
  const publicChannel = channel.chatable_type === 'Category'
  const manage = publicChannel && me?.can_manage_chat_channels
  const write = useMutation({
    mutationFn: async (action: 'read'|'leave'|'archive') => {
      const path = '/api/v1/chat/channels/' + channel.id
      if (action === 'read') {
        const latest = await fetchMessages(channel.id, channel.peer)
        const id = Math.max(0, ...latest.messages.map(message => message.id))
        if (id) await apiRequest({ path: '/api/v1/chat/conversations/' + channel.id + '/read', method: 'PUT', json: { message_id: id }, expectedUsername: username })
      } else await apiRequest({ path: action === 'leave' ? path + '/membership' : path, method: 'DELETE', expectedUsername: username })
    },
    onSuccess: async (_,action) => {
      if (action === 'archive') navigate(paths.chat(), { replace: true })
      await client.invalidateQueries({ queryKey: CHANNELS_KEY })
    },
    onError: error => showToast(describe(error), 'danger')
  })
  const items: MenuItem[] = []
  if (channel.id && joined) items.push({ key: 'read', label: t('chat.manage.read'), disabled: write.isPending, onSelect: () => write.mutate('read') })
  if (publicChannel && joined) items.push({ key: 'leave', label: t('chat.manage.leaveChannel'), disabled: write.isPending, onSelect: () => { if (window.confirm(t('chat.manage.leaveConfirm'))) write.mutate('leave') } })
  if (manage) items.push({ key: 'edit', label: t('chat.manage.editChannel'), onSelect: () => setOpen('edit') },
    { key: 'archive', label: t('chat.manage.archive'), disabled: write.isPending, danger: true, onSelect: () => { if (window.confirm(t('chat.manage.archiveConfirm'))) write.mutate('archive') } })
  return <>{channel.chatable_type === 'Group' && <IconButton label={t('chat.manage.roster')} onClick={() => setOpen('members')}><Users/></IconButton>}
    {!!items.length && <DropdownMenu portal items={items} trigger={({ toggle }) => <IconButton label={t('chat.manage.more')} onClick={toggle}><MoreHorizontal/></IconButton>}/>}
    {open === 'members' && <Dialog open title={t('chat.manage.roster')} onClose={() => setOpen(null)}><GroupRoster channel={channel}/></Dialog>}
    {open === 'edit' && manage && <ChannelForm channel={channel} onClose={() => setOpen(null)}/>}
  </>
}
