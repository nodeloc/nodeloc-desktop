import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell, Check, Ellipsis, Pin, Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { apiRequest } from '../../api/client'
import { useErrorMessage } from '../../api/use-error-message'
import { SITE_ORIGIN } from '@shared/site'
import { Button, IconButton } from '../../components/Button'
import { DropdownMenu } from '../../components/DropdownMenu'
import { Dialog } from '../../components/Dialog'
import { NodeIcon } from '../../components/NodeIcon'
import { SkeletonLine } from '../../components/Skeleton'
import { showToast } from '../../components/toast-store'
import { paths } from '../../lib/routes'
import { useNodesOverview } from '../nodes/use-node-directory'
import { CreateNodeButton } from '../nodes/CreateNodeDialog'
import { NodeInviteDialog } from '../nodes/NodeInviteDialog'
import { JOINED_NODES_KEY } from '../social/use-joined-nodes'
import { useAccountPermissions, useAuthState } from './use-session'
import { AccountGuard } from '../settings/AccountPanels'
import styles from './MyNodesPage.module.css'

type Group = 'own' | 'mod' | 'mem'
type Level = 'watching' | 'tracking' | 'normal' | 'muted'
type MyNode = {
  slug: string
  name: string
  color: string
  member_count: number
  owner: boolean
  role: string
  fresh: number
  joined_at: string
  pinned: boolean
  notification_level: Level
  pending?: { reports: number; queued: number; join_requests: number }
}
const levels: readonly Level[] = ['watching', 'tracking', 'normal', 'muted']
const groups: readonly Group[] = ['own', 'mod', 'mem']
const sorts = ['visit', 'fresh', 'joined', 'name'] as const
const classify = (n: MyNode): Group => (n.owner ? 'own' : n.role === 'moderator' ? 'mod' : 'mem')
const countPending = (n: MyNode) => (n.pending ? n.pending.reports + n.pending.queued + n.pending.join_requests : 0)
const key = 'settings.menu.'

export function MyNodesPage() {
  const { t } = useTranslation()
  return (
    <main className={styles.page}>
      <div className={styles.inner}>
        <header>
          <h1>{t(key + 'myNodes')}</h1>
          <CreateNodeButton className={styles.create}>
            <Plus size={16} />
            {t('nodes.create.title')}
          </CreateNodeButton>
        </header>
        <AccountGuard>
          <Memberships />
        </AccountGuard>
      </div>
    </main>
  )
}

function Memberships() {
  const { t, i18n } = useTranslation()
  const { username } = useAuthState()
  const client = useQueryClient()
  const describe = useErrorMessage()
  const [params, setParams] = useSearchParams()
  const [inviting, setInviting] = useState('')
  const [leaving, setLeaving] = useState<MyNode | null>(null)
  const queryKey = ['my-node-dashboard', username]
  const query = useQuery({
    queryKey,
    queryFn: () =>
      apiRequest<{ joined: MyNode[]; frequent: { slug: string }[] }>({
        path: '/api/v1/me/nodes',
        expectedUsername: username
      })
  })
  const overview = useNodesOverview()
  const permissions = useAccountPermissions()
  const change = useMutation({
    mutationFn: ({
      node,
      action,
      value
    }: {
      node: MyNode
      action: 'notification' | 'favorite' | 'membership'
      value?: Level
    }) =>
      apiRequest({
        path: '/api/v1/nodes/' + encodeURIComponent(node.slug) + '/' + action,
        expectedUsername: username,
        method: action === 'membership' || (action === 'favorite' && node.pinned) ? 'DELETE' : 'PUT',
        json: action === 'notification' ? { level: value } : undefined
      }),
    onSuccess: (_data, { node }) => {
      setLeaving(null)
      for (const q of [
        queryKey,
        ['node-memberships'],
        JOINED_NODES_KEY,
        ['node', node.slug],
        ['site'],
        ['profile-collections', username],
        ['topic-list', 'feed', 'joined']
      ])
        void client.invalidateQueries({ queryKey: q })
    },
    onError: (e) => showToast(describe(e), 'danger')
  })
  function update(name: string, value: string, replace = false) {
    const next = new URLSearchParams(params)
    if (value) next.set(name, value)
    else next.delete(name)
    setParams(next, { replace })
  }
  if (query.isPending) return <SkeletonLine width={0.6} />
  if (query.isError)
    return (
      <p role="alert">
        {describe(query.error)} <Button onClick={() => void query.refetch()}>{t('common.retry')}</Button>
      </p>
    )
  const all = query.data.joined
  const ownedCount = all.filter((n) => n.owner).length
  const ownedLimit = permissions.data?.limits['nodes.max_owned']
  const dailyLimit = permissions.data?.limits['nodes.per_day']
  const canCreate = permissions.data?.permissions.includes('nodes.create')
  const joinedSlugs = new Set(all.map((n) => n.slug))
  const suggested = overview.data?.recommended.filter((n) => !joinedSlugs.has(n.slug)).slice(0, 4) ?? []
  const term = (params.get('q') || '').trim().toLowerCase()
  const tab = params.get('tab') || 'all'
  const selected = groups.includes(tab as Group) ? tab : 'all'
  const sort = params.get('sort') || 'visit'
  const upcoming = all.filter((n) => countPending(n) > 0)
  const visits = new Map(query.data.frequent.map((n, i) => [n.slug, i]))
  const filtered = all.filter((n) => (n.name + ' ' + n.slug).toLowerCase().includes(term))
  function items(g: Group) {
    const list = filtered.filter((n) => classify(n) === g)
    if (g !== 'mem') return list
    if (sort === 'name') return list.sort((a, b) => a.name.localeCompare(b.name, i18n.language))
    if (sort === 'joined') return list.sort((a, b) => b.joined_at.localeCompare(a.joined_at))
    if (sort === 'fresh') return list.sort((a, b) => b.fresh - a.fresh)
    return list.sort((a, b) => (visits.get(a.slug) ?? Infinity) - (visits.get(b.slug) ?? Infinity))
  }
  return (
    <>
      <div className={styles.toolbar}>
        <div className={styles.tabs} role="group" aria-label={t(key + 'myNodes')}>
          {(['all', ...groups] as const).map((g) => (
            <button key={g} type="button" aria-pressed={selected === g} onClick={() => update('tab', g)}>
              {t(key + g)} <small>{g === 'all' ? all.length : all.filter((n) => classify(n) === g).length}</small>
            </button>
          ))}
        </div>
        <input
          type="search"
          aria-label={t(key + 'searchNode')}
          placeholder={t(key + 'searchNode')}
          value={params.get('q') ?? ''}
          onChange={(e) => update('q', e.target.value, true)}
        />
      </div>
      <div className={styles.columns}>
        <div>
          {groups
            .filter((g) => selected === 'all' || selected === g)
            .map((g) => (
              <section key={g} className={styles.group}>
                <div className={styles.groupHeading}>
                  <h2>{t(key + g)}</h2>
                  {g === 'mem' && (
                    <select
                      aria-label={t(key + 'sortNodes')}
                      value={sort}
                      onChange={(e) => update('sort', e.target.value)}
                    >
                      {sorts.map((s) => (
                        <option key={s} value={s}>
                          {t(key + 'order.' + s)}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                {!items(g).length && (
                  <p>
                    {t(key + 'empty')}
                    {g === 'mem' && (
                      <>
                        {' '}
                        · <Link to={paths.nodes()}>{t(key + 'browseNodes')}</Link>
                      </>
                    )}
                  </p>
                )}
                {items(g).map((n) => (
                  <article key={n.slug} className={styles.node}>
                    <NodeIcon name={n.name} color={n.color} size={36} />
                    <div className={styles.identity}>
                      <Link to={paths.node(n.slug)}>
                        <strong>{n.name}</strong>
                      </Link>
                      <small>
                        n/{n.slug} · {t(key + 'members', { count: n.member_count })}
                      </small>
                    </div>
                    {g !== 'mem' ? (
                      <div className={styles.actions}>
                        <Link to={paths.nodeMod(n.slug)}>{t(key + 'manage')}</Link>
                        <button type="button" onClick={() => setInviting(n.slug)}>
                          {t(key + 'inviteNode')}
                        </button>
                      </div>
                    ) : (
                      <div className={styles.actions}>
                        <DropdownMenu
                          trigger={({ toggle }) => (
                            <IconButton label={t(key + 'nodeNotify')} onClick={toggle}>
                              <Bell size={16} />
                            </IconButton>
                          )}
                          items={levels.map((level) => ({
                            key: level,
                            label: t(key + 'levels.' + level),
                            icon: level === n.notification_level ? <Check size={15} /> : undefined,
                            disabled: change.isPending,
                            onSelect: () => change.mutate({ node: n, action: 'notification', value: level })
                          }))}
                        />
                        <IconButton
                          label={t(key + (n.pinned ? 'unpin' : 'pin'))}
                          aria-pressed={n.pinned}
                          disabled={change.isPending}
                          onClick={() => change.mutate({ node: n, action: 'favorite' })}
                        >
                          <Pin size={16} />
                        </IconButton>
                        <DropdownMenu
                          trigger={({ toggle }) => (
                            <IconButton label={t(key + 'moreNode')} onClick={toggle}>
                              <Ellipsis size={16} />
                            </IconButton>
                          )}
                          items={[
                            {
                              key: 'copy',
                              label: t(key + 'copyLink'),
                              onSelect: () => {
                                void window.nodeloc.shell.copyText(SITE_ORIGIN + paths.node(n.slug))
                              }
                            },
                            { key: 'leave', label: t(key + 'leaveNode'), danger: true, onSelect: () => setLeaving(n) }
                          ]}
                        />
                      </div>
                    )}
                  </article>
                ))}
              </section>
            ))}
        </div>
        <aside className={styles.aside}>
          <h2>{t(key + 'nodeTasks')}</h2>
          {upcoming.length ? (
            upcoming.map((n) => (
              <Link to={paths.nodeMod(n.slug, 'review')} key={n.slug}>
                n/{n.slug}
                <b>{countPending(n)}</b>
              </Link>
            ))
          ) : (
            <p>{t(key + 'empty')}</p>
          )}
          {permissions.data && (
            <>
              <h2>{t(key + 'quota')}</h2>
              <p>
                {!canCreate
                  ? t(key + 'noCreate')
                  : ownedLimit && ownedLimit > 0
                    ? t(key + 'ownedQuota', { count: ownedCount, limit: ownedLimit })
                    : dailyLimit && dailyLimit > 0
                      ? t(key + 'dayQuota', { count: dailyLimit })
                      : t(key + 'unlimited')}
              </p>
            </>
          )}
          {suggested.length > 0 && (
            <>
              <h2>{t(key + 'suggested')}</h2>
              {suggested.map((n) => (
                <Link to={paths.node(n.slug)} key={n.slug}>
                  n/{n.slug}
                </Link>
              ))}
            </>
          )}
          <Link to={paths.nodes()}>{t(key + 'browseNodes')}</Link>
        </aside>
      </div>
      {inviting && <NodeInviteDialog slug={inviting} onClose={() => setInviting('')} />}
      <Dialog
        open={!!leaving}
        onClose={() => setLeaving(null)}
        title={t(key + 'leaveNode')}
        width={360}
        footer={
          <>
            <Button onClick={() => setLeaving(null)}>{t('common.cancel')}</Button>
            <Button
              variant="primary"
              disabled={change.isPending}
              onClick={() => {
                if (leaving) change.mutate({ node: leaving, action: 'membership' })
              }}
            >
              {t(key + 'confirm')}
            </Button>
          </>
        }
      >
        {leaving && t(key + 'confirmLeave', { name: leaving.name })}
      </Dialog>
    </>
  )
}
