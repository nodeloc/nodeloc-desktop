import '../src/renderer/src/styles/tokens.css'
import '../src/renderer/src/styles/base.css'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import type { ReactNode } from 'react'
import type { ApiRequest } from '../src/shared/api'
import { AUTH_STATE_KEY, CURRENT_USER_KEY } from '../src/renderer/src/features/account/use-session'
import { SITE_QUERY_KEY } from '../src/renderer/src/api/site'
import { DeskAccountPage } from '../src/renderer/src/features/account/DeskAccountPage'
import { TopicShare } from '../src/renderer/src/features/social/TopicShare'
import { readLottery } from '../src/renderer/src/features/reader/v1-topic'
import { LotteryCard } from '../src/renderer/src/features/reader/LotteryCard'
import { RedEnvelopeBanner } from '../src/renderer/src/features/reader/RedEnvelopeBanner'
import type { Post, RedEnvelope } from '../src/renderer/src/api/types'
import { AnswerAction } from '../src/renderer/src/features/reader/AnswerAction'
import { RemovalNotice } from '../src/renderer/src/features/reader/RemovalNotice'
import { TradeCard } from '../src/renderer/src/features/reader/TradeCard'
import { SITE_ORIGIN } from '../src/shared/site'
import { DraftsPage } from '../src/renderer/src/features/feed/DraftsPage'
import { HistoryPage } from '../src/renderer/src/features/feed/HistoryPage'
import { FeedPage } from '../src/renderer/src/features/feed/FeedPage'
import { SavedFeedPage } from '../src/renderer/src/features/feed/SavedFeedPage'
import { useComposer } from '../src/renderer/src/features/composer/composer-store'
import { useDrafts, selectTopicDraft } from '../src/renderer/src/features/composer/drafts-store'

export async function runDeskFeedTests(): Promise<string[]> {
  const passed: string[] = []
  const check = (name: string, valid: boolean) => {
    if (!valid) throw Error(name)
    passed.push(name)
  }
  const until = async (test: () => boolean) => {
    const end = Date.now() + 2200
    while (!test()) {
      if (Date.now() > end) throw Error('Timed out: ' + test.toString())
      await new Promise((r) => setTimeout(r, 5))
    }
  }
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })
  client.setQueryData(AUTH_STATE_KEY, { status: 'signedIn', username: 'reader' })
  client.setQueryData(SITE_QUERY_KEY, {
    categories: [],
    notification_types: {},
    post_action_types: [],
    trust_levels: {}
  })
  const outer = document.createElement('div')
  document.body.append(outer)
  const root = createRoot(outer)
  const bridge = window.nodeloc
  const calls: ApiRequest[] = []
  const key = 'new_topic:special'
  let copied = ''
  let opened = ''
  let pinned = false
  const order = {
    id: 58,
    topic_id: 99,
    title: 'Mock order',
    buyer: 'reader',
    seller: 'seller',
    quantity: 2,
    amount_cents: 12345,
    status: 'paid',
    actions: ['remind', 'dispute'],
    created_at: '2026-11-01T00:00:00Z'
  }
  let deleted = false
  let paused = false
  const ok = (data: unknown) => ({ ok: true, status: 200, data })
  window.nodeloc = {
    shell: {
      copyText: async (value: string) => {
        copied = value
      }
    },
    browser: {
      open: async (url: string) => {
        opened = url
      }
    },
    auth: { getState: async () => ({ status: 'signedIn', username: 'reader' }) },
    api: {
      request: async (request: ApiRequest) => {
        calls.push(request)
        switch (request.path) {
          case '/api/v1/me':
            return ok({ user: { id: 99, username: 'reader', role: 'member' } })
          case '/api/v1/promo/pricing':
            return ok({
              pricing: { topup_min_cents: 100, topup_max_cents: 20000, topup_points_per_yuan: 10 },
              pay_types: { alipay: true }
            })
          case '/api/v1/points':
            return ok({
              balance: 12,
              transfer: { min: 1, max: 1000, fee_percent: 1, opens_at: null },
              earn_ways: [{ kind: 'checkin', label: 'Daily check-in', amount: 3 }]
            })
          case '/api/v1/points/transfers':
            return ok({ balance: 6, amount: 5, fee: 1 })
          case '/api/v1/checkin':
            return ok({ checked_in_today: true, streak: 3, today_points: 2 })
          case '/api/v1/points/leaderboard':
            return ok({ me: { rank: 4 } })
          case '/api/v1/points/summary':
            return ok({
              month: request.query?.month || '2026-11',
              income: 18,
              expense: 6,
              week_income: 4,
              kinds: [{ kind: 'task_reward', income: 18, expense: 0 }, { kind: 'transfer', income: 0, expense: 6 }],
              active_months: ['2026-11', '2026-10']
            })
          case '/api/v1/points/history':
            return ok({
              entries: [
                {
                  id: 4,
                  no: 'NL-0004',
                  balance_after: 12,
                  kind: 'task_reward',
                  amount: 3,
                  memo: 'Points for native topic',
                  ref: { url: '/t/15', label: 'Topic' },
                  created_at: '2026-11-01T02:00:00Z'
                }
              ]
            })
          case '/api/v1/me/reputation':
            return ok({ reputation: 15, tier: 0, tier_name: 'Bronze', progress: 0.25, needed: 45, week: 10, pending: 2,
              tiers: [{ level: 0, name: 'Bronze', threshold: 0 }, { level: 1, name: 'Silver', threshold: 60 }],
              next: { level: 1, name: 'Silver', threshold: 60 }, sources: [{ source: 'like', total: 15 }] })
          case '/api/v1/tiers':
            return ok({ reputation_rules: { like_points: 2, like_pair_daily: 6, like_daily_cap: 40, accept_answerer: 20,
              accept_asker: 2, featured: 50, task_weekly_cap: 10, voter_min_days: 7, onboarding_wait_days: 3 } })
          case '/api/v1/me/tasks':
            return ok({ tasks: [{ key: 'browse', title: 'Read a new topic', period: 'daily', progress: 2,
              target: 3, energy: 5, reputation: 0, done: false }], week_cap: 10, week_reputation: 0, reputation_eligible: false })
          case '/api/v1/me/reputation/ledger':
            return request.query?.before
              ? ok({ items: [{ id: 11, source: 'accept', title: 'Earlier answer', amount: 5, created_at: '2026-10-31T02:00:00Z' }] })
              : ok({ items: [{ id: 12, source: 'like', title: 'Recent upvote', status: 'pending', amount: 2,
                created_at: '2026-11-01T02:00:00Z' }], next: 'older' })
          case '/api/v1/achievements':
            return ok({
              achievements: [
                { key: 'first', name: 'First post', unlocked: true, pinned, description: 'Wrote one post' },
                { key: 'second', name: 'Second post', unlocked: false, pinned: false, description: 'Write another' }
              ],
              total: 2,
              unlocked_count: 1,
              showcase: pinned ? ['first'] : [],
              max_showcase: 3
            })
          case '/api/v1/achievements/first/pin':
            pinned = request.method === 'PUT'
            return ok({})
          case '/api/v1/topics/99/repost-options':
            return ok({
              title: 'Original topic',
              title_min: 2,
              title_max: 80,
              nodes: [
                { slug: 'tech', name: 'Technology' },
                { slug: 'closed', name: 'Closed', reason: 'read_only' }
              ],
              origin: { id: 99, state: 'ok', title: 'Original topic', score: 6 }
            })
          case '/api/v1/topics/99/reposts':
            return ok({ topic: { id: 100 }, held: false })
          case '/api/v1/me/permissions':
            return ok({ permissions: [], limits: {} })
          case '/api/v1/posts/701/lottery':
            return ok({
              lottery: {
                id: 9,
                status: 'open',
                title: 'Desk draw',
                draw_at: new Date(Date.now() + 172800000).toISOString(),
                min_tickets: 1,
                max_tickets: 4,
                min_participants: 1,
                max_participants: 40,
                min_trust_level: 0,
                ticket_count: 3,
                participant_count: 2,
                my_tickets: 0,
                participants: [],
                prizes: [
                  { name: 'First', quantity: 1, prize: 'Membership', winners: [{ username: 'reader', tickets: 1 }] }
                ]
              }
            })
          case '/api/v1/lotteries/9/participants':
            return ok({
              participants: [
                { username: 'Less', tickets: 1, joined_at: '2026-01-01' },
                { username: 'More', tickets: 2, joined_at: '2026-02-01' }
              ],
              participant_count: 2,
              ticket_count: 3
            })
          case '/api/v1/lotteries/9/tickets':
            return ok({ tickets: 1 })
          case '/api/v1/lotteries/9':
            return ok({})
          case '/api/v1/posts/18/accepted':
            return ok(null)
          case '/api/v1/appeals':
            return ok({ appeal: { item_id: 9, status: 'pending' } })
          case '/api/v1/posts/27/trade':
            return ok({
              trade: {
                id: 3,
                kind: 'sell',
                owner: 'seller',
                status: 'open',
                quantity: 3,
                remaining: 3,
                unit_price_cents: 500,
                fee_percent: 3,
                pay_types: { alipay: true },
                offers: [],
                my_orders: 0,
                allow_bargain: true,
                seller_pays_fee: false
              }
            })
          case '/api/v1/trades/3/orders':
            return ok({ order: { id: 58 } })
          case '/api/v1/trade-orders':
            return ok({
              orders: [order],
              summary: { tabs: { bought: { all: 1 }, sold: { all: 0 }, disputes: { all: 0 } } }
            })
          case '/api/v1/trade-orders/58/remind':
            return ok(undefined)
          case '/api/v1/trade-orders/58':
            return ok({ order })
          case '/api/v1/invites/me':
            return ok({
              code: 'ABCd42',
              overview: {
                invited: 1,
                effective: 1,
                month_invited: 1,
                earned: 3,
                friends: [
                  {
                    id: 17,
                    username: 'friend',
                    name: 'Friend',
                    stage: 'verified',
                    earned: 3,
                    joined_at: '2026-11-01T00:00:00Z'
                  }
                ],
                rewards: { inviter: 3, welcome: 4, level_name: 'Bronze', level_bonus: 9 }
              }
            })
          case '/api/v1/me/permissions':
            return ok({ permissions: [], limits: {} })
          case '/api/v1/drafts':
            return ok({
              drafts: [
                {
                  key,
                  data: { title: 'Named cloud draft', raw: 'A draft', kind: 'text' },
                  updated_at: '2026-11-29T01:00:00Z'
                }
              ],
              lifetime_days: 90
            })
          case '/api/v1/history':
            return ok({
              items: deleted
                ? []
                : [
                    {
                      id: 41,
                      group: 'today',
                      kind: 'topic',
                      state: 'ok',
                      topic_id: 14,
                      topic_title: 'Topic from history',
                      author: 'neo',
                      viewed_at: '2026-11-29T01:00:00Z',
                      read_post_number: 6
                    }
                  ],
              paused,
              retention_days: 90,
              next_cursor: null
            })
          case '/api/v1/history/41':
            deleted = true
            return ok({ removed: 1, undo: 'undo-history' })
          case '/api/v1/history/restore':
            deleted = false
            return ok({ restored: 1 })
          case '/api/v1/me/settings':
            if (request.method === 'PUT')
              paused = Boolean((request.json as { history_paused?: boolean }).history_paused)
            return ok({ settings: { history_paused: paused } })
          case '/api/v1/saved':
            return ok({ bookmarks: [], total: 0 })
          case '/api/v1/bookmark-folders':
            return ok({ folders: [{ id: 9, name: 'Ideas', count: 1 }], total: 1, unfiled: 0 })
          case '/api/v1/feed/personal':
          case '/api/v1/topics':
            return ok({ topics: [] })
          default:
            throw Error('Unexpected ' + request.path)
        }
      }
    }
  } as unknown as typeof window.nodeloc
  const render = (node: ReactNode) =>
    flushSync(() =>
      root.render(
        <QueryClientProvider client={client}>
          <MemoryRouter>{node}</MemoryRouter>
        </QueryClientProvider>
      )
    )
  const click = (label: string) => {
    const button = Array.from(outer.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === label || b.getAttribute('aria-label') === label
    )
    if (!button) throw Error('Cannot find ' + label)
    button.click()
  }
  try {
    render(<FeedPage />)
    await until(() => calls.some((c) => c.path === '/api/v1/feed/personal'))
    check('Home defaults to the native recommendation feed', !!outer.querySelector('a[href="/feed/latest"]'))
    render(<FeedPage following />)
    await until(() => calls.some((c) => c.path === '/api/v1/topics' && c.query?.joined === 1))
    check(
      'Following uses the joined feed',
      outer.querySelector('a[aria-current="page"]')?.getAttribute('href') === '/following'
    )
    render(<SavedFeedPage icon={null} />)
    await until(() => outer.textContent?.includes('Ideas') === true)
    click('deskFeed.comments')
    await until(() => calls.some((c) => c.path === '/api/v1/saved' && c.query?.kind === 'comment'))
    click('Ideas 1')
    await until(() =>
      calls.some((c) => c.path === '/api/v1/saved' && c.query?.folder === '9' && c.query?.kind === 'comment')
    )
    check('Saved filters keep folder and post kind in the native request', true)
    useDrafts.getState().updateTopic(() => ({ raw: 'default local draft' }))
    useDrafts.getState().updateTopic(() => ({ raw: 'named local draft' }), key)
    render(<DraftsPage />)
    await until(() => outer.textContent?.includes('Named cloud draft') === true)
    const row = Array.from(outer.querySelectorAll('article')).find((a) => a.textContent?.includes('Named cloud draft'))
    row?.querySelector('button')?.click()
    const session = useComposer.getState().session
    check(
      'Continuing a named cloud topic keeps its exact draft key',
      session?.kind === 'topic' && session.options.draftKey === key
    )
    useDrafts.getState().clearTopic(key)
    check(
      'Clearing a resumed draft preserves the device default draft',
      selectTopicDraft(useDrafts.getState())?.raw === 'default local draft' &&
        !selectTopicDraft(useDrafts.getState(), key)
    )
    useComposer.getState().close()
    render(<HistoryPage />)
    await until(() => !!outer.querySelector('a[href="/t/14/6"]'))
    check('History restores the last read floor', true)
    click('deskFeed.pauseHistory')
    await until(() => outer.textContent?.includes('deskFeed.resumeHistory') === true)
    check(
      'Pause persists history_paused via v1 settings',
      calls.some((c) => c.path === '/api/v1/me/settings' && JSON.stringify(c.json) === '{"history_paused":true}')
    )
    click('common.delete')
    await until(
      () => !outer.querySelector('a[href="/t/14/6"]') && outer.textContent?.includes('deskFeed.undo') === true
    )
    click('deskFeed.undo')
    await until(() => !!outer.querySelector('a[href="/t/14/6"]'))
    check(
      'A removed history entry restores via the backend undo token',
      calls.some((c) => c.path === '/api/v1/history/restore' && JSON.stringify(c.json) === '{"undo":"undo-history"}')
    )
    render(<DeskAccountPage screen="energy" />)
    await until(() => !!outer.querySelector('[data-entry="4"] button'))
    const energyRow = outer.querySelector<HTMLButtonElement>('[data-entry="4"] button')!
    check('Energy groups transactions by day with collapsible details', energyRow.getAttribute('aria-expanded') === 'false' &&
      !!energyRow.closest('section')?.querySelector('h2'))
    energyRow.click()
    await until(() => !!outer.querySelector('a[href="/t/15"]'))
    check('An expanded energy transaction shows the reference, balance and transaction number', energyRow.getAttribute('aria-expanded') === 'true' &&
      !!outer.textContent?.includes('NL-0004') && !!outer.querySelector('a[href="/rank"]'))
    click('deskAccount.transfer')
    await until(() => !!document.querySelector('[role=dialog] input[type=number]'))
    const transferInputs = document.querySelectorAll<HTMLInputElement>('[role=dialog] input')
    const fill = (el: HTMLInputElement, value: string) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value)
      el.dispatchEvent(new Event('input', { bubbles: true }))
    }
    fill(transferInputs[0], 'friend')
    fill(transferInputs[1], '5')
    await until(() => !document.querySelector<HTMLButtonElement>('[role=dialog] button[type=submit]')!.disabled)
    document.querySelector<HTMLButtonElement>('[role=dialog] button[type=submit]')!.click()
    await until(() => calls.some((c) => c.path === '/api/v1/points/transfers'))
    check(
      'Energy transfer submits integer energy with a stable idempotency key',
      calls.some(
        (c) =>
          c.path === '/api/v1/points/transfers' &&
          c.method === 'POST' &&
          c.expectedUsername === 'reader' &&
          !!c.idempotencyKey &&
          JSON.stringify(c.json) === '{"to":"friend","amount":5,"memo":""}'
      )
    )
    await until(() => !document.querySelector('[role=dialog]'))
    click('deskAccount.income')
    const month = outer.querySelector('select')!
    month.value = '2026-10'
    month.dispatchEvent(new Event('change', { bubbles: true }))
    await until(() =>
      calls.some(
        (c) => c.path === '/api/v1/points/history' && c.query?.direction === 'in' && c.query?.month === '2026-10'
      )
    )
    click('energyPage.groups.reward')
    await until(() => calls.some(c => c.path === '/api/v1/points/history' &&
      c.query?.direction === 'in' && c.query?.month === '2026-10' && c.query?.group === 'reward'))
    check('Energy combines month, direction and type filters and collapses the previous detail', !outer.querySelector('a[href="/t/15"]'))
    render(<DeskAccountPage screen="achievements" />)
    await until(() => outer.textContent?.includes('Second post') === true)
    await until(() => !!outer.querySelector('button[data-tier="1"]'))
    outer.querySelector<HTMLButtonElement>('button[data-tier="1"]')!.click()
    await until(() => !!outer.querySelector('section[data-tier="1"]'))
    click('reputationHero.back')
    await until(() => !!outer.querySelector('section[data-tier="0"]'))
    check('Tier previews return to the signed-in account’s current rank', !!outer.querySelector('button[data-tier="0"][aria-pressed="true"]'))
    check('Task rings expose actual progress', !!outer.querySelector('[role="progressbar"][aria-valuenow="2"][aria-valuemax="3"]'))
    await until(() => !!outer.querySelector('#rules'))
    outer.querySelector<HTMLElement>('#rules summary')!.click()
    check('Scoring rules expand beside the real source breakdown', outer.querySelector<HTMLDetailsElement>('#rules')!.open)
    await until(() => !!outer.querySelector('[data-pending="true"]'))
    click('reputation.ledger')
    await until(() => !!document.querySelector('[role="dialog"] [data-pending="true"]'))
    const moreLedger = [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find(b => b.textContent === 'nodes.loadMore')!
    moreLedger.click()
    await until(() => !!document.querySelector('[role="dialog"]')?.textContent?.includes('Earlier answer'))
    check('Reputation details paginate only inside the dialog', !outer.textContent?.includes('Earlier answer'))
    document.querySelector<HTMLButtonElement>('[role="dialog"] [data-dialog-close]')!.click()
    await until(() => !document.querySelector('[role="dialog"]'))
    const badge = outer.querySelector('article')!
    check(
      'Achievements lay out native badges in a multi-column desk grid',
      getComputedStyle(badge.parentElement!).display === 'grid' &&
        getComputedStyle(badge.parentElement!).gridTemplateColumns.split(' ').length > 1
    )
    click('deskAccount.earned')
    await until(() => !outer.textContent?.includes('Second post'))
    click('deskAccount.pin')
    await until(() => !!outer.querySelector('button[aria-label="deskAccount.unpin"]'))
    check('Achievements filter unlocked badges and update the showcase through v1', pinned)
    click('First post')
    await until(() => !!document.querySelector('[role="dialog"]'))
    check('The earned medal opens its detail including showcase removal', !![...document.querySelectorAll('[role="dialog"] button')].find(b => b.textContent === 'deskAccount.unpin'))
    document.querySelector<HTMLButtonElement>('[role="dialog"] button')!.click()
    await until(() => !document.querySelector('[role="dialog"]'))
    render(<DeskAccountPage screen="trades" />)
    await until(() => outer.textContent?.includes('Mock order') === true)
    const sales = Array.from(outer.querySelectorAll('button')).find((b) =>
      b.textContent?.startsWith('deskAccount.sold')
    )!
    sales.click()
    const status = outer.querySelector('select')!
    status.value = 'paid'
    status.dispatchEvent(new Event('change', { bubbles: true }))
    await until(
      () =>
        calls.some((c) => c.path === '/api/v1/trade-orders' && c.query?.tab === 'sold' && c.query?.status === 'paid') &&
        outer.textContent?.includes('Mock order') === true
    )
    const tradeHeader = outer.querySelector('[data-table="trade"] [aria-hidden="true"]')!
    check(
      'Trades align items, counterparties, amounts, states and dates in five columns',
      getComputedStyle(tradeHeader).gridTemplateColumns.split(' ').length === 5
    )
    click('Mock order')
    await until(() => !!document.querySelector('[role="dialog"] a[href="/t/99"]'))
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!
    const remind = Array.from(dialog.querySelectorAll('button')).find(
      (button) => button.textContent === 'deskAccount.orderActions.remind'
    )!
    check(
      'Trade detail displays the actions supplied for the current party',
      !!remind && !dialog.textContent?.includes('deskAccount.orderActions.ship')
    )
    remind.click()
    await until(() => !!dialog.querySelector('button[type=submit]'))
    dialog.querySelector<HTMLButtonElement>('button[type=submit]')!.click()
    await until(() => calls.some((c) => c.path === '/api/v1/trade-orders/58/remind'))
    check(
      'Order reminder uses the signed-in account and stays in the native order',
      opened === '' &&
        calls.some(
          (c) => c.path === '/api/v1/trade-orders/58/remind' && c.expectedUsername === 'reader' && c.method === 'POST'
        )
    )
    render(<TradeCard postId={27} topicId={99} />)
    await until(() => outer.textContent?.includes('deskAccount.listingActions.order') === true)
    click('deskAccount.listingActions.order')
    await until(() => !!document.querySelector('[role=dialog] input[type=number]'))
    check(
      'Buyer-paid fees appear in the total before ordering',
      document.querySelector('[role=dialog]')?.textContent?.includes('¥5.15') === true
    )
    document.querySelector<HTMLButtonElement>('[role=dialog] button[type=submit]')!.click()
    await until(() => calls.some((c) => c.path === '/api/v1/trades/3/orders'))
    check(
      'Ordering from a listing confirms quantity and binds the operation to the signed-in account',
      calls.some(
        (c) =>
          c.path === '/api/v1/trades/3/orders' &&
          c.expectedUsername === 'reader' &&
          c.method === 'POST' &&
          !!c.idempotencyKey &&
          JSON.stringify(c.json) === '{"quantity":1}'
      )
    )
    const draw = (await readLottery({ id: 701, user_id: 10, topic_id: 99, username: 'organizer' } as Post))!
    render(<LotteryCard lottery={draw} />)
    click('reader.lottery.people')
    await until(() => !!document.querySelector('[role=dialog] a[href="/u/More"]'))
    const people = document.querySelector<HTMLElement>('[role=dialog]')!
    check(
      'The reader loads all lottery participants separately and sorts by tickets',
      people.querySelector('a')?.getAttribute('href') === '/u/More' &&
        calls.some((c) => c.path === '/api/v1/lotteries/9/participants')
    )
    Array.from(people.querySelectorAll('button'))
      .find((b) => b.textContent === 'reader.lottery.byTime')!
      .click()
    await until(() => people.querySelector('a')?.getAttribute('href') === '/u/Less')
    fill(people.querySelector('input')!, 'More')
    await until(() => people.querySelectorAll('a').length === 1)
    check(
      'Participant search works with entry-time sorting',
      people.querySelector('a')?.getAttribute('href') === '/u/More'
    )
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await until(() => !document.querySelector('[role=dialog]'))
    click('reader.lottery.participate')
    await until(() => calls.some((c) => c.path === '/api/v1/lotteries/9/tickets'))
    check(
      'Lottery entry purchases tickets for the active viewer with an idempotency key',
      calls.some(
        (c) =>
          c.path === '/api/v1/lotteries/9/tickets' &&
          c.expectedUsername === 'reader' &&
          !!c.idempotencyKey &&
          JSON.stringify(c.json) === '{"tickets":1,"random":false}'
      )
    )
    render(<LotteryCard lottery={{ ...draw, status: 'drawn' }} />)
    check(
      'A drawn prize links its winner to the organizer’s native private messages',
      !!outer.querySelector('a[href="/chat/@organizer"]')
    )
    click('reader.lottery.winners')
    await until(() => !!document.querySelector('[role=dialog] a[href="/u/reader"]'))
    check(
      'Winner list associates the named prize with its recipient',
      document.querySelector('[role=dialog]')!.textContent!.includes('First · Membership')
    )
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await until(() => !document.querySelector('[role=dialog]'))
    render(<LotteryCard lottery={{ ...draw, owner: 'reader' }} />)
    click('reader.lottery.manage')
    await until(() => !!document.querySelector('[role=dialog] input:disabled'))
    const rules = document.querySelector<HTMLElement>('[role=dialog]')!
    check(
      'Rules lock prizes after ticket purchases and the organizer cannot enter',
      rules.querySelectorAll('input:disabled').length >= 6 && !outer.textContent?.includes('reader.lottery.participate')
    )
    Array.from(rules.querySelectorAll('button'))
      .find((b) => b.textContent === 'common.save')!
      .click()
    await until(() => calls.some((c) => c.path === '/api/v1/lotteries/9' && c.method === 'PATCH'))
    check(
      'Editing an active lottery preserves exact draw time and updates the three permitted rules',
      calls.some(
        (c) =>
          c.path === '/api/v1/lotteries/9' &&
          JSON.stringify(c.json) === JSON.stringify({ draw_at: draw.draw_at, min_trust_level: 0, max_participants: 40 })
      )
    )
    const memberKey = [...CURRENT_USER_KEY, 'reader']
    const previousUser = client.getQueryData<Record<string, unknown>>(memberKey)!
    check(
      'Regular organizers cannot cancel the draw and refund tickets',
      !outer.textContent?.includes('reader.lottery.closeRefund')
    )
    client.setQueryData(memberKey, { ...previousUser, admin: true })
    await until(() => outer.textContent?.includes('reader.lottery.closeRefund') === true)
    click('reader.lottery.closeRefund')
    await until(
      () => document.querySelector('[role=dialog]')?.textContent?.includes('reader.lottery.closeNote') === true
    )
    const closeDraw = document.querySelector<HTMLElement>('[role=dialog]')!
    check(
      'Cancelling a draw asks the admin to confirm before any refund',
      !calls.some((c) => c.path === '/api/v1/lotteries/9' && c.method === 'DELETE')
    )
    Array.from(closeDraw.querySelectorAll('button'))
      .find((b) => b.textContent === 'reader.lottery.closeRefund')!
      .click()
    await until(() => calls.some((c) => c.path === '/api/v1/lotteries/9' && c.method === 'DELETE'))
    check(
      'The confirmed admin refund uses the server lottery cancellation endpoint',
      calls.some((c) => c.path === '/api/v1/lotteries/9' && c.method === 'DELETE' && c.expectedUsername === 'reader')
    )
    client.setQueryData(memberKey, previousUser)
    const env = {
      topic_id: 99,
      total_points: 30,
      total_count: 3,
      claimed_count: 1,
      remaining_points: 20,
      exhausted: false,
      claims: []
    } as unknown as RedEnvelope
    render(<RedEnvelopeBanner envelope={env} owner="organizer" title="Gift" canReply />)
    click('reader.envelope.reply')
    const replySession = useComposer.getState().session
    check(
      'Claiming a red envelope opens a topic reply without a separate claim request',
      replySession?.kind === 'reply' && replySession.target.topicId === 99
    )
    useComposer.getState().close()
    render(
      <RedEnvelopeBanner
        envelope={{ ...env, claims: [{ username: 'reader', points: 10, post_id: 74, created_at: '' }] }}
        owner="organizer"
        title="Gift"
        canReply
      />
    )
    check(
      'Already-claimed envelopes show the viewer’s receipt in place of another claim',
      outer.textContent?.includes('reader.envelope.received') === true &&
        !outer.textContent?.includes('reader.envelope.reply')
    )
    render(<AnswerAction topicId={99} postId={18} accepted={false} />)
    click('deskAccount.acceptReply')
    await until(() => calls.some((c) => c.path === '/api/v1/posts/18/accepted'))
    check(
      'The best-answer control submits the explicit acceptance state for this reply',
      calls.some(
        (c) =>
          c.path === '/api/v1/posts/18/accepted' &&
          c.expectedUsername === 'reader' &&
          c.method === 'PUT' &&
          JSON.stringify(c.json) === '{"accepted":true}'
      )
    )
    const removal = {
      reason: 'Duplicate',
      by: 'moderator',
      at: '2026-11-28T12:00:00Z',
      reputation_penalty: 20,
      refunded: false,
      strikes_90d: 1,
      appeal_deadline: '2026-12-05T12:00:00Z'
    }
    render(<RemovalNotice data={removal} topicId={99} postId={27} node="tech" />)
    check(
      'Removal displays the given reason and hides appeal for viewers without permission',
      outer.textContent?.includes('Duplicate') === true && !outer.textContent?.includes('deskAccount.appeal')
    )
    render(<RemovalNotice data={{ ...removal, can_appeal: true }} topicId={99} postId={27} node="tech" />)
    click('deskAccount.appeal')
    await until(() => !!outer.querySelector('textarea'))
    const appealText = outer.querySelector('textarea')!
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(appealText, 'Different posts')
    appealText.dispatchEvent(new Event('input', { bubbles: true }))
    await until(() => !!outer.querySelector('button[type=submit]:enabled'))
    outer.querySelector<HTMLButtonElement>('button[type=submit]')!.click()
    await until(() => outer.textContent?.includes('deskAccount.appealed') === true)
    check(
      'An eligible author submits one native appeal for the removed post',
      calls.filter((c) => c.path === '/api/v1/appeals').length === 1 &&
        calls.some(
          (c) =>
            c.path === '/api/v1/appeals' &&
            c.expectedUsername === 'reader' &&
            JSON.stringify(c.json) === '{"post_id":27,"text":"Different posts"}'
        )
    )
    render(<TopicShare id={99} />)
    click('deskFeed.share')
    await until(() => !!document.querySelector('[role=menuitem]'))
    Array.from(document.querySelectorAll<HTMLButtonElement>('[role=menuitem]'))
      .find((b) => b.textContent === 'deskAccount.repost')!
      .click()
    await until(() => !!document.querySelector('[role=dialog] input[name=repost-node]'))
    const repost = document.querySelector<HTMLElement>('[role=dialog]')!
    check(
      'Repost destination picker respects restricted nodes from the server',
      repost.querySelectorAll('input[name=repost-node]:disabled').length === 1 &&
        !!repost.querySelector('button[type=submit]:disabled')
    )
    Array.from(repost.querySelectorAll('button'))
      .find((b) => b.textContent === 'deskAccount.repostTo.profile')!
      .click()
    await until(() => !!repost.querySelector('button[type=submit]:enabled'))
    repost.querySelector<HTMLButtonElement>('button[type=submit]')!.click()
    await until(() => calls.some((c) => c.path === '/api/v1/topics/99/reposts'))
    check(
      'Profile repost submits the canonical topic and signed-in account',
      calls.some(
        (c) =>
          c.path === '/api/v1/topics/99/reposts' &&
          c.method === 'POST' &&
          c.expectedUsername === 'reader' &&
          JSON.stringify(c.json) === '{"to":"profile","node":"","title":"Original topic","comment":""}'
      )
    )
    render(<DeskAccountPage screen="invite" />)
    await until(() => !!outer.querySelector('a[href="/u/friend"]'))
    outer.style.width = '540px'
    const referralLabels = outer.querySelector('[data-table="invite"] [aria-hidden="true"]')!
    check(
      'Invitations wrap their record rows on narrow windows without a horizontal scrollbar',
      getComputedStyle(referralLabels).display === 'none' && outer.scrollWidth <= outer.clientWidth
    )
    outer.style.width = ''
    click('deskAccount.copyLink')
    check(
      'Invites copy the canonical generated link and expose the referred member',
      copied === SITE_ORIGIN + '/i/ABCd42'
    )
    client.setQueryData(AUTH_STATE_KEY, { status: 'signedOut' })
    await until(() => !!outer.textContent?.includes('deskFeed.noAccess'))
    check('Private account screens gate signed-out browsing', !outer.querySelector('a[href="/u/friend"]'))
    return passed
  } finally {
    root.unmount()
    client.clear()
    outer.remove()
    useDrafts.getState().clearTopic()
    window.nodeloc = bridge
  }
}
