import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import type { ApiRequest } from '../src/shared/api'
import { AUTH_STATE_KEY } from '../src/renderer/src/features/account/use-session'
import { SiteReviewDecision } from '../src/renderer/src/features/node-mod/SiteReviewDecision'
import { availableDecisions } from '../src/renderer/src/features/node-mod/site-review-actions'
import type { SiteReviewItem } from '../src/renderer/src/features/node-mod/site-review-types'

export async function verifyDecisions(): Promise<string[]> {
  const original = window.nodeloc
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })
  client.setQueryData(AUTH_STATE_KEY, { status: 'signedOut' })
  const calls: ApiRequest[] = []
  let saved = 0
  let penaltyConflict = true
  window.nodeloc = { ...original, api: { ...original.api, request: async (request: ApiRequest) => {
    calls.push(request)
    if (request.path === '/api/v1/admin/users/4' && !request.method) {
      return { ok: true, status: 200, data: { user: { id: 4, username: 'member', role: 'user', kind: 'user', deleted: false } } }
    }
    if (request.path.endsWith('/penalties') && penaltyConflict) {
      penaltyConflict = false
      return { ok: false, error: { kind: 'conflict', status: 409, errorType: 'penalty_exists' } }
    }
    return { ok: true, status: 204, data: null }
  } } } as typeof original
  const checks: string[] = []
  const grants = ['admin.review', 'admin.users', 'admin.appeals', 'admin.app-reviews']
  const base: SiteReviewItem = { id: 90, kind: 'report', status: 'pending', target_type: 'post', target_id: 3, target_user_id: 4, created_at: '2026-11-01' }
  const check = (name: string, condition: boolean) => { if (!condition) throw Error(name); checks.push(name) }
  const until = async (fn: () => boolean) => {
    for (let i = 0; i < 100; i++) {
      if (fn()) return
      await new Promise(resolve => setTimeout(resolve, 15))
    }
    throw Error('Unexpected decision screen: ' + host.innerText)
  }
  const button = (label: string) => Array.from(host.querySelectorAll('button')).find(b => b.textContent === label)
  const click = async (label: string) => {
    await until(() => !!button(label) && !button(label)!.disabled)
    button(label)!.click()
  }
  const render = (item: SiteReviewItem) => root.render(<QueryClientProvider client={client}><MemoryRouter>
    <SiteReviewDecision item={item} username="reviewer" permissions={grants} reputationMax={20} onSaved={async () => { saved++ }} />
  </MemoryRouter></QueryClientProvider>)
  const body = (request: ApiRequest) => request.json as Record<string, unknown>
  try {
    check('Removing accounts requires an administrator, and silencing requires the user-management grant',
      !availableDecisions(base, grants, false).includes('delete_account') &&
      availableDecisions(base, grants, true).includes('delete_account') &&
      !availableDecisions(base, ['admin.review'], false).includes('delete_silence'))
    check('Reviewers cannot act on an appeal against their own penalty',
      availableDecisions({ ...base, kind: 'penalty_appeal', own_action: true }, grants, true).length === 0)
    const processed = { ...base, status: 'approved', post_deleted: true, payload: { reputation_penalty: 10 } }
    check('Processed items expose only the supported undo actions',
      availableDecisions(processed, grants, false).join(',') === 'refund-reputation,restore-post,reopen' &&
      !availableDecisions({ ...processed, kind: 'link_report' }, grants, false).includes('reopen'))
    render({ ...base, id: 91, kind: 'app_domains', target_type: 'app', payload: { app_id: 55, domains: ['one.example', 'two.example'] } })
    await click('批准一部分')
    await until(() => host.querySelectorAll('[type="checkbox"]').length === 2)
    host.querySelectorAll<HTMLInputElement>('[type="checkbox"]')[1].click()
    await click('确认批准一部分')
    await until(() => saved === 1)
    const domains = calls.at(-1)!
    check('Domain approval sends the selected and rejected hosts to the app-specific endpoint',
      domains.method === 'PUT' && domains.path === '/apps/admin/apps/55/domains.json' &&
      String(body(domains).approve) === 'one.example' && String(body(domains).reject) === 'two.example')
    render({ ...base, id: 92, kind: 'risk_appeal', target_type: 'appeal', target_id: 72 })
    await until(() => !!host.querySelector('summary'))
    host.querySelector('summary')!.click()
    await click('接受 · 判为误判')
    await click('确认接受 · 判为误判')
    await until(() => saved === 2)
    const risk = calls.at(-1)!
    check('A false-positive risk appeal uses the appeal ID and correct review outcome',
      risk.path === '/api/v1/admin/risk/appeals/72/resolve' && body(risk).accept === true && body(risk).decision === 'false_positive')
    render(base)
    await click('删除并禁言作者')
    await until(() => !!host.querySelector('textarea'))
    const reason = host.querySelector('textarea')!
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(reason, '重复广告')
    reason.dispatchEvent(new Event('input', { bubbles: true }))
    await click('确认删除并禁言作者')
    await until(() => host.textContent?.includes('已有生效的禁言') === true)
    check('A second-step penalty conflict preserves the successful deletion', host.innerText.includes('已删除该项内容'))
    const select = host.querySelector('option[value="replace"]')!.closest('select')!
    select.value = 'replace'
    select.dispatchEvent(new Event('change', { bubbles: true }))
    await click('确认禁言')
    await until(() => saved === 3)
    const penalties = calls.filter(c => c.path.endsWith('/penalties'))
    check('Retrying the silence leaves the deletion untouched and sends the selected conflict decision',
      calls.filter(c => c.path === '/api/v1/admin/review/90/resolve').length === 1 &&
      penalties.length === 2 && body(penalties[1]).on_conflict === 'replace' && body(penalties[1]).days === 7)
    check('Every moderation write is tied to the account that displayed the case',
      calls.every(c => c.expectedUsername === 'reviewer'))
    return checks
  } finally {
    root.unmount()
    host.remove()
    client.clear()
    window.nodeloc = original
  }
}
