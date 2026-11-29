import { paths } from '../../lib/routes'
import type { SiteReviewItem } from './site-review-types'

export const decisions = {
  approve: ['通过', 'Approve', '发布待审内容，作者会收到结果。', 'Publish this submission and notify its author.'],
  reject: ['不成立', 'Dismiss report', '把这一项记为不成立。', 'Dismiss this review item.'],
  delete_post: ['删除内容', 'Delete content', '删除帖子并通知作者。删除首帖时，整个主题也会被删除。', 'Delete the post and notify its author. Deleting the first post removes the whole topic.'],
  hide_post: ['隐藏帖子', 'Hide post', '隐藏这条内容并通知作者。', 'Hide the reported content and notify its author.'],
  delete_silence: ['删除并禁言作者', 'Delete and silence author', '先删除内容，再对作者实施全站禁言。禁言期间仍可登录和阅读，发帖、回复及私信将受限。', 'Delete the content, then silence the author site-wide. They can still sign in and read, but cannot post, reply or send messages.'],
  delete_account: ['删除账号及所有帖子', 'Delete account and all posts', '先删除被举报的内容，再永久删除该账号及其全部主题和帖子。账号删除后无法恢复。', 'Delete the reported content, then permanently delete this account and all its topics and posts. Account deletion is irreversible.'],
  confirm: ['成立', 'Uphold finding', '确认系统的判定并保留现有处置。', 'Uphold the automated finding and keep its enforcement in place.'],
  ignore: ['忽略', 'Ignore', '关闭这项审核，保留当前内容和处置状态。', 'Close this item and preserve the current content and enforcement state.'],
  restore: ['恢复内容', 'Restore content', '接受申诉，恢复内容并通知作者。', 'Accept the appeal, restore the content and notify its author.'],
  uphold: ['维持原处理', 'Uphold decision', '维持原处理并通知申诉人。', 'Keep the original decision and notify the appellant.'],
  lift: ['解除处罚', 'Lift penalty', '立即解除所选处罚并通知申诉人。全站处罚同时发送邮件。', 'Immediately lift the selected penalties and notify the appellant. Site-wide penalties also trigger an email.'],
  risk_lenient: ['接受 · 从宽处理', 'Accept with leniency', '撤销全部处置并退回追回的能量。现有信号及其权重保持原样。', 'Reverse all enforcement and return reclaimed energy. Keep signal weights unchanged.'],
  risk_uphold: ['维持处置', 'Uphold enforcement', '维持处置并通知申诉人。这次处置的申诉到此结束。', 'Keep the enforcement and notify the appellant. This closes appeals for this decision.'],
  risk_false_positive: ['接受 · 判为误判', 'Accept as false positive', '撤销全部处置，下调命中信号的系数，并加入白名单 90 天。', 'Reverse all enforcement, reduce the affected signal weights and allowlist the account for 90 days.'],
  flag_link: ['标为不安全', 'Flag as unsafe', '标记这个域名。以后打开该域名的链接时，用户须先在提醒页等待。', 'Flag this domain. Readers opening its links will see a timed warning.'],
  warn_node: ['警告节点主', 'Warn node owner', '节点主将收到站内通知和邮件，节点照常开放。', 'Notify the node owner by email and on-site notification. The node remains open.'],
  read_only_node: ['设为只读', 'Make read-only', '在所选期限内，只有站点管理人员能在节点内发帖、回帖和投票。节点主将收到通知。', 'For the selected period, only site staff can post, reply or vote in this node. The owner will be notified.'],
  ban_node: ['封禁节点', 'Ban node', '在所选期限内，仅站点管理人员能访问节点及其主题。列表、搜索和信息流将隐藏节点。', 'Only site staff can access the node and its topics for the selected period. Remove it from listings, search and feeds.'],
  domains_approve: ['全部批准', 'Approve all hosts', '应用下次请求时即可访问这些主机。作者将收到通知。', 'Allow the app to access these hosts on its next request and notify the author.'],
  domains_some: ['批准一部分', 'Approve selected hosts', '批准勾选的主机，拒绝其余主机，并通知作者。', 'Approve the checked hosts, reject the remaining hosts and notify the author.'],
  domains_reject: ['拒绝', 'Reject hosts', '应用请求这些主机时会失败。作者将收到通知。', 'Deny requests from this app to these hosts and notify the author.'],
  reopen: ['重新打开', 'Reopen', '把这项审核移回待处理。之前的内容和节点处置需单独撤销。', 'Return this item to the pending queue. Previous content and node actions are reversed separately.'],
  'restore-post': ['恢复帖子', 'Restore post', '恢复帖子显示并通知作者，审核项改为不成立。首帖恢复时整个主题一起恢复。', 'Restore visibility, notify the author and dismiss the review item. Restoring the first post restores the whole topic.'],
  'refund-reputation': ['只返还声望', 'Refund reputation', '返还此前扣除的声望并通知作者，保留现有审核结论。', 'Return the deducted reputation and notify the author. Keep the current decision.']
} as const

export type Decision = keyof typeof decisions
const reopenable = new Set(['report', 'pending_post', 'node_report', 'content_appeal'])

export function availableDecisions(item: SiteReviewItem, permissions: string[], isAdmin: boolean): Decision[] {
  if (!permissions.includes('admin.review')) return []
  const actions: Decision[] = []
  if (item.status !== 'pending') {
    if (item.payload?.reputation_penalty && !item.payload.reputation_refunded) actions.push('refund-reputation')
    if (item.target_type === 'post' && (item.post_deleted || item.post_hidden)) actions.push('restore-post')
    if (reopenable.has(item.kind)) actions.push('reopen')
    return actions
  }
  if (item.kind === 'penalty_appeal' || item.kind === 'node_restriction_appeal') {
    return item.own_action ? [] : ['lift', 'uphold', 'ignore']
  }
  if (item.kind === 'risk_appeal' && item.target_id && permissions.includes('admin.appeals')) {
    return ['risk_lenient', 'risk_uphold', 'risk_false_positive']
  }
  if (item.kind === 'content_appeal') return ['restore', 'uphold', 'ignore']
  if (item.target_type === 'post') {
    if (item.kind === 'risk_flag' && item.payload?.verdict === 'rule') actions.push('confirm')
    actions.push(item.kind === 'pending_post' ? 'approve' : 'reject', 'delete_post')
    if (item.target_user_id && permissions.includes('admin.users')) actions.push('delete_silence')
    if (item.kind !== 'pending_post') actions.push('hide_post', 'ignore')
    if (item.target_user_id && isAdmin) actions.push('delete_account')
    return actions
  }
  if (item.kind === 'app_domains' && (item.payload?.app_id || item.target_id) && permissions.includes('admin.app-reviews') && item.payload?.domains?.length) {
    return item.payload.domains.length > 1 ? ['domains_approve', 'domains_some', 'domains_reject'] : ['domains_approve', 'domains_reject']
  }
  if (item.kind === 'link_report') return ['reject', 'flag_link', 'ignore']
  if (item.kind === 'node_report') return ['warn_node', 'read_only_node', 'ban_node', 'reject', 'ignore']
  return item.kind === 'risk_flag' ? ['confirm', 'ignore'] : ['ignore']
}

const specialistPages: Record<string, [string, string]> = {
  registration: ['admin.registrations', '/admin/registrations'],
  risk_flag: ['admin.risk', '/admin/risk'],
  risk_appeal: ['admin.appeals', '/admin/appeals'],
  app_version: ['admin.app-reviews', '/admin/app-reviews'],
  app_report: ['admin.app-reviews', '/admin/app-reviews'],
  app_domains: ['admin.app-reviews', '/admin/app-reviews'],
  ad_report: ['admin.ads', '/admin/ads']
}

export function specialistPage(item: SiteReviewItem, permissions: string[]): string | undefined {
  if (item.status !== 'pending' || item.target_type === 'post') return
  if (item.kind === 'risk_flag' && item.target_user_id && permissions.includes('admin.users')) {
    return paths.adminUser(item.target_user_id) + '#risk'
  }
  const page = specialistPages[item.kind]
  return page && permissions.includes(page[0]) ? page[1] : undefined
}
