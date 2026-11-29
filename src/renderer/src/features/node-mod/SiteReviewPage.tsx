import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query'
import { Shield } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { apiRequest, isApiErrorKind } from '../../api/client'
import { useErrorMessage } from '../../api/use-error-message'
import { Button } from '../../components/Button'
import { EmptyState } from '../../components/EmptyState'
import { Spinner } from '../../components/Spinner'
import { paths } from '../../lib/routes'
import { useSignInDialog } from '../account/sign-in-store'
import { useAccountPermissions, useAuthStateQuery } from '../account/use-session'
import { PostContent } from '../content/PostContent'
import { SiteReviewDecision } from './SiteReviewDecision'
import type { SiteReviewItem, SiteReviewPageData } from './site-review-types'
import styles from './NodeModPage.module.css'

/** Site review and the staff console have different grants. Check before mounting either surface. */
export function StaffAccess({ review = false, children }: {
  review?: boolean
  children: (username: string, permissions: string[]) => ReactNode
}) {
  const { t } = useTranslation()
  const describe = useErrorMessage()
  const auth = useAuthStateQuery()
  const access = useAccountPermissions()
  if (auth.isPending) return <Spinner />
  if (auth.isError) return <EmptyState title={describe(auth.error)} action={<Button onClick={() => void auth.refetch()}>{t('common.retry')}</Button>} />
  if (auth.data.status !== 'signedIn' || !auth.data.username) return <EmptyState icon={<Shield />}
    title={t(review ? 'siteReview.signedOut' : 'siteReview.admin')} action={<Button onClick={() => useSignInDialog.getState().show()}>{t('account.signIn')}</Button>} />
  if (access.isPending) return <Spinner />
  if (access.isError) return <EmptyState title={describe(access.error)} action={<Button onClick={() => void access.refetch()}>{t('common.retry')}</Button>} />
  const grants = access.data.permissions
  const allowed = review ? grants.includes('admin.review') : grants.some(p => p.startsWith('admin.'))
  if (!allowed) return <EmptyState icon={<Shield />} title={t(review ? 'siteReview.denied' : 'siteReview.adminDenied')} />
  return <>{children(auth.data.username, grants)}</>
}

const statuses = ['pending', 'approved', 'rejected', 'ignored']

export function SiteReviewPage() {
  return <StaffAccess review>{(username, permissions) =>
    <SiteQueue key={username} username={username} permissions={permissions} />}</StaffAccess>
}

function SiteQueue({ username, permissions }: { username: string; permissions: string[] }) {
  const { t } = useTranslation()
  const describe = useErrorMessage()
  const client = useQueryClient()
  const [params, setParams] = useSearchParams()
  const [selected, select] = useState<number>()
  const status = statuses.includes(params.get('status') || '') ? params.get('status')! : 'pending'
  const kind = params.get('kind') || undefined
  const item = params.get('item') || undefined
  const validItem = !item || (/^[1-9]\d*$/.test(item) && Number.isSafeInteger(Number(item)))
  const baseKey = ['site-review', username]
  const list = useInfiniteQuery({
    queryKey: [...baseKey, status, kind, item], initialPageParam: 0, enabled: validItem,
    queryFn: ({ pageParam }) => apiRequest<SiteReviewPageData>({
      path: '/api/v1/admin/review', expectedUsername: username,
      query: item ? { item } : { status, kind, before: pageParam || undefined, limit: 30 }
    }),
    getNextPageParam: page => !item && page.next_before ? page.next_before : undefined
  })
  const pages = isApiErrorKind(list.error, 'unauthorized', 'forbidden', 'notFound') ? undefined : list.data?.pages
  const page = pages?.[0]
  const items = pages?.flatMap(chunk => chunk.items) ?? []
  const current = item ? items.find(row => String(row.id) === item) : items.find(row => row.id === selected) ?? items[0]
  const kindName = (value: string) => t('siteReview.kinds.' + value, { defaultValue: value })
  function filter(key: 'kind' | 'status' | 'item', value?: string) {
    const next = new URLSearchParams(params)
    next.delete('item')
    if (value) next.set(key, value)
    else next.delete(key)
    select(undefined)
    setParams(next)
  }
  const kinds = Object.keys(page?.kind_counts ?? {}).filter(k => (page?.kind_counts[k] ?? 0) > 0)
  if (kind && !kinds.includes(kind)) kinds.push(kind)
  return <section className={styles.page}>
    <header className={styles.bar}><Shield /><h1>{t('siteReview.title')}</h1>
      {item && <Button size="sm" onClick={() => filter('item')}>{t('siteReview.back')}</Button>}
    </header>
    <div className={styles.split}>
      <aside className={styles.queue}>
        <nav className={styles.filters} aria-label={t('siteReview.states')}>{statuses.map(s =>
          <button key={s} aria-pressed={!item && s === status} onClick={() => filter('status', s)}>
            {t('siteReview.' + s)} {page?.counts[s] ?? ''}
          </button>)}</nav>
        {kinds.length > 0 && <nav className={styles.filters} aria-label={t('siteReview.types')}>
          <button aria-pressed={!kind} onClick={() => filter('kind')}>{t('siteReview.all')}</button>
          {kinds.map(k => <button key={k} aria-pressed={kind === k} onClick={() => filter('kind', k)}>
            {kindName(k)} {page?.kind_counts[k] ?? ''}</button>)}
        </nav>}
        {validItem && list.isPending && <Spinner />}
        {list.isError && <EmptyState title={describe(list.error)} action={<Button onClick={() => void list.refetch()}>{t('common.retry')}</Button>} />}
        {(!validItem || (list.isSuccess && !current)) && <EmptyState title={t(item ? 'siteReview.missing' : 'nodeMod.noReview')} />}
        {items.map(row => <button key={row.id} className={styles.caseRow} aria-pressed={row.id === current?.id} onClick={() => select(row.id)}>
          <b>{kindName(row.kind)}</b><small>#{row.id}</small>
          <span>{row.topic_title || row.payload?.app_name || row.target_username || row.payload?.reason || row.payload?.text}</span>
        </button>)}
        {list.hasNextPage && <Button disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>{t('nodes.loadMore')}</Button>}
      </aside>
      {current && page && <article className={styles.caseDetail}>
        <div className={styles.content} key={current.id}>
          <CaseEvidence item={current} />
          {current.kind === 'risk_flag' && !current.risk && !!page.risk_failed &&
            <p>{t('siteReview.riskFailed')} <Button size="sm" onClick={() => void list.refetch()}>{t('common.retry')}</Button></p>}
          <SiteReviewDecision key={[username, current.id, current.status, current.resolution].join(':')} item={current}
            username={username} permissions={permissions} reputationMax={page.reputation_penalty_max}
            onSaved={() => client.invalidateQueries({ queryKey: baseKey })} />
        </div>
      </article>}
    </div>
  </section>
}

function CaseEvidence({ item }: { item: SiteReviewItem }) {
  const { t, i18n } = useTranslation()
  const date = (s: string) => new Date(s).toLocaleString(i18n.language)
  const p = item.payload
  const name = (group: string, value: string | number) => t('siteReview.' + group + '.' + value, { defaultValue: String(value) })
  const risk = item.risk
  const context = risk?.context
  const penaltyAppeal = item.kind === 'penalty_appeal' || item.kind === 'node_restriction_appeal'
  const term = (until?: string | null) => until ? date(until) : t('siteReview.permanent')
  const title = item.topic_title || p?.app_name || t('siteReview.kinds.' + item.kind, { defaultValue: item.kind })
  return <>
    <p>#{item.id} · {t('siteReview.' + item.status, { defaultValue: item.status })} · {date(item.created_at)}
      {item.priority && <> · {t('siteReview.priority')}</>}</p>
    <h2>{item.topic_id ? <Link to={paths.topic(item.topic_id, item.post_number ?? undefined)}>{title}</Link> : title}</h2>
    <div className={styles.controls}>
      {item.node_slug && (item.node_slug === '_profile' ? t('siteReview.profile') : <Link to={paths.node(item.node_slug)}>n/{item.node_slug}</Link>)}
      {item.target_username && <Link to={paths.user(item.target_username)}>@{item.target_username}</Link>}
    </div>
    {item.post_html && <PostContent html={item.post_html} size="body" />}
    {(item.post_deleted || item.post_hidden) && <p>{t(item.post_deleted ? 'siteReview.deleted' : 'siteReview.hidden')}</p>}
    {p?.reason_code && <p>{t('siteReview.reasonCode')} · {name('holds', p.reason_code)}</p>}
    {p?.has_links && <p>{t('siteReview.externalLinks')}</p>}
    {(penaltyAppeal || item.kind === 'risk_appeal') && <section className={styles.box}>
      <h3>{t('siteReview.penalty')}</h3>
      {penaltyAppeal && <p>{p?.type && name('penalties', p.type)} · {p?.started_at && date(p.started_at) + ' – '}{term(p?.ends_at)}
        {p?.legacy && <> · {t('siteReview.legacy')}</>}{p?.applied_by && <> · <Link to={paths.user(p.applied_by)}>@{p.applied_by}</Link></>}
        {p?.node_slug && <> · <Link to={paths.node(p.node_slug)}>n/{p.node_slug}</Link></>}</p>}
      {item.kind === 'risk_appeal' && <p>{p?.level != null && name('levels', p.level)}
        {p?.until && <> · {date(p.until)}</>}{!!p?.clawed && <> · {t('siteReview.clawed', { n: p.clawed })}</>}</p>}
      {!!item.same_kind?.length && <><h3>{t('siteReview.similar')}</h3>{item.same_kind.map(other =>
        <p key={other.id}>{name('penalties', other.type)} · {term(other.ends_at)} · @{other.applied_by} {other.reason}
          {!!other.pending_appeal && <> · {t('siteReview.hasAppeal')}</>}{!other.can_lift && <> · {t('siteReview.cannotLift')}</>}</p>)}</>}
    </section>}
    {p?.text && <p>{item.kind.endsWith('_appeal') && <>{t(penaltyAppeal || item.kind === 'risk_appeal' ?
      (p.kind === 'will_improve' ? 'siteReview.improve' : 'siteReview.mistaken') : 'siteReview.appeal')} · </>}{p.text}</p>}
    {p?.reason && <p>{t('siteReview.reason')} · {p.reason}</p>}
    {(p?.removal_kind || p?.removal_reason) && <p>{t('siteReview.removal')} · {p.removal_kind && name('removals', p.removal_kind)} {p.removal_reason}</p>}
    {p?.matched_words?.length ? <p>{t('siteReview.matched')} · {p.matched_words.join('、')}</p> : null}
    {p?.host && <p>{t('siteReview.hosts')} · {p.host}</p>}
    {p?.url && <p>{p.url}</p>}
    {item.kind === 'app_domains' && p && <section className={styles.box}><h3>{t('siteReview.kinds.app_domains')}</h3>
      {p.app_slug && <Link to={paths.app(p.app_slug)}>{p.app_name || p.app_slug}</Link>}
      {!!p.version_number && <p>{t('siteReview.appVersion', { n: p.version_number })}</p>}
      {!!p.domains?.length && <p>{t('siteReview.hosts')} · {p.domains.join('、')}</p>}
      {!!p.allowed_domains?.length && <p>{t('siteReview.allowedHosts')} · {p.allowed_domains.join('、')}</p>}
    </section>}
    {item.author && <details className={styles.box}><summary>{t('siteReview.evidence.author')}</summary>
      <p>{item.author.tier_name}{item.author.created_at && <> · {t('siteReview.evidence.registered', { at: date(item.author.created_at) })}</>}</p>
      <p>{t('siteReview.evidence.authorStats', { posts: item.author.posts, deleted: item.author.deleted_posts, reported: item.author.times_reported })}</p>
    </details>}
    {!!item.reports?.length && <section className={styles.box}><h3>{t('nodeMod.reports')} · {item.reports.length}</h3>
      {item.reports.map((r, index) => <div key={index} className={styles.row}><b>{r.reason_label || r.reason}</b>
        <Link to={paths.user(r.reporter)}>@{r.reporter}</Link>{r.note}</div>)}</section>}
    {item.kind === 'risk_flag' && p?.source === 'ai' && item.target_type === 'post' && <p>
      {t(p.verdict === 'rule' ? 'siteReview.evidence.rule' : 'siteReview.evidence.spam')} · {t(p.mode === 'review' && p.verdict !== 'rule' ? 'siteReview.evidence.reviewed' : 'siteReview.evidence.autoHidden')}
      {!!p.confidence && <> · {t('siteReview.evidence.confidence', { n: p.confidence })}</>}</p>}
    {risk && <section className={styles.box}><h3>{t('siteReview.risk')}</h3>
      {risk.has_flag === false ? <p>{t('siteReview.evidence.noScore')}</p> : <p>
        {risk.score != null && t('siteReview.riskScore', { score: risk.score })}{risk.level != null && <> · {name('levels', risk.level)}</>}
        {risk.target_level != null && risk.level != null && risk.target_level > risk.level &&
          <> · {t('siteReview.evidence.next')} {name('levels', risk.target_level)} {risk.shadow_until && date(risk.shadow_until)}</>}
      </p>}
      {!!risk.posts_to_review && <p>{t('siteReview.evidence.observed', { n: risk.posts_to_review })}</p>}
      {risk.exempt_until && new Date(risk.exempt_until).getTime() > Date.now() && <p>{t('siteReview.evidence.exempt', { until: date(risk.exempt_until) })}</p>}
      {risk.signals?.map((s, i) => <p key={i}>{name('evidence.signals', s.signal)} · {s.weight} · {name('evidence.state', s.state)}
        {s.strong && <> · {t('siteReview.evidence.strong')}</>} · {date(s.at)} {s.reason}</p>)}
      {risk.evidence?.map(e => <div key={e.post_id}><Link to={paths.topic(e.topic_id, e.post_number)}>{e.title || '#' + e.post_id}</Link>
        {(e.hidden || e.deleted) && <> · {t(e.deleted ? 'siteReview.deleted' : 'siteReview.hidden')}</>}
        {e.excerpt && <p>{e.excerpt}</p>}{e.reason && <p>{e.reason}</p>}
        {!!e.confidence && <p>{t('siteReview.evidence.confidence', { n: e.confidence })}</p>}
        {e.source === 'inferred' && <p>{t('siteReview.evidence.inferred')}</p>}</div>)}
      {context && <details><summary>{t('siteReview.evidence.account')}</summary>
        <p>{t('siteReview.evidence.context', { device: context.device_mates, deviceBanned: context.device_mates_suspended,
          ip: context.same_ip, ipBanned: context.same_ip_suspended, penalties: context.penalties, appeals: context.appeals })}</p></details>}
      {(!!risk.actions?.length || !!risk.decisions?.length) && <details><summary>{t('siteReview.history')}</summary>
        {risk.actions?.map((a, i) => <p key={i}>{date(a.at)} · {name('levels', a.level)} {a.until && term(a.until)}
          {a.reverted_at && <> · {t('siteReview.evidence.state.revoked')} {date(a.reverted_at)}</>}</p>)}
        {risk.decisions?.map((d, i) => <p key={i}>{date(d.at)} · {name('outcomes', d.decision)} {d.actor}</p>)}</details>}
    </section>}
    {!!item.history?.length && <section className={styles.box}><h3>{t('siteReview.history')}</h3>
      {item.history.map((e, i) => <p key={i}>{date(e.created_at)} · {t('siteReview.events.' + e.action, { defaultValue: e.action })} {e.note}</p>)}</section>}
    {item.resolution && <p>{t('siteReview.outcome')} · {name('outcomes', item.resolution)}</p>}
    {!!p?.reputation_penalty && <p>{t(p.reputation_refunded ? 'siteReview.refunded' : 'siteReview.deductions', { n: p.reputation_penalty })}</p>}
    {(item.resolved_by || item.resolved_at) && <p>{t('siteReview.resolvedBy')} · {item.resolved_by || t('common.system', { defaultValue: i18n.language.startsWith('en') ? 'System' : '系统' })} {item.resolved_at && date(item.resolved_at)}</p>}
  </>
}
