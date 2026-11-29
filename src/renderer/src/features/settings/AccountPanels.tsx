import { SITE_ORIGIN } from '@shared/site'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { apiRequest } from '../../api/client'
import { accountSettingsRequest } from '../../api/account-settings'
import { referenceCardKey, refreshUserBlock } from '../content/reference-card-key'
import { useErrorMessage } from '../../api/use-error-message'
import { Button } from '../../components/Button'
import { Switch } from '../../components/Switch'
import { SkeletonLine } from '../../components/Skeleton'
import { showToast } from '../../components/toast-store'
import { useAuthState } from '../account/use-session'
import { useSignInDialog } from '../account/sign-in-store'
import styles from './SettingsPage.module.css'

const key = 'settings.menu.'
export function AccountGuard({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation()
  const auth = useAuthState()
  const show = useSignInDialog((s) => s.show)
  return auth.status === 'signedIn' && auth.username ? (
    <>{children}</>
  ) : (
    <Button onClick={show}>{t('account.signIn')}</Button>
  )
}

function useSectionQuery<T>(path: string) {
  const { username } = useAuthState()
  return useQuery({
    queryKey: ['settings-section', username, path],
    queryFn: () => apiRequest<T>({ path, expectedUsername: username }),
    enabled: !!username,
    staleTime: 15_000,
    refetchOnWindowFocus: 'always'
  })
}

function Notice({ error, retry }: { error: unknown; retry: () => void }) {
  const describe = useErrorMessage()
  const { t } = useTranslation()
  return (
    <p role="alert">
      {describe(error)}{' '}
      <Button size="sm" onClick={retry}>
        {t('common.retry')}
      </Button>
    </p>
  )
}

export function MyAccount() {
  const { t } = useTranslation()
  const { username } = useAuthState()
  const client = useQueryClient()
  const me = useSectionQuery<{ user: { email?: string; username: string } }>('/api/v1/me')
  const account = useSectionQuery<{ account: { phone?: string; pending_email?: string; has_password: boolean } }>(
    '/api/v1/me/account'
  )
  const [edit, setEdit] = useState<'phone' | 'email' | null>(null)
  const [value, setValue] = useState('')
  const [password, setPassword] = useState('')
  const describe = useErrorMessage()
  const save = useMutation({
    mutationFn: () =>
      apiRequest({
        path: '/api/v1/me/' + edit,
        method: edit === 'email' ? 'POST' : 'PUT',
        expectedUsername: username,
        json: edit === 'email' ? { email: value.trim(), password } : { phone: value.trim() }
      }),
    onSuccess: () => {
      setEdit(null)
      setPassword('')
      void client.invalidateQueries({ queryKey: ['settings-section', username] })
      showToast(t(key + (edit === 'email' ? 'emailUpdated' : 'phoneUpdated')), 'success')
    }
  })
  if (account.isPending || me.isPending) return <SkeletonLine width={0.6} />
  if (account.isError || me.isError)
    return (
      <Notice
        error={account.error ?? me.error}
        retry={() => {
          void account.refetch()
          void me.refetch()
        }}
      />
    )
  const data = account.data.account
  return (
    <>
      <h2 className={styles.sectionTitle}>{t(key + 'basic')}</h2>
      {(['email', 'phone'] as const).map((field) => (
        <div key={field} className={styles.detailRow}>
          <div>
            <strong>{t(key + field)}</strong>
            <small>{(field === 'email' ? me.data.user.email : data.phone) || '—'}</small>
            {field === 'email' && data.pending_email && (
              <small>
                {t(key + 'pending')} · {data.pending_email}
              </small>
            )}
          </div>
          <Button
            size="sm"
            onClick={() => {
              setEdit(field)
              setValue((field === 'email' ? me.data.user.email : data.phone) || '')
              setPassword('')
              save.reset()
            }}
          >
            {t(key + 'update')}
          </Button>
        </div>
      ))}
      {edit && (
        <form
          className={styles.detailForm}
          onSubmit={(e) => {
            e.preventDefault()
            save.mutate()
          }}
        >
          <label>
            {t(key + edit)}
            <input
              type={edit === 'phone' ? 'tel' : 'email'}
              required={edit === 'email'}
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          </label>
          {edit === 'email' && data.has_password && (
            <label>
              {t(key + 'emailPassword')}
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                required
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
          )}
          {save.isError && <p role="alert">{describe(save.error)}</p>}
          <div>
            <Button type="submit" variant="primary" disabled={save.isPending}>
              {t(key + 'save')}
            </Button>
            <Button
              onClick={() => {
                setEdit(null)
                setPassword('')
              }}
              disabled={save.isPending}
            >
              {t(key + 'cancel')}
            </Button>
          </div>
        </form>
      )}
      <h2 className={styles.sectionTitle}>{t(key + 'accountSecurity')}</h2>
      <Button onClick={() => void window.nodeloc.browser.open(SITE_ORIGIN + '/settings#account')}>
        {t(key + 'securityWeb')}
      </Button>
      <h2 className={styles.sectionTitle}>{t(key + 'data')}</h2>
      <Button onClick={() => void window.nodeloc.browser.open(SITE_ORIGIN + '/settings#account')}>
        {t(key + 'dataWeb')}
      </Button>
    </>
  )
}

type Identity = { provider: string; label: string; linked: boolean; email?: string; name?: string }
export function LinkedAccounts() {
  const { t } = useTranslation()
  const { username } = useAuthState()
  const query = useSectionQuery<{ identities: Identity[]; has_password: boolean }>('/api/v1/me/identities')
  const [confirm, setConfirm] = useState('')
  const describe = useErrorMessage()
  const mutation = useMutation({
    mutationFn: (provider: string) =>
      apiRequest({
        path: '/api/v1/me/identities/' + encodeURIComponent(provider),
        method: 'DELETE',
        expectedUsername: username
      }),
    onSuccess: () => {
      setConfirm('')
      void query.refetch()
    },
    onError: (err) => showToast(describe(err), 'danger')
  })
  if (query.isPending) return <SkeletonLine width={0.6} />
  if (query.isError) return <Notice error={query.error} retry={query.refetch} />
  return (
    <>
      {query.data.identities?.map((i) => (
        <div className={styles.detailRow} key={i.provider}>
          <div>
            <strong>{i.label}</strong>
            <small>{i.name || i.email || (!i.linked && t(key + 'unlinked'))}</small>
          </div>
          {confirm === i.provider ? (
            <div>
              <span>{t(key + 'unlinkConfirm', { name: i.label })}</span>
              <Button size="sm" disabled={mutation.isPending} onClick={() => mutation.mutate(i.provider)}>
                {t(key + 'confirm')}
              </Button>
              <Button size="sm" onClick={() => setConfirm('')}>
                {t(key + 'cancel')}
              </Button>
            </div>
          ) : (
            <Button
              size="sm"
              onClick={() =>
                i.linked
                  ? setConfirm(i.provider)
                  : void window.nodeloc.browser.open(
                      SITE_ORIGIN + '/auth/' + encodeURIComponent(i.provider) + '?link=1'
                    )
              }
            >
              {t(key + (i.linked ? 'unlink' : 'connect'))}
            </Button>
          )}
        </div>
      ))}
      {!query.data.identities?.length && <p>{t(key + 'noProviders')}</p>}
    </>
  )
}

type Restriction = {
  kind: string
  id: number
  type: string
  reason?: string
  ends_at?: string
  node?: { name: string }
  appeal?: { status: string }
  can_appeal: boolean
}
export function AccountStatus() {
  const { t, i18n } = useTranslation()
  const auth = useAuthState()
  const info = useSectionQuery<{ restrictions: Restriction[] }>('/api/v1/me/restrictions')
  const [selected, setSelected] = useState<Restriction | null>(null)
  const [text, setText] = useState('')
  const [reason, setReason] = useState('wrong')
  const describe = useErrorMessage()
  const send = useMutation({
    mutationFn: (r: Restriction) =>
      apiRequest({
        path: '/api/v1/me/restrictions/' + encodeURIComponent(r.kind) + '/' + r.id + '/appeal',
        method: 'POST',
        expectedUsername: auth.username,
        json: { text: text.trim(), reason }
      }),
    onSuccess: () => {
      setSelected(null)
      void info.refetch()
      showToast(t(key + 'appealed'), 'success')
    }
  })
  if (info.isPending) return <SkeletonLine width={0.5} />
  if (info.isError) return <Notice error={info.error} retry={info.refetch} />
  return (
    <>
      {!info.data.restrictions?.length && <p>{t(key + 'normal')}</p>}
      {info.data.restrictions?.map((r) => (
        <div key={r.kind + r.id} className={styles.detailRow}>
          <div>
            <strong>
              {t(key + 'statusTypes.' + r.type, { defaultValue: r.type })} {r.node?.name}
            </strong>
            <small>{r.reason}</small>
            <small>
              {r.ends_at
                ? t(key + 'until') + ' ' + new Date(r.ends_at).toLocaleString(i18n.language)
                : t(key + 'permanent')}
            </small>
            {r.appeal && (
              <small>
                {t(key + 'appealed')} · {r.appeal.status}
              </small>
            )}
          </div>
          {r.can_appeal && (
            <Button
              size="sm"
              onClick={() => {
                setText('')
                setSelected(r)
                setReason('wrong')
                send.reset()
              }}
            >
              {t(key + 'appeal')}
            </Button>
          )}
        </div>
      ))}
      {selected && (
        <form
          className={styles.detailForm}
          onSubmit={(e) => {
            e.preventDefault()
            send.mutate(selected)
          }}
        >
          <label>
            {t(key + 'reason')}
            <select value={reason} onChange={(e) => setReason(e.target.value)}>
              <option value="wrong">{t(key + 'wrong')}</option>
              <option value="will_improve">{t(key + 'improve')}</option>
            </select>
          </label>
          <label>
            {t(key + 'appealText')}
            <textarea required minLength={10} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
          </label>
          {send.isError && <p role="alert">{describe(send.error)}</p>}
          <div>
            <Button type="submit" disabled={send.isPending || text.trim().length < 10} variant="primary">
              {t(key + 'appeal')}
            </Button>
            <Button onClick={() => setSelected(null)}>{t(key + 'cancel')}</Button>
          </div>
        </form>
      )}
    </>
  )
}

type Preferences = { settings: Record<string, string | boolean>; delivery: { tz: string } }
export function ServerPreferences({ section }: { section: 'privacy' | 'feed' | 'language' }) {
  const { t } = useTranslation()
  const auth = useAuthState()
  const client = useQueryClient()
  const queryKey = ['account-settings', auth.username]
  const query = useQuery({
    queryKey,
    queryFn: () => accountSettingsRequest<Preferences>(auth.username),
    enabled: !!auth.username
  })
  const describe = useErrorMessage()
  const write = useMutation({
    mutationFn: (patch: Record<string, unknown>) => accountSettingsRequest<Preferences>(auth.username, patch),
    onSuccess: (next) => client.setQueryData(queryKey, next),
    onError: (e) => showToast(describe(e), 'danger')
  })
  if (query.isPending) return <SkeletonLine width={0.55} />
  if (query.isError) return <Notice error={query.error} retry={query.refetch} />
  const { settings, delivery } = query.data
  const toggle = (field: string) => (
    <Switch
      key={field}
      label={t(key + field)}
      checked={!!settings[field]}
      disabled={write.isPending}
      onChange={(on) => write.mutate({ [field]: on })}
    />
  )
  const select = (field: string, options: string[]) => (
    <label key={field} className={styles.detailRow}>
      {t(key + field)}
      <select
        value={String(settings[field] ?? options[0])}
        disabled={write.isPending}
        onChange={(e) => write.mutate({ [field]: e.target.value })}
      >
        {options.map((v) => (
          <option key={v} value={v}>
            {t(key + (v === '' ? 'siteDefault' : field === 'home_sort' && v === 'following' ? 'followed' : v))}
          </option>
        ))}
      </select>
    </label>
  )
  if (section === 'privacy')
    return (
      <>
        <h2 className={styles.sectionTitle}>{t(key + 'interaction')}</h2>
        {toggle('allow_follow')}
        {select('message_policy', ['everyone', 'following', 'nobody'])}
        {select('mention_policy', ['everyone', 'following', 'nobody'])}
        <h2 className={styles.sectionTitle}>{t(key + 'visibility')}</h2>
        {toggle('show_level')}
        {toggle('search_index')}
        {toggle('show_upvotes')}
        <Sessions />
      </>
    )
  if (section === 'language')
    return (
      <label className={styles.detailRow}>
        {t(key + 'timeZone')}
        <select
          value={delivery?.tz || 'Asia/Shanghai'}
          disabled={write.isPending}
          onChange={(e) => write.mutate({ delivery: { tz: e.target.value } })}
        >
          {[...new Set([delivery?.tz || 'Asia/Shanghai', 'UTC', ...Intl.supportedValuesOf('timeZone')])].map((zone) => (
            <option key={zone}>{zone}</option>
          ))}
        </select>
      </label>
    )
  return (
    <>
      {select('home_sort', ['', 'hot', 'latest', 'fresh', 'featured', 'rising', 'for_you', 'following'])}
      {select('feed_view', ['', 'card', 'compact'])}
      {select('topic_list_load', ['auto', 'page'])}
      {toggle('show_adult')}
      {toggle('show_signatures')}
      {toggle('node_tint')}
    </>
  )
}

function Sessions() {
  const { t, i18n } = useTranslation()
  const { username } = useAuthState()
  const query = useSectionQuery<{
    sessions: { id: number; current: boolean; user_agent: string; ip: string; last_seen_at: string }[]
  }>('/api/v1/me/sessions')
  const [confirm, setConfirm] = useState<number | null>(null)
  const describe = useErrorMessage()
  const revoke = useMutation({
    mutationFn: (id: number) =>
      apiRequest({ path: '/api/v1/me/sessions/' + id, method: 'DELETE', expectedUsername: username }),
    onSuccess: () => {
      setConfirm(null)
      void query.refetch()
    },
    onError: (e) => showToast(describe(e), 'danger')
  })
  return (
    <section>
      <h2 className={styles.sectionTitle}>{t(key + 'sessions')}</h2>
      {query.isPending && <SkeletonLine width={0.6} />}
      {query.isError && <Notice error={query.error} retry={query.refetch} />}
      {query.data?.sessions?.map((s) => (
        <div key={s.id} className={styles.detailRow}>
          <div>
            <strong>{s.user_agent}</strong>
            <small>
              {s.ip} · {new Date(s.last_seen_at).toLocaleString(i18n.language)}
            </small>
          </div>
          {s.current ? (
            <small>{t(key + 'current')}</small>
          ) : confirm === s.id ? (
            <div>
              <span>{t(key + 'removeSession')}</span>
              <Button size="sm" disabled={revoke.isPending} onClick={() => revoke.mutate(s.id)}>
                {t(key + 'confirm')}
              </Button>
              <Button size="sm" onClick={() => setConfirm(null)}>
                {t(key + 'cancel')}
              </Button>
            </div>
          ) : (
            <Button size="sm" onClick={() => setConfirm(s.id)}>
              {t(key + 'revoke')}
            </Button>
          )}
        </div>
      ))}
    </section>
  )
}

export function BlockList() {
  const { t } = useTranslation()
  const { username } = useAuthState()
  const [type, setType] = useState<'users' | 'nodes'>('users')
  const [search, setSearch] = useState('')
  const path = type === 'users' ? '/api/v1/me/blocks' : '/api/v1/me/node-blocks'
  const query = useSectionQuery<{
    users?: { username: string; name?: string }[]
    nodes?: { slug: string; name: string }[]
  }>(path)
  const describe = useErrorMessage()
  const client = useQueryClient()
  const remove = useMutation({
    mutationFn: ({ resource, slug }: { resource: 'users' | 'nodes'; slug: string }) =>
      apiRequest({
        path: '/api/v1/' + resource + '/' + encodeURIComponent(slug) + '/block',
        method: 'DELETE',
        expectedUsername: username
      }),
    onSuccess: (_response, { resource, slug }) => {
      if (resource === 'users') return refreshUserBlock(client, username)
      void client.invalidateQueries({ queryKey: referenceCardKey(username, 'node', slug) })
      void client.invalidateQueries({ queryKey: ['settings-section', username] })
      void client.invalidateQueries({ queryKey: ['profile'] })
      void client.invalidateQueries({ queryKey: ['topic-list'] })
    },
    onError: (e) => showToast(describe(e), 'danger')
  })
  const entries =
    type === 'users'
      ? query.data?.users?.map((u) => ({ slug: u.username, name: u.name || u.username }))
      : query.data?.nodes
  return (
    <>
      <div className={styles.segmentRow}>
        {(['users', 'nodes'] as const).map((v) => (
          <Button
            key={v}
            size="sm"
            aria-pressed={type === v}
            variant={type === v ? 'primary' : 'secondary'}
            onClick={() => {
              setSearch('')
              setType(v)
            }}
          >
            {t(key + v)}
          </Button>
        ))}
      </div>
      <input
        className={styles.filterInput}
        type="search"
        aria-label={t(key + 'search')}
        placeholder={t(key + 'search')}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {query.isError && <Notice error={query.error} retry={query.refetch} />}
      {query.isPending && <SkeletonLine width={0.6} />}
      {query.isSuccess && !(entries || []).length && <p>{t(key + 'emptyBlocks')}</p>}
      {entries
        ?.filter((item) => (item.name + ' ' + item.slug).toLowerCase().includes(search.toLowerCase()))
        .map((item) => (
          <div className={styles.detailRow} key={item.slug}>
            <div>
              <strong>{item.name}</strong>
              <small>
                {type === 'users' ? 'u/' : 'n/'}
                {item.slug}
              </small>
            </div>
            <Button
              size="sm"
              disabled={remove.isPending}
              onClick={() => remove.mutate({ resource: type, slug: item.slug })}
            >
              {t(key + 'unblock')}
            </Button>
          </div>
        ))}
    </>
  )
}

export function DraftsAndCache() {
  const { t } = useTranslation()
  const nav = useNavigate()
  const client = useQueryClient()
  const describe = useErrorMessage()
  const clear = useMutation({
    mutationFn: () => window.nodeloc.cache.clear(),
    onSuccess: () => {
      client.removeQueries({ type: 'inactive' })
      showToast(t(key + 'cacheDone'), 'success')
    },
    onError: (e) => showToast(describe(e), 'danger')
  })
  return (
    <>
      <div className={styles.detailRow}>
        <strong>{t('nav.drafts')}</strong>
        <Button onClick={() => nav('/drafts')}>{t(key + 'browseDrafts')}</Button>
      </div>
      <div className={styles.detailRow}>
        <span>{t(key + 'cacheHint')}</span>
        <Button disabled={clear.isPending} onClick={() => clear.mutate()}>
          {t(key + 'clearCache')}
        </Button>
      </div>
    </>
  )
}
