import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { apiRequest, isApiErrorKind } from '../../api/client'
import { useErrorMessage } from '../../api/use-error-message'
import { Button } from '../../components/Button'
import { EmptyState } from '../../components/EmptyState'
import { Spinner } from '../../components/Spinner'
import { paths } from '../../lib/routes'
import { ActionFeedback } from './NodeEditors'
import { PostContent } from '../content/PostContent'
import styles from './NodeModPage.module.css'

const tabs = ['pending', 'machine', 'appeals', 'processed'] as const
type Tab = typeof tabs[number]
interface ReviewItem {
  id: number; kind: string; target_type: string; target_id?: number; status: string; own_action: boolean; target_username?: string
  topic_id?: number; post_number?: number; topic_title?: string; post_html?: string
  created_at: string; resolution?: string; reports: Array<{ reporter: string; reason: string; reason_label: string; note?: string }>
  payload?: { text?: string }
}
interface QueuePage { items: ReviewItem[]; counts: Record<string,number>; kind_counts?: Record<string,number>; next_before: number | null }

async function fetchQueue(base: string, tab: Tab, before: number, username: string): Promise<QueuePage> {
  const filters = tab === 'processed' ? ['approved', 'rejected', 'ignored'].map(status => ({ status, kind: undefined }))
    : tab === 'appeals' ? ['content_appeal', 'node_restriction_appeal'].map(kind => ({ status: 'pending', kind }))
    : [{ status: 'pending', kind: tab === 'machine' ? 'pending_post' : undefined }]
  const pages = await Promise.all(filters.map(filter => apiRequest<QueuePage>({
    path: base, query: { ...filter, before: before || undefined, limit: 30 }, expectedUsername: username
  })))
  // Interleave all status/kind streams on the same descending id cursor.
  const all = pages.flatMap(page => page.items).sort((a,b) => b.id - a.id)
  const items = all.slice(0, 30)
  return { ...pages[0], items, next_before: all.length > items.length || pages.some(p => p.next_before) ? items.at(-1)?.id ?? null : null }
}

function actions(item: ReviewItem): string[] {
  if (item.status !== 'pending' || item.own_action) return []
  if (item.kind === 'node_restriction_appeal') return ['lift', 'uphold']
  if (item.kind === 'content_appeal') return ['restore', 'uphold']
  if (item.kind === 'pending_post') return ['approve', 'delete_post']
  if (item.target_type === 'post') return ['reject', 'hide_post', 'delete_post']
  return []
}

function ReviewConfirmation({ id, action, consequence, dangerous, onCancel, onConfirm, disabled }: {
  id: number; action: string; consequence?: string; dangerous?: boolean; onCancel: () => void; onConfirm: () => void; disabled?: boolean
}) {
  const { t } = useTranslation()
  const prompt = t('nodeMod.confirm', { id, action: consequence ?? t('nodeMod.' + action) })
  return <div className={styles.controls} role="group" aria-label={prompt}>
    <span>{prompt}</span>
    <Button size="sm" onClick={onCancel}>{t('common.cancel')}</Button>
    <Button size="sm" variant={dangerous ? 'danger' : 'primary'} disabled={disabled} onClick={onConfirm}>{consequence ?? t('common.confirm')}</Button>
  </div>
}

export function ReviewQueue({ slug, username }: { slug: string; username: string }): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const describe = useErrorMessage()
  const client = useQueryClient()
  const [params, setParams] = useSearchParams()
  const itemId = params.get('item')
  const validItem = itemId === null || (/^[1-9]\d*$/.test(itemId) && Number.isSafeInteger(Number(itemId)))
  const [status, setStatus] = useState<Tab>('pending')
  const [note, setNote] = useState('')
  const [selected, select] = useState<number>()
  const [decision, setDecision] = useState<string>()
  const base = '/api/v1/nodes/' + encodeURIComponent(slug) + '/review'
  const cache = ['node-review', slug, username]
  const list = useInfiniteQuery({
    queryKey: [...cache, itemId === null ? status : 'item', itemId], initialPageParam: 0, enabled: validItem,
    queryFn: ({ pageParam }) => itemId === null ? fetchQueue(base, status, pageParam, username) :
      apiRequest<QueuePage>({ path: base, query: { item: itemId }, expectedUsername: username }),
    getNextPageParam: page => itemId === null ? page.next_before ?? undefined : undefined
  })
  const denied = isApiErrorKind(list.error, 'unauthorized', 'forbidden', 'notFound')
  const rows = denied ? [] : list.data?.pages.flatMap(page => page.items) ?? []
  const items = itemId === null ? rows : rows.filter(row => String(row.id) === itemId)
  const current = items.find(item => item.id === selected) ?? items[0]
  const resolve = useMutation({
    mutationFn: ({ id, action, reason }: { id: number; action: string; reason: string }) => apiRequest({ method: 'POST', path: base + '/' + id + '/resolve', json: { action, note: reason }, expectedUsername: username }),
    onSuccess: () => client.invalidateQueries({ queryKey: cache })
  })
  const page = denied ? undefined : list.data?.pages[0]
  const totals = page?.counts ?? {}
  const kinds = page?.kind_counts ?? {}
  const counts: Partial<Record<Tab,number>> = page ? {
    pending: totals.pending ?? 0,
    ...(status !== 'processed' ? { machine: kinds.pending_post ?? 0, appeals: (kinds.node_restriction_appeal ?? 0) + (kinds.content_appeal ?? 0) } : {}),
    processed: (totals.approved ?? 0) + (totals.rejected ?? 0) + (totals.ignored ?? 0)
  } : {}
  useEffect(() => {
    setNote('')
    setDecision(undefined)
  }, [current?.id, status])
  useEffect(() => {
    function onKey(event: KeyboardEvent): void {
      if (event.ctrlKey || event.metaKey || event.altKey || event.target instanceof HTMLElement && event.target.closest('input,textarea,select,[contenteditable=true]')) return
      const step = event.key.toLowerCase() === 'j' ? 1 : event.key.toLowerCase() === 'k' ? -1 : 0
      if (!step || !current || resolve.isPending) return
      const next = items[items.findIndex(i => i.id === current.id) + step]
      if (next) { event.preventDefault(); select(next.id) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [items, current, resolve.isPending])
  const openTab = (tab: Tab) => {
    if (itemId !== null) {
      const next = new URLSearchParams(params)
      next.delete('item')
      setParams(next)
    }
    setStatus(tab)
    select(undefined)
    setDecision(undefined)
    resolve.reset()
  }
  return <div className={styles.split}>
    <div className={styles.queue}><nav className={styles.filters}>{tabs.map(key => <button key={key} aria-pressed={itemId === null && key === status} onClick={() => openTab(key)}>{t('nodeMod.' + key)} {counts[key] ?? ''}</button>)}</nav>
      {itemId !== null && <Button size="sm" onClick={() => openTab('pending')}>{t('siteReview.back')}</Button>}
      {validItem && list.isPending && <Spinner />}
      {list.isError && <EmptyState title={describe(list.error)} action={<Button onClick={() => void list.refetch()}>{t('common.retry')}</Button>} />}
      {(!validItem || (list.isSuccess && items.length === 0)) && <EmptyState title={t(itemId === null ? 'nodeMod.noReview' : 'siteReview.missing')} />}
      {items.map(item => <button key={item.id} className={styles.caseRow} aria-pressed={current?.id === item.id} onClick={() => { select(item.id); resolve.reset() }}>
        <b>{item.target_username ? '@' + item.target_username : '#' + item.id}</b><span>{item.topic_title || item.reports[0]?.reason_label || item.payload?.text}</span>
        <small>{new Date(item.created_at).toLocaleDateString(i18n.language)}</small></button>)}
      {!denied && list.hasNextPage && <Button onClick={() => void list.fetchNextPage()} disabled={list.isFetchingNextPage}>{t('nodes.loadMore')}</Button>}
    </div>
    {current && <article className={styles.caseDetail}><div className={styles.content}>
      <p>{current.target_username && <Link to={paths.user(current.target_username)}>@{current.target_username}</Link>} · {new Date(current.created_at).toLocaleString(i18n.language)}</p>
      <h2>{current.topic_id ? <Link to={paths.topic(current.topic_id, current.post_number)}>{current.topic_title || '#' + current.topic_id}</Link> : current.topic_title || '#' + current.id}</h2>
      {current.post_html && <PostContent html={current.post_html} size="body" />}
      {current.payload?.text && <p>{current.payload.text}</p>}
      {current.reports.length > 0 && <section className={styles.box}><h3>{t('nodeMod.reports')} · {current.reports.length}</h3>
        {current.reports.map((report,index) => <div key={index} className={styles.row}><b>{report.reason_label || report.reason}</b><span>@{report.reporter} {report.note}</span></div>)}</section>}
      {actions(current).length > 0 && <label className={styles.reason}>{t('nodeMod.moderationReason')}<textarea value={note} maxLength={500} onChange={event => setNote(event.target.value)} /></label>}
      {current.resolution && <p>{t('nodeMod.' + current.resolution, { defaultValue: current.resolution })}</p>}
      {resolve.isError && <p role="alert">{describe(resolve.error)}</p>}
    </div>
    {current.kind === 'report' && current.target_type === 'post' && current.status === 'pending' && current.target_id && (
      <ReportDecision key={current.id} item={current} slug={slug} username={username} reason={note} onSaved={() => client.invalidateQueries({ queryKey: cache })} />
    )}
    <footer className={styles.caseActions}>{decision && actions(current).includes(decision) ?
      <ReviewConfirmation id={current.id} action={decision} dangerous={decision === 'delete_post' || decision === 'hide_post'} consequence={decision === 'delete_post' || decision === 'hide_post' ? t('nodeMod.' + decision) : undefined} onCancel={() => setDecision(undefined)} disabled={resolve.isPending}
        onConfirm={() => { resolve.mutate({ id: current.id, action: decision, reason: note.trim() }); setDecision(undefined) }} />
      : <><Button size="sm" variant="ghost" disabled={resolve.isPending || items.length < 2} onClick={() => select(items[(items.findIndex(item => item.id === current.id) + 1) % items.length].id)}>{t('nodeMod.skip')}</Button>
        {!(current.kind === 'report' && current.target_type === 'post' && current.target_id) && actions(current).map(action =>
          <Button key={action} size="sm" disabled={resolve.isPending} onClick={() => setDecision(action)}>{t('nodeMod.' + action)}</Button>)}</>}
    </footer>
    </article>}
  </div>
}

type ReportAction = 'onlyDelete' | 'deleteMute' | 'banNode' | 'dismissReport'
function ReportDecision({ item, slug, username, reason, onSaved }: {
  item: ReviewItem; slug: string; username: string; reason: string; onSaved: () => Promise<void>
}) {
  const { t } = useTranslation()
  const describe = useErrorMessage()
  const path = '/api/v1/posts/' + item.target_id + '/moderate'
  const options = useQuery({ queryKey: ['node-moderation-options', slug, item.target_id, username], queryFn: () =>
    apiRequest<{ scope: 'node' | 'site'; node: string; can_penalize: boolean; max_days: number }>({ path, expectedUsername: username }), retry: false })
  const [choice, choose] = useState<ReportAction>('onlyDelete')
  const [confirming, setConfirming] = useState(false)
  const [days, setDays] = useState(7)
  const penalize = !options.isError && options.data?.scope === 'node' && options.data.node === slug && options.data.can_penalize
  const choices: ReportAction[] = penalize ? ['onlyDelete','deleteMute','banNode','dismissReport'] : ['onlyDelete','dismissReport']
  const combined = choice === 'deleteMute' || choice === 'banNode'
  const effectiveDays = options.data?.max_days ? Math.min(days, options.data.max_days) : days
  const consequence = combined ? t(choice === 'deleteMute' ? 'nodeMod.deleteMuteDays' : 'nodeMod.deleteBanDays', { days: effectiveDays }) : t('nodeMod.' + choice)
  const invalidPenalty = combined && (!penalize || !reason.trim() || !Number.isInteger(effectiveDays) || effectiveDays < 1)
  useEffect(() => {
    if (combined && !penalize) {
      choose('onlyDelete')
      setConfirming(false)
    }
  }, [combined, penalize])
  const apply = useMutation({
    mutationFn: async () => {
      if (combined) {
        if (!penalize) throw new Error(t('nodeMod.noAction'))
        return apiRequest({ path, method: 'POST', expectedUsername: username, json: {
          reason: reason.trim(), post_action: 'delete', user_action: choice === 'deleteMute' ? 'silence' : 'suspend', days: effectiveDays
        } })
      }
      return apiRequest({ path: '/api/v1/nodes/' + encodeURIComponent(slug) + '/review/' + item.id + '/resolve', method: 'POST', expectedUsername: username,
        json: { action: choice === 'dismissReport' ? 'reject' : 'delete_post', note: reason.trim() } })
    },
    onSuccess: onSaved
  })
  return <div className={styles.decision}><h3>{t('nodeMod.pickAction')}</h3>
    {choices.map(value => <label key={value}><input type="radio" name={'review-action-' + item.id} value={value} checked={choice === value} onChange={() => { choose(value); setConfirming(false) }} />{t('nodeMod.' + value)}</label>)}
    {combined && <label>{t('nodeMod.duration')}<input type="number" min={1} max={options.data?.max_days || undefined} value={effectiveDays}
      onChange={event => { setDays(Number(event.target.value)); setConfirming(false) }}/></label>}
    {confirming ? <ReviewConfirmation id={item.id} action={choice} consequence={consequence} dangerous={choice !== 'dismissReport'} disabled={apply.isPending || invalidPenalty}
      onCancel={() => setConfirming(false)} onConfirm={() => { apply.mutate(); setConfirming(false) }} />
      : <Button size="sm" variant={choice === 'dismissReport' ? 'primary' : 'danger'} disabled={apply.isPending || invalidPenalty} onClick={() => setConfirming(true)}>{t('nodeMod.' + choice)}</Button>}
    <ActionFeedback error={apply.error}/>
    {options.isError && <Button size="sm" variant="ghost" title={describe(options.error)} onClick={() => void options.refetch()}>{t('common.retry')}</Button>}
  </div>
}
