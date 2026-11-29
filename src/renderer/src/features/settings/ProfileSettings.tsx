import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiException, apiRequest } from '../../api/client'
import { useErrorMessage } from '../../api/use-error-message'
import { absoluteUrl } from '../../lib/discourse'
import { Avatar } from '../../components/Avatar'
import { Button } from '../../components/Button'
import { SkeletonLine } from '../../components/Skeleton'
import { showToast } from '../../components/toast-store'
import { CURRENT_USER_KEY, useAuthState } from '../account/use-session'
import { useSignInDialog } from '../account/sign-in-store'
import styles from './SettingsPage.module.css'

interface Me {
  username: string
  name: string | null
  bio_raw: string
  location: string
  website: string
  title?: string | null
  avatar_url?: string
  cover_url?: string
}

export function ProfileSettings(): React.JSX.Element {
  const { t } = useTranslation()
  const auth = useAuthState()
  const signIn = useSignInDialog((s) => s.show)
  const describe = useErrorMessage()
  const result = useQuery({
    queryKey: ['editable-profile', auth.username],
    enabled: auth.status === 'signedIn',
    queryFn: () => apiRequest<{ user: Me }>({ path: '/api/v1/me', expectedUsername: auth.username })
  })
  if (auth.status !== 'signedIn') return <Button onClick={signIn}>{t('account.signIn')}</Button>
  if (result.isPending) return <SkeletonLine width={0.7} />
  if (result.isError)
    return (
      <p>
        {describe(result.error)} <Button onClick={() => void result.refetch()}>{t('common.retry')}</Button>
      </p>
    )
  return <ProfileForm key={result.data.user.username} user={result.data.user} />
}

type ProfileFields = Record<'name' | 'bio' | 'location' | 'website', string>
interface ProfileDraft { fields: ProfileFields; revision: number; submitted?: number; error?: string }

function ProfileForm({ user }: { user: Me }): React.JSX.Element {
  const { t } = useTranslation()
  const describe = useErrorMessage()
  const client = useQueryClient()
  const draftKey = ['profile-edit-draft', user.username]
  const { data: draft } = useQuery<ProfileDraft | null>({
    queryKey: draftKey, initialData: null, enabled: false, gcTime: Infinity, queryFn: () => null
  })
  const [editing, setEditing] = useState<ProfileFields | null>(null)
  const fields = editing ?? draft?.fields ?? { name: user.name ?? '', bio: user.bio_raw || '', location: user.location || '', website: user.website || '' }
  function edit(key: keyof ProfileFields, value: string) {
    setEditing({ ...fields, [key]: value })
    client.setQueryData<ProfileDraft>(draftKey, previous => ({
      fields: { ...(previous?.fields ?? fields), [key]: value },
      revision: (previous?.revision ?? 0) + 1, submitted: previous?.submitted
    }))
  }
  const file = useRef<HTMLInputElement>(null)
  const kind = useRef<'avatar' | 'cover'>('avatar')
  const refresh = async () => {
    await Promise.all(
      [['editable-profile', user.username], CURRENT_USER_KEY, ['profile', user.username]].map((queryKey) =>
        client.invalidateQueries({ queryKey })
      )
    )
    showToast(t('settings.saved'), 'success')
  }
  const save = useMutation({
    scope: { id: 'profile-edit-' + user.username },
    mutationFn: (snapshot: ProfileDraft) => apiRequest<{ user: Me }>({
      method: 'PUT', path: '/api/v1/me', expectedUsername: user.username, json: snapshot.fields, priority: 'user'
    }),
    onSuccess: (data, snapshot) => {
      if (data?.user) client.setQueryData(['editable-profile', user.username], data)
      client.setQueryData<ProfileDraft | null>(draftKey, current => current?.revision === snapshot.revision ? null : current)
      void refresh()
    },
    onError: (error, snapshot) => {
      const message = describe(error)
      client.setQueryData<ProfileDraft | null>(draftKey, current => current?.submitted === snapshot.revision ?
        { ...current, submitted: undefined, error: message } : current)
      showToast(message, 'danger')
    }
  })
  function commit(retry = false) {
    const current = client.getQueryData<ProfileDraft | null>(draftKey)
    if (!current || current.submitted === current.revision || (current.error && !retry)) return
    client.setQueryData(draftKey, { ...current, submitted: current.revision, error: undefined })
    save.mutate(current)
  }
  // Shortcuts can close settings without moving focus out of the active field first.
  const flush = useRef(commit)
  useEffect(() => { flush.current = commit })
  useEffect(() => () => flush.current(), [])
  const upload = useMutation({
    mutationFn: async ({ selected, target }: { selected: File; target: 'avatar' | 'cover' }) => {
      const data = await window.nodeloc.api.upload({
        expectedUsername: user.username,
        fileName: selected.name,
        mimeType: selected.type,
        data: await selected.arrayBuffer(),
        uploadType: target === 'avatar' ? 'avatar' : 'profile_background'
      })
      if (!data.ok) throw new ApiException(data.error)
      if (!('id' in data.data)) throw new Error(t('composer.upload.failed'))
      return apiRequest({
        method: 'PUT',
        path: '/api/v1/me/' + target,
        expectedUsername: user.username,
        json: { upload_id: data.data.id },
        priority: 'user'
      })
    },
    onSuccess: refresh,
    onError: (e) => showToast(describe(e), 'danger')
  })
  const pick = (target: 'avatar' | 'cover') => {
    kind.current = target
    file.current?.click()
  }
  return (
    <>
      <div className={styles.profileCard}>
        <div className={styles.cover}>
          {user.cover_url && <img src={absoluteUrl(user.cover_url)} alt="" />}
          <Button size="sm" disabled={upload.isPending} onClick={() => pick('cover')}>
            {t('settings.profile.cover')}
          </Button>
        </div>
        <div className={styles.identity}>
          <Avatar username={user.username} template={user.avatar_url} size={58} />
          <span>
            <strong>{user.name || user.username}</strong>
            <small>@{user.username}</small>
          </span>
          <Button size="sm" disabled={upload.isPending} onClick={() => pick('avatar')}>
            {t('settings.profile.avatar')}
          </Button>
        </div>
      </div>
      <input
        ref={file}
        type="file"
        hidden
        accept="image/*"
        onChange={(e) => {
          const selected = e.target.files?.[0]
          e.target.value = ''
          if (selected) upload.mutate({ selected, target: kind.current })
        }}
      />
      <form
        onBlur={() => { commit(); setEditing(null) }}
        onSubmit={(e) => {
          e.preventDefault()
          commit(true)
        }}
      >
        <h2 className={styles.sectionTitle}>{t('settings.profile.public')}</h2>
        {(['name', 'bio', 'location', 'website'] as const).map((key) => (
          <label className={styles.field} key={key}>
            <span>
              {t('settings.profile.' + key)}
              {key === 'bio' && <small>{t('settings.menu.bioHint')}</small>}
            </span>
            {key === 'bio' ? (
              <textarea
                rows={2}
                maxLength={80}
                aria-description={t('settings.menu.bioHint')}
                value={fields[key]}
                onChange={(e) => edit(key, e.target.value)}
              />
            ) : (
              <input value={fields[key]} onChange={(e) => edit(key, e.target.value)} />
            )}
          </label>
        ))}
        {draft?.error && <div className={styles.save} role="alert">{draft.error}
          <Button size="sm" type="submit">{t('common.retry')}</Button></div>}
      </form>
      <DisplayGroup user={user} />
    </>
  )
}

function DisplayGroup({ user }: { user: Me }) {
  const { t } = useTranslation()
  const describe = useErrorMessage()
  const client = useQueryClient()
  const queryKey = ['profile-groups', user.username]
  const groups = useQuery({
    queryKey,
    queryFn: () =>
      apiRequest<{ groups: { id: number; label: string; title?: string }[]; primary_group_id: number }>({
        path: '/api/v1/me/groups',
        expectedUsername: user.username
      })
  })
  const update = useMutation({
    mutationFn: (id: number) =>
      apiRequest({
        path: '/api/v1/me/primary-group',
        method: 'PUT',
        expectedUsername: user.username,
        json: { group_id: id }
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey })
      void client.invalidateQueries({ queryKey: ['profile', user.username] })
    },
    onError: (e) => showToast(describe(e), 'danger')
  })
  if (groups.isError)
    return (
      <div className={styles.detailRow}>
        <span>{t('settings.menu.displayTitle')}</span>
        <Button size="sm" onClick={() => void groups.refetch()}>
          {t('common.retry')}
        </Button>
      </div>
    )
  return (
    <div className={styles.detailRow}>
      <span>{t('settings.menu.displayTitle')}</span>
      {user.title || !groups.data?.groups?.length ? (
        <strong>{user.title || t('settings.menu.noTitle')}</strong>
      ) : (
        <select
          aria-label={t('settings.menu.displayTitle')}
          disabled={update.isPending}
          value={update.isPending ? update.variables : groups.data.primary_group_id || 0}
          onChange={(e) => update.mutate(Number(e.target.value))}
        >
          <option value={0}>{t('settings.menu.automatic')}</option>
          {groups.data.groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.title || g.label}
            </option>
          ))}
        </select>
      )}
    </div>
  )
}
