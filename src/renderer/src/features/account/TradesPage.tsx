import { useState } from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { TradeOrderActions } from './TradeOrderActions'
import { apiRequest } from '../../api/client'
import { Avatar } from '../../components/Avatar'
import { Dialog } from '../../components/Dialog'
import { paths } from '../../lib/routes'
import { LoadState, Metrics, More, TableLabels } from './AccountPanelParts'
import styles from './DeskAccount.module.css'
import shell from '../feed/TopicList.module.css'

export interface Order {
  actions?: string[]
  delivery_info?: string
  payment_number?: string
  total_cents?: number
  buyer_fee_cents?: number
  cancel_reason?: string
  dispute?: {
    reason: string
    response: string
    supplement: string
    note: string
    images?: { id: number; url: string }[]
    response_images?: { id: number; url: string }[]
  } | null
  id: number
  topic_id: number
  title: string
  buyer: string
  seller: string
  role: string
  buyer_avatar?: string
  seller_avatar?: string
  quantity: number
  amount_cents: number
  status: string
  created_at: string
}
interface Page {
  orders: Order[]
  next_before: number
  summary?: { tabs: Record<string, Record<string, number>> }
}
export function TradesPage({ username }: { username: string }) {
  const { t, i18n } = useTranslation()
  const [tab, setTab] = useState('bought')
  const [status, setStatus] = useState('')
  const [params, setParams] = useSearchParams()
  const raw = params.get('order') ?? ''
  const orderId = /^[1-9]\d*$/.test(raw) ? Number(raw) : 0
  const orders = useInfiniteQuery({
    queryKey: ['desk-account', username, 'orders', tab, status],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      apiRequest<Page>({
        path: '/api/v1/trade-orders',
        query: { tab, status: status || undefined, before: pageParam || undefined }
      }),
    getNextPageParam: (p) => p.next_before || undefined
  })
  const detail = useQuery({
    queryKey: ['desk-account', username, 'order', orderId],
    enabled: orderId > 0,
    queryFn: () => apiRequest<{ order: Order }>({ path: '/api/v1/trade-orders/' + orderId })
  })
  const options =
    tab === 'disputes'
      ? ['open', 'resolved']
      : ['todo', 'pending_payment', 'paid', 'shipped', 'completed', 'dispute', 'cancelled']
  const rows = orders.data?.pages.flatMap((x) => x.orders) ?? []
  const money = (cents: number) =>
    new Intl.NumberFormat(i18n.language, { style: 'currency', currency: 'CNY' }).format(cents / 100)
  const focus = detail.data?.order
  return (
    <>
      <div className={shell.nav}>
        {['bought', 'sold', 'disputes'].map((k) => (
          <button
            key={k}
            className={shell.tab}
            aria-pressed={k === tab}
            onClick={() => {
              setTab(k)
              setStatus('')
            }}
          >
            {t('deskAccount.' + k)} {orders.data?.pages[0].summary?.tabs[k]?.all ?? ''}
          </button>
        ))}
        <select
          value={status}
          className={shell.select}
          style={{ marginLeft: 'auto' }}
          aria-label={t('deskAccount.status')}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">{t('deskAccount.all')}</option>
          {options.map((k) => (
            <option key={k} value={k}>
              {t('deskAccount.' + k)}
            </option>
          ))}
        </select>
      </div>
      <div className={styles.body}>
        <p className={styles.notice}>{t('deskAccount.commerceNote')}</p>
        {orders.error || orders.isPending ? (
          <LoadState error={orders.error} retry={() => void orders.refetch()} />
        ) : (
          <div className={styles.table} data-table="trade">
            <TableLabels
              labels={[
                t('deskAccount.listing'),
                t('deskAccount.counterparty'),
                t('deskAccount.amountHeader'),
                t('deskAccount.status'),
                t('deskAccount.date')
              ]}
            />
            {rows.length ? (
              rows.map((o) => {
                const peer = o.buyer === username ? o.seller : o.buyer
                return (
                  <div className={styles.row} key={o.id}>
                    <button className={styles.textLink} onClick={() => setParams({ order: String(o.id) })}>
                      {o.title}
                    </button>
                    <Link className={styles.person} to={paths.user(peer)}>
                      <Avatar
                        username={peer}
                        template={o.buyer === username ? o.seller_avatar : o.buyer_avatar}
                        size={24}
                      />
                      {peer}
                    </Link>
                    <b className={styles.num}>{money(o.amount_cents)}</b>
                    <span className={styles.tag}>{t('deskAccount.' + o.status, { defaultValue: o.status })}</span>
                    <time className={styles.note} dateTime={o.created_at}>
                      {new Date(o.created_at).toLocaleDateString(i18n.language)}
                    </time>
                  </div>
                )
              })
            ) : (
              <p className={styles.state}>{t('deskAccount.empty')}</p>
            )}
          </div>
        )}
        <More more={orders.hasNextPage} busy={orders.isFetchingNextPage} load={() => void orders.fetchNextPage()} />
      </div>
      <Dialog open={!!orderId} onClose={() => setParams({})} title={t('deskAccount.orderDetails') + ' #' + orderId}>
        {focus ? (
          <>
            <h3>
              <Link to={paths.topic(focus.topic_id)}>{focus.title}</Link>
            </h3>
            <Metrics
              items={[
                [t('deskAccount.amountHeader'), money(focus.amount_cents)],
                [t('deskAccount.quantity'), focus.quantity],
                [t('deskAccount.status'), t('deskAccount.' + focus.status, { defaultValue: focus.status })]
              ]}
            />
            <div className={styles.row}>
              {t('deskAccount.buyer')} <Link to={paths.user(focus.buyer)}>{focus.buyer}</Link> ·{' '}
              {t('deskAccount.seller')} <Link to={paths.user(focus.seller)}>{focus.seller}</Link>
            </div>
            <TradeOrderActions key={focus.id} order={focus} username={username} />
          </>
        ) : (
          <LoadState error={detail.error} retry={() => void detail.refetch()} />
        )}
      </Dialog>
    </>
  )
}
