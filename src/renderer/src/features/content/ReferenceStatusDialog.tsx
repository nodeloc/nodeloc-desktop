import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { apiRequest } from '../../api/client'
import { useErrorMessage } from '../../api/use-error-message'
import { Button } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import { Spinner } from '../../components/Spinner'
import { Switch } from '../../components/Switch'
import { referenceCardKey } from './reference-card-key'

interface UserStatus { emoji: string; text: string; expires_at?: string | null; pause: boolean }
const empty: UserStatus = { emoji: '', text: '', pause: false }

export function ReferenceStatusDialog({ username, onClose }: { username: string; onClose: () => void }) {
  const { t } = useTranslation()
  const describe = useErrorMessage()
  const status = useQuery({ queryKey: ['account-presence', username], queryFn: () =>
    apiRequest<{ status: UserStatus | null }>({ path: '/api/v1/me/status', expectedUsername: username }) })
  return <Dialog open title={t('content.reference.status')} onClose={onClose} width={400}>
    {status.isPending ? <Spinner /> : status.isError ? <p role="alert">{describe(status.error)}
      <Button onClick={() => void status.refetch()}>{t('common.retry')}</Button></p> :
      <StatusForm initial={status.data.status || empty} username={username} onClose={onClose} />}
  </Dialog>
}

function localTime(value: string) {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return ''
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

function StatusForm({ initial, username, onClose }: { initial: UserStatus; username: string; onClose: () => void }) {
  const { t } = useTranslation()
  const describe = useErrorMessage()
  const client = useQueryClient()
  const [emoji, setEmoji] = useState(initial.emoji)
  const [message, setMessage] = useState(initial.text)
  const [pause, setPause] = useState(initial.pause)
  const [clear, setClear] = useState(initial.expires_at ? 'custom' : 'never')
  const [custom, setCustom] = useState(initial.expires_at ? localTime(initial.expires_at) : '')
  const expiry = new Date(custom).getTime()
  const valid = Boolean(emoji.trim() || message.trim()) && (clear !== 'custom' || (expiry > Date.now() && expiry <= Date.now() + 366 * 864e5))
  const save = useMutation({
    mutationFn: (remove: boolean) => apiRequest({
      expectedUsername: username, path: '/api/v1/me/status', method: remove ? 'DELETE' : 'PUT', priority: 'user',
      json: remove ? undefined : { emoji: emoji.trim() || '💬', text: message.trim(), pause, clear,
        ...(clear === 'custom' ? { until: new Date(expiry).toISOString() } : {}) }
    }),
    onSuccess: async () => {
      await Promise.all([['account-presence', username], referenceCardKey(username, 'user', username), ['profile', username]]
        .map(queryKey => client.invalidateQueries({ queryKey })))
      onClose()
    }
  })
  return <form className="reference-status-form" onSubmit={event => { event.preventDefault(); if (valid && !save.isPending) save.mutate(false) }}>
    <fieldset disabled={save.isPending}>
      <label>{t('content.reference.emoji')}<input value={emoji} maxLength={35} onChange={e => setEmoji(e.target.value)} /></label>
      <label>{t('content.reference.message')}<input value={message} onChange={e => setMessage(Array.from(e.target.value).slice(0, 30).join(''))} /></label>
      <Switch label={t('content.reference.pause')} checked={pause} onChange={setPause} />
      <label>{t('content.reference.clearAt')}<select value={clear} onChange={e => setClear(e.target.value)}>
        {['never', '1h', '2h', 'tomorrow', 'custom'].map(k => <option key={k} value={k}>{t('content.reference.expiry.' + k)}</option>)}</select></label>
      {clear === 'custom' && <input type="datetime-local" aria-label={t('content.reference.expiry.custom')} value={custom} onChange={e => setCustom(e.target.value)} />}
    </fieldset>
    {save.isError && <p role="alert">{describe(save.error)}</p>}
    <footer>
      {(initial.emoji || initial.text) && <Button size="sm" disabled={save.isPending} onClick={() => save.mutate(true)}>{t('content.reference.clear')}</Button>}
      <Button disabled={save.isPending} onClick={onClose}>{t('common.cancel')}</Button>
      <Button variant="primary" type="submit" disabled={!valid || save.isPending}>{t('common.save')}</Button>
    </footer>
  </form>
}
