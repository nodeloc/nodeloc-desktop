import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { apiRequest, ApiException } from '../../api/client'
import { useErrorMessage } from '../../api/use-error-message'
import { Button } from '../../components/Button'
import { showToast } from '../../components/toast-store'
import { paths } from '../../lib/routes'
import { useCurrentUser } from '../account/use-session'
import { availableDecisions, decisions, specialistPage, type Decision } from './site-review-actions'
import type { SiteReviewItem, SiteReviewPageData } from './site-review-types'
import styles from './SiteReviewDecision.module.css'

interface DecisionProps {
  item: SiteReviewItem
  username: string
  permissions: string[]
  reputationMax: number
  onSaved: () => Promise<unknown>
}

export function SiteReviewDecision(props: DecisionProps): React.JSX.Element {
  const { item, username } = props
  return <ItemDecisions key={[username, item.id, item.status, !!item.payload?.reputation_refunded].join('/')} {...props} />
}

type ConflictChoice = '' | 'extend' | 'replace'
const destructive = new Set<Decision>(['delete_post', 'delete_account', 'delete_silence', 'ban_node', 'domains_reject'])

function ItemDecisions({ item, username, permissions, reputationMax, onSaved }: DecisionProps): React.JSX.Element {
  const { i18n, t } = useTranslation()
  const english = i18n.language.startsWith('en')
  const words = (zh: string, en: string) => english ? en : zh
  const describe = useErrorMessage()
  const account = useCurrentUser()
  const isAdmin = !!account?.admin && account.username === username
  const ownPost = item.target_username?.toLowerCase() === username.toLowerCase()
  const choices = availableDecisions(item, permissions, isAdmin).filter(action =>
    !ownPost || (action !== 'delete_silence' && action !== 'delete_account'))
  const specialist = specialistPage(item, permissions)
  const [decision, setDecision] = useState<Decision>()
  const [note, setNote] = useState('')
  const [days, setDays] = useState(7)
  const [reputation, setReputation] = useState('0')
  const [alsoLift, setAlsoLift] = useState(true)
  const [hosts, setHosts] = useState<string[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [postDeleted, setPostDeleted] = useState(false)
  const [existingPenalty, setExistingPenalty] = useState(false)
  const [conflictChoice, setConflictChoice] = useState<ConflictChoice>('')
  const [uncertain, setUncertain] = useState(false)
  const submitting = useRef(false)
  const base = '/api/v1/admin/review/' + item.id
  const allHosts = item.payload?.domains ?? []
  const liftable = item.same_kind?.filter(entry => entry.can_lift) ?? []
  const rule = item.kind === 'risk_flag' && item.payload?.verdict === 'rule'
  const penaltyDecision = decision === 'delete_post' || decision === 'hide_post' || decision === 'delete_silence' ||
    (decision === 'confirm' && !rule)
  const nodeSanction = decision === 'warn_node' || decision === 'read_only_node' || decision === 'ban_node'
  const duration = decision === 'delete_silence' || decision === 'read_only_node' || decision === 'ban_node'
  const domains = decision?.startsWith('domains_')
  const compound = decision === 'delete_account' || decision === 'delete_silence'
  const needsReason = penaltyDecision || nodeSanction
  const allowNote = needsReason || domains || decision === 'lift' || decision === 'uphold' ||
    decision?.startsWith('risk_') || decision === 'reopen' || decision === 'restore-post'
  const label = (action: Decision) => {
    if (action === 'confirm' && rule) return words('复核无误', 'Confirm finding')
    if (action === 'uphold' && item.kind !== 'content_appeal') return words('维持处罚', 'Uphold penalty')
    return decisions[action][english ? 1 : 0]
  }
  const impact = (action: Decision) => {
    const hint = decisions[action][english ? 3 : 2]
    if (item.kind === 'risk_flag' && item.target_type === 'post') {
      const reviewOnly = item.payload?.mode === 'review' && !rule
      if (action === 'reject') {
        if (reviewOnly) return words('关闭审核，帖子继续显示，作者不计分。', 'Close the review. The post stays visible and the author receives no risk points.')
        if (rule) return words('恢复帖子显示并通知作者。恢复首帖时，整个主题也会恢复显示。', 'Restore the post and notify the author. Restoring a first post restores visibility of the entire topic.')
        return words('恢复帖子显示，并撤销因该帖产生的风控信号及其处置。', 'Restore the post and reverse the risk signal and enforcement it caused.')
      }
      if (action === 'confirm' && rule) return words('帖子继续隐藏，作者不会因此收到风控记分。', 'Keep the post hidden without assigning risk points to its author.')
      if (reviewOnly && (action === 'delete_post' || action === 'hide_post' || action === 'delete_silence')) {
        return hint + ' ' + words('作者会收到垃圾内容的风控记分。', 'This decision records a spam risk signal against the author.')
      }
    }
    return hint
  }
  const open = (action: Decision) => {
    setDecision(action)
    setNote('')
    setDays(7)
    setReputation('0')
    setAlsoLift(true)
    setHosts(allHosts)
    setError('')
    setConflictChoice('')
    setExistingPenalty(false)
    setUncertain(false)
  }
  const canSubmit = !!decision && choices.includes(decision) && !busy && !uncertain &&
    (!needsReason || !!note.trim()) && (!existingPenalty || !!conflictChoice) &&
    (!penaltyDecision || (reputation !== '' && Number.isInteger(Number(reputation)) &&
      Number(reputation) >= 0 && Number(reputation) <= reputationMax))

  async function refresh(): Promise<void> {
    try { await onSaved() } catch (err) { setError(describe(err)) }
  }

  async function recheck(): Promise<void> {
    if (submitting.current) return
    submitting.current = true
    setBusy(true)
    try {
      const fresh = await apiRequest<SiteReviewPageData>({
        path: '/api/v1/admin/review', query: { item: item.id }, expectedUsername: username, priority: 'user'
      })
      const latest = fresh.items.find(row => row.id === item.id)
      if (!latest || latest.status !== item.status || latest.resolution !== item.resolution ||
        latest.payload?.reputation_refunded !== item.payload?.reputation_refunded || postDeleted) setSaved(true)
      await onSaved()
      setDecision(undefined)
      setUncertain(false)
      setError('')
    } catch (err) {
      setError(describe(err))
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  async function submit(): Promise<void> {
    if (submitting.current || saved || !canSubmit || !decision) return
    submitting.current = true
    setBusy(true)
    setError('')
    const request = { expectedUsername: username, priority: 'user' as const }
    const reason = note.trim()
    const resolve = (action: string, extra: Record<string, unknown> = {}) =>
      apiRequest<{ lifted?: number[]; skipped?: number[] } | null>({
        ...request, path: base + '/resolve', method: 'POST', json: { action, ...extra }
      })
    let result: { lifted?: number[]; skipped?: number[] } | null = null
    let checkingTarget = false
    try {
      if (compound) {
        // The site uses two endpoints. Keep the successful first step if the account operation fails.
        if (!postDeleted) {
          // Verify the second action is applicable before committing the content deletion.
          checkingTarget = true
          const { user } = await apiRequest<{ user: { id: number; username: string; role: string; kind: string; deleted: boolean } }>({
            ...request, path: '/api/v1/admin/users/' + item.target_user_id
          })
          if (user.id !== item.target_user_id || user.username.toLowerCase() === username.toLowerCase() || user.kind !== 'user' ||
            user.deleted || user.role === 'admin' || (user.role === 'moderator' && !isAdmin)) {
            setError(words('此账号受保护或已删除，无法执行这项组合操作。', 'This protected or deleted account is ineligible for the combined action.'))
            return
          }
          checkingTarget = false
          await resolve('delete_post', decision === 'delete_silence' ? { note: reason, reputation_penalty: Number(reputation) } : {})
          setPostDeleted(true)
        }
        const userPath = '/api/v1/admin/users/' + item.target_user_id
        if (decision === 'delete_silence') {
          await apiRequest({ ...request, path: userPath + '/penalties', method: 'POST', json: {
            kind: 'silence', reason, days, ...(conflictChoice ? { on_conflict: conflictChoice } : {})
          } })
        } else {
          await apiRequest({ ...request, path: userPath, method: 'DELETE', query: { delete_content: 1 } })
        }
      } else if (decision.startsWith('risk_')) {
        const riskDecision = decision === 'risk_lenient' ? 'lenient' : decision === 'risk_false_positive' ? 'false_positive' : ''
        await apiRequest({ ...request, path: '/api/v1/admin/risk/appeals/' + item.target_id + '/resolve',
          method: 'POST', json: { accept: !!riskDecision, decision: riskDecision, note: reason } })
      } else if (domains) {
        const approve = decision === 'domains_approve' ? allHosts : decision === 'domains_some' ? hosts : []
        await apiRequest({ ...request, path: '/apps/admin/apps/' + (item.payload?.app_id || item.target_id) + '/domains.json',
          method: 'PUT', json: { approve, reject: allHosts.filter(host => !approve.includes(host)), revoke: [], note: reason } })
      } else if (decision === 'reopen' || decision === 'restore-post' || decision === 'refund-reputation') {
        await apiRequest({ ...request, path: base + '/' + decision, method: 'POST', json: { note: reason } })
      } else if (nodeSanction) {
        await resolve(decision, { reason, days: duration ? days : 0 })
      } else {
        const extra: Record<string, unknown> = {}
        if (allowNote) extra.note = reason
        if (penaltyDecision && reputationMax > 0) extra.reputation_penalty = Number(reputation)
        if (decision === 'lift' && alsoLift && liftable.length) extra.also_lift = liftable.map(entry => entry.id)
        result = await resolve(decision, extra)
      }
      setSaved(true)
      const skipped = result?.skipped?.length
      showToast(skipped ? words('已解除处罚，另有 ' + skipped + ' 条未能解除。', 'Penalty lifted. ' + skipped + ' additional penalties could not be lifted.')
        : words('已处理', 'Review saved'), 'success')
      await refresh()
    } catch (err) {
      setError(describe(err))
      if (decision === 'delete_silence' && err instanceof ApiException && err.error.errorType === 'penalty_exists') {
        setExistingPenalty(true)
        setConflictChoice('')
      } else if (!checkingTarget && err instanceof ApiException && ['conflict', 'offline', 'timeout', 'unknown', 'server', 'decode'].includes(err.error.kind)) {
        // A lost response can arrive after the write committed. Recheck before allowing a repeat.
        setUncertain(true)
      }
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  if (saved) return <div className={styles.panel} role="status">{words('已处理', 'Review saved')}
    {error && <><span>{error}</span><Button size="sm" onClick={() => void refresh()}>{t('common.retry')}</Button></>}</div>
  if (!decision) {
    const more = choices.filter(action => action === 'hide_post' || action === 'delete_account' ||
      action === 'risk_false_positive' || (action === 'reject' && item.kind === 'node_report') ||
      (action === 'ignore' && (item.target_type === 'post' || ['node_report', 'link_report', 'penalty_appeal', 'node_restriction_appeal'].includes(item.kind))))
    const actionButton = (action: Decision, index: number) => <Button key={action} size="sm"
      variant={index === 0 && !more.includes(action) ? 'primary' : 'secondary'} className={destructive.has(action) ? styles.danger : undefined}
      onClick={() => open(action)}>{label(action)}</Button>
    const appealLink = specialist && item.kind === 'risk_appeal'
    const showSpecialist = specialist && !appealLink && (item.kind !== 'app_domains' || !choices.includes('domains_approve'))
    return <div className={styles.actions}>
      {showSpecialist && <Link to={specialist}>{words('去处理', 'Open staff tools')}</Link>}
      {choices.filter(action => !more.includes(action)).map(actionButton)}
      {(more.length > 0 || appealLink) && <details className={styles.more}>
        <summary>{words('更多处理方式', 'More actions')}</summary>
        <div className={styles.actions}>{more.map(actionButton)}
          {appealLink && <Link to={specialist}>{words('去申诉页', 'Open appeals')}</Link>}</div>
      </details>}
      {item.status === 'pending' && item.own_action && !choices.length && <p>{words('这项处罚由你作出，请其他审核人员处理申诉。', 'Another reviewer must handle an appeal against your own penalty.')}</p>}
    </div>
  }

  return <section className={styles.panel} aria-label={label(decision)}>
    <h3>{label(decision)}{compound && item.target_username ? ' · @' + item.target_username : ''}</h3>
    <p>{impact(decision)}</p>
    {postDeleted && <p role="status">{words('已删除该项内容。接下来仅处理账号。', 'The content was deleted. Only the account action remains.')}</p>}
    {domains && <ul>{allHosts.map(host => <li key={host}>{decision === 'domains_some' ?
      <label><input type="checkbox" checked={hosts.includes(host)} disabled={busy || uncertain}
        onChange={event => setHosts(event.target.checked ? [...hosts, host] : hosts.filter(x => x !== host))} />{host}</label> : host}</li>)}</ul>}
    {allowNote && <label>{needsReason ? words('处理理由', 'Reason') : words('说明（可选）', 'Note (optional)')}
      <textarea value={note} maxLength={domains ? 1000 : 500} disabled={busy || postDeleted || uncertain}
        onChange={event => setNote(event.target.value)} /></label>}
    {duration && <label>{words('期限', 'Duration')}<select value={days} disabled={busy || uncertain}
      onChange={event => setDays(Number(event.target.value))}>
      {(decision === 'delete_silence' ? [1, 7, 30, 0] : [7, 30, 0]).map(n =>
        <option key={n} value={n}>{n ? words(n + ' 天', n + (n === 1 ? ' day' : ' days')) : words('永久', 'Permanent')}</option>)}
    </select></label>}
    {penaltyDecision && reputationMax > 0 && <label>{words('扣除声望', 'Reputation deduction')}
      <input type="number" min="0" max={reputationMax} step="1" disabled={busy || postDeleted || uncertain} value={reputation}
        onChange={event => setReputation(event.target.value)} /></label>}
    {decision === 'lift' && liftable.length > 0 && <label><input type="checkbox" checked={alsoLift} disabled={busy || uncertain}
      onChange={event => setAlsoLift(event.target.checked)} />
      {words('一并解除另外 ' + liftable.length + ' 条同类处罚', 'Also lift ' + liftable.length + ' other penalties of this type')}</label>}
    {existingPenalty && <label>{words('已有生效的禁言', 'An active silence already exists')}
      <select value={conflictChoice} disabled={busy || uncertain} onChange={event => setConflictChoice(event.target.value as ConflictChoice)}>
        <option value="">{words('请选择', 'Choose an action')}</option>
        <option value="extend">{words('延长现有禁言', 'Extend the current silence')}</option>
        <option value="replace">{words('替换为本次期限', 'Replace with the selected duration')}</option>
      </select></label>}
    {error && <p role="alert">{error}</p>}
    {uncertain && <p role="status">{words('尚未确认提交结果，请重新查看队列记录。', 'The result is unknown. Check the queue record before trying again.')}
      {compound && item.target_user_id && <Link to={paths.adminUser(item.target_user_id)}>{words('查看账号状态', 'Check account status')}</Link>}</p>}
    <div className={styles.actions}>
      <Button size="sm" variant="ghost" disabled={busy} onClick={() => {
        if (postDeleted || uncertain) void recheck()
        else setDecision(undefined)
      }}>{postDeleted || uncertain ? words('重新查看队列', 'Check queue again') : t('common.cancel')}</Button>
      {!uncertain && <Button size="sm" variant="primary" className={destructive.has(decision) ? styles.danger : undefined} disabled={!canSubmit} onClick={() => void submit()}>
        {postDeleted ? (decision === 'delete_silence' ? words('确认禁言', 'Confirm silence') : words('确认删除账号', 'Confirm account deletion'))
          : words('确认' + label(decision), 'Confirm ' + label(decision).toLowerCase())}
      </Button>}
    </div>
  </section>
}
