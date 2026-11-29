import { SITE_ORIGIN } from '@shared/site'
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { apiRequest } from '../../api/client'
import { useErrorMessage } from '../../api/use-error-message'
import { Button } from '../../components/Button'
import { Spinner } from '../../components/Spinner'
import { paths } from '../../lib/routes'
import { useDebouncedValue } from '../search/use-search'
import { ActionFeedback } from './NodeEditors'
import { managementKey, nodeBase, useNodeAction } from './management'
import styles from './NodeModPage.module.css'

function QueryFeedback({ query }: { query: { isPending: boolean; error: unknown; refetch: () => Promise<unknown> } }) {
  const { t } = useTranslation()
  const describe = useErrorMessage()
  if (query.error) return <p role="alert">{describe(query.error)} <Button size="sm" onClick={() => void query.refetch()}>{t('common.retry')}</Button></p>
  return query.isPending ? <Spinner /> : null
}

interface AccessEntry { subject: string; level: number }
interface AccessGroup { subject: string; kind: string; name: string }

export function AccessList({ slug }: { slug: string }) {
  const { t } = useTranslation()
  const action = useNodeAction(slug)
  const [draft, setDraft] = useState<AccessEntry[] | null>(null)
  const list = useQuery({
    queryKey: [...managementKey(slug), 'access'],
    queryFn: () => apiRequest<{ entries: AccessEntry[]; groups: AccessGroup[] }>({ path: nodeBase(slug) + '/access' })
  })
  if (!list.data) return <QueryFeedback query={list}/>
  const entries = draft ?? list.data.entries ?? []
  const groups = list.data.groups
  const next = groups.find(group => !entries.some(row => row.subject === group.subject))
  function change(rows: AccessEntry[]) { action.reset(); setDraft(rows) }
  return <section className={styles.box}><h3>{t('nodeMod.accessList')}</h3>
    <form className={styles.form} onSubmit={event => {
      event.preventDefault()
      action.mutate({ method: 'PUT', path: '/access', json: { entries } }, { onSuccess: () => setDraft(null) })
    }}><fieldset disabled={action.isPending}>
      {entries.map((entry,index) => <div className={styles.row} key={index}>
        <select aria-label={t('nodeMod.accessGroup')} value={entry.subject} onChange={event => change(entries.map((row,i) => i === index ? { ...row, subject: event.target.value } : row))}>
          {groups.map(group => <option key={group.subject} value={group.subject} disabled={entries.some((other,i) => i !== index && other.subject === group.subject)}>
            {t('nodeMod.group.' + group.kind, { defaultValue: group.name, name: group.name })}</option>)}</select>
        <select aria-label={t('nodeMod.accessLevel')} value={entry.level} onChange={event => change(entries.map((row,i) => i === index ? { ...row, level: Number(event.target.value) } : row))}>
          {[1,2,3,4].map(level => <option key={level} value={level}>{t('nodeMod.accessLevels.' + level)}</option>)}</select>
        <Button size="sm" onClick={() => change(entries.filter((_,i) => i !== index))}>{t('nodeMod.remove')}</Button>
      </div>)}
      {!entries.length && <p>{t('nodeMod.empty')}</p>}
      <div className={styles.controls}><Button size="sm" disabled={!next} onClick={() => { if (next) change([...entries, { subject: next.subject, level: 1 }]) }}>{t('nodeMod.addEntry')}</Button>
        <Button size="sm" type="submit" variant="primary" disabled={!draft}>{t('nodeMod.saveAccess')}</Button></div>
    </fieldset><ActionFeedback error={action.error} saved={action.isSuccess}/></form>
  </section>
}

interface Member { id: number; username: string; name?: string; role: string; joined_at: string }
interface JoinRequest { id: number; username: string; reason: string }
export function MembersPanel({ slug, canEdit }: { slug: string; canEdit: boolean }) {
  const { t } = useTranslation()
  const action = useNodeAction(slug)
  const [term, setTerm] = useState('')
  const q = useDebouncedValue(term, 250)
  const members = useInfiniteQuery({
    queryKey: [...managementKey(slug), 'members', q], initialPageParam: 0,
    queryFn: ({ pageParam }) => apiRequest<{ members: Member[]; next_offset?: number }>({
      path: nodeBase(slug) + '/members', query: { offset: pageParam, q }
    }), getNextPageParam: last => last.next_offset
  })
  const joins = useQuery({
    queryKey: [...managementKey(slug), 'join-requests'],
    queryFn: () => apiRequest<{ requests: JoinRequest[] }>({ path: nodeBase(slug) + '/join-requests' })
  })
  return <><input type="search" className={styles.search} aria-label={t('nodeMod.searchMembers')} placeholder={t('nodeMod.searchMembers')} value={term} onChange={event => setTerm(event.target.value)} />
    <QueryFeedback query={members} /><ActionFeedback error={action.error}/>
    {members.data?.pages.flatMap(page => page.members).map(member => <div key={member.id} className={styles.row}>
      <Link to={paths.user(member.username)}>@{member.username}</Link><small>{t('nodeMod.roles.' + member.role, { defaultValue: member.role })}</small>
      {canEdit && member.role !== 'owner' && <Button size="sm" disabled={action.isPending} onClick={() => {
        const label = t(member.role === 'moderator' ? 'nodeMod.demote' : 'nodeMod.promote')
        if (window.confirm(label + ' @' + member.username + '?')) action.mutate({ path: '/moderators/' + member.id, method: member.role === 'moderator' ? 'DELETE' : 'PUT' })
      }}>{t(member.role === 'moderator' ? 'nodeMod.demote' : 'nodeMod.promote')}</Button>}
    </div>)}
    {members.data?.pages[0].members.length === 0 && <p>{t('nodeMod.empty')}</p>}
    {members.hasNextPage && <Button disabled={members.isFetchingNextPage} onClick={() => void members.fetchNextPage()}>{t('nodes.loadMore')}</Button>}
    <section className={styles.box}><h3>{t('nodeMod.joinRequests')}</h3><QueryFeedback query={joins} />
      {joins.data?.requests.map(item => <div className={styles.row} key={item.id}>
        <Link to={paths.user(item.username)}>@{item.username}</Link><span>{item.reason}</span>
        {[true, false].map(approve => <Button key={String(approve)} size="sm" disabled={action.isPending}
          onClick={() => action.mutate({ method: 'POST', path: '/join-requests/' + item.id, json: { approve } })}>{t(approve ? 'nodeMod.approve' : 'nodeMod.decline')}</Button>)}
      </div>)}{joins.data?.requests.length === 0 && <p>{t('nodeMod.empty')}</p>}</section>
  </>
}

interface Invite { id: number; code: string; inviter: string; use_count: number; max_uses: number | null; expires_at: string | null }
interface PersonalInvite { code: string; url: string }
export function PersonalInviteLink({ slug }: { slug: string }) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const action = useNodeAction(slug)
  const [days, setDays] = useState(7)
  const [limit, setLimit] = useState(0)
  const [review, setReview] = useState(false)
  const [copy, setCopy] = useState(false)
  const mineKey = [...managementKey(slug), 'invite', 'mine']
  const mine = useQuery({ queryKey: mineKey, queryFn: () => apiRequest<{ invite: PersonalInvite | null }>({ path: nodeBase(slug) + '/invites/mine' }) })
  const invite = mine.data?.invite
  const link = invite ? new URL(invite.url, SITE_ORIGIN).href : ''
  return <form className={styles.form} onSubmit={event => {
    event.preventDefault()
    if (invite && !window.confirm(t('nodeMod.replaceInvite'))) return
    setCopy(false)
    action.mutate({ method: 'POST', path: '/invites', json: { expires_in: days * 86400, max_uses: limit, requires_review: review, replace: invite?.code || '' } },
      { onSuccess: (response) => client.setQueryData(mineKey, response) })
  }}><fieldset disabled={action.isPending || !mine.data}>
    {link && <div className={styles.controls}><input readOnly aria-label={t('nodeMod.invites')} value={link} />
      <Button onClick={async () => { await window.nodeloc.shell.copyText(link); setCopy(true) }}>{t(copy ? 'nodeMod.copied' : 'nodeMod.copy')}</Button></div>}
    <label>{t('nodeMod.expires')}<select value={days} onChange={e => setDays(Number(e.target.value))}>
      {[1,7,30,0].map(d => <option key={d} value={d}>{d ? t('nodeMod.days', { count: d }) : t('nodeMod.unlimited')}</option>)}</select></label>
    <label>{t('nodeMod.maxUses')}<input type="number" min={0} max={1000} value={limit} onChange={e => setLimit(Number(e.target.value))} /></label>
    <label className={styles.checked}><input type="checkbox" checked={review} onChange={e => setReview(e.target.checked)} />{t('nodeMod.requiresReview')}</label>
    <Button variant="primary" type="submit">{t('nodeMod.generate')}</Button>
  </fieldset><QueryFeedback query={mine}/><ActionFeedback error={action.error}/></form>
}

export function InvitesPanel({ slug }: { slug: string }) {
  const { t } = useTranslation()
  const action = useNodeAction(slug)
  const list = useInfiniteQuery({
    queryKey: [...managementKey(slug), 'invites'], initialPageParam: 0,
    queryFn: ({ pageParam }) => apiRequest<{ invites: Invite[]; next_before: number | null }>({ path: nodeBase(slug) + '/invites', query: { before: pageParam || undefined } }),
    getNextPageParam: page => page.next_before ?? undefined
  })
  return <><PersonalInviteLink slug={slug}/><ActionFeedback error={action.error}/>
    <section className={styles.box}><h3>{t('nodeMod.invites')}</h3><QueryFeedback query={list} />
      {list.data?.pages.flatMap(page => page.invites).map(row => <div className={styles.row} key={row.id}>
        <b>{row.code}</b><span>@{row.inviter}</span><small>{row.use_count} / {row.max_uses ?? '∞'}</small>
        <Button size="sm" disabled={action.isPending} onClick={() => { if (window.confirm(t('nodeMod.revokeConfirm'))) action.mutate({ method: 'DELETE', path: '/invites/' + row.id }) }}>{t('nodeMod.revoke')}</Button></div>)}
      {list.data?.pages[0].invites.length === 0 && <p>{t('nodeMod.empty')}</p>}
      {list.hasNextPage && <Button disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>{t('nodes.loadMore')}</Button>}
    </section></>
}

export function LogPanel({ slug }: { slug: string }) {
  const { t, i18n } = useTranslation()
  const action = useNodeAction(slug)
  type Entry = { id: number; actor: string; target?: string; action: string; created_at: string; undoable: boolean; undone_at?: string; details?: { reason?: string } }
  const list = useInfiniteQuery({
    queryKey: [...managementKey(slug), 'log'], initialPageParam: 0,
    queryFn: ({ pageParam }) => apiRequest<{ logs: Entry[]; next_before?: number }>({ path: nodeBase(slug) + '/mod-log', query: { before: pageParam || undefined } }),
    getNextPageParam: page => page.next_before
  })
  return <><QueryFeedback query={list}/><ActionFeedback error={action.error}/>
    {list.data?.pages.flatMap(page => page.logs).map(entry => <div className={styles.row} key={entry.id}>
      <span><b>{entry.action}</b> · @{entry.actor} {entry.target && '→ @' + entry.target} {entry.details?.reason}</span>
      <small>{new Date(entry.created_at).toLocaleString(i18n.language)}</small>
      {entry.undoable && !entry.undone_at && <Button size="sm" disabled={action.isPending} onClick={() => {
        if (window.confirm(t('nodeMod.undoConfirm'))) action.mutate({ method: 'POST', path: '/mod-log/' + entry.id + '/undo' })
      }}>{t('nodeMod.undo')}</Button>}
    </div>)}
    {list.data?.pages[0].logs.length === 0 && <p>{t('nodeMod.empty')}</p>}
    {list.hasNextPage && <Button disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>{t('nodes.loadMore')}</Button>}
  </>
}

export function StatsPanel({ slug }: { slug: string }) {
  const { t } = useTranslation()
  const stats = useQuery({
    queryKey: [...managementKey(slug), 'stats'],
    queryFn: () => apiRequest<{ week: Record<string,number>; daily: { day: string; topics: number; posts: number; members: number }[] }>({ path: nodeBase(slug) + '/stats' })
  })
  if (!stats.data) return <QueryFeedback query={stats}/>
  return <><section className={styles.box}><h3>{t('nodeMod.week')}</h3>
    {Object.entries(stats.data.week).map(([metric,value]) => <div className={styles.row} key={metric}><span>{t('nodeMod.metric.' + metric)}</span><b>{value}</b></div>)}</section>
    <table className={styles.metrics}><thead><tr>{['day','topics','posts','new_members'].map(k => <th key={k}>{t('nodeMod.metric.' + k)}</th>)}</tr></thead>
    <tbody>{stats.data.daily.map(row => <tr key={row.day}><td>{row.day}</td><td>{row.topics}</td><td>{row.posts}</td><td>{row.members}</td></tr>)}</tbody></table></>
}
