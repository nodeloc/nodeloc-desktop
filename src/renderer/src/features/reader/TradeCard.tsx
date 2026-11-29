import { useRef, useState } from 'react'
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useNavigate, Link } from 'react-router'
import type { ApiRequest } from '@shared/api'
import { apiRequest } from '../../api/client'
import { useErrorMessage } from '../../api/use-error-message'
import { Button } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import { paths } from '../../lib/routes'
import { useAuthState, useRequireSignIn } from '../account/use-session'
import { LoadState } from '../account/AccountPanelParts'
import styles from '../account/DeskAccount.module.css'
import { TradeFields } from '../composer/TradeFields'
import { newTrade, validTrade, type TradeConfig } from '../composer/trade'

interface Offer {
  id: number
  user: string
  quantity: number
  unit_price_cents: number
  note: string
  status: string
}
interface Listing extends TradeConfig {
  id: number
  owner: string
  status: string
  remaining: number
  sold: number
  offers: Offer[]
  fee_percent: number
  pay_types: Record<string, boolean>
  my_orders: number
}
type Action = 'order' | 'offer' | 'withdraw' | 'accept' | 'reject' | 'close' | 'edit'
interface Selection {
  action: Action
  offerId?: number
}

export function TradeCard({ postId, topicId }: { postId: number; topicId: number }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const api = useQueryClient()
  const auth = useAuthState()
  const requireSignIn = useRequireSignIn()
  const describe = useErrorMessage()
  const user = auth.status === 'signedIn' ? auth.username : undefined
  const key = ['topic', topicId, 'trade', postId, user]
  const [selected, select] = useState<Selection | null>(null)
  const [quantity, setQuantity] = useState(1)
  const [unitPrice, setUnitPrice] = useState('')
  const [note, setNote] = useState('')
  const [editor, setEditor] = useState<TradeConfig>(newTrade)
  const operation = useRef({ payload: '', key: '' })
  const query = useQuery({
    queryKey: key,
    queryFn: () => apiRequest<{ trade: Listing }>({ path: '/api/v1/posts/' + postId + '/trade' })
  })
  const item = query.data?.trade
  const mutate = useMutation({
    mutationFn: (request: ApiRequest) => apiRequest<{ order?: { id: number } } | undefined>(request),
    onSuccess: (result) => {
      void api.invalidateQueries({ queryKey: ['topic', topicId] })
      void api.invalidateQueries({ queryKey: ['desk-account', user, 'orders'] })
      select(null)
      if (result?.order?.id) navigate('/trades?order=' + result.order.id)
    }
  })
  if (!item) return <LoadState error={query.error} retry={() => void query.refetch()} />
  const mine = user === item.owner
  const sell = item.kind === 'sell'
  const open = item.status === 'open'
  const canPay = !!(item.pay_types?.alipay || item.pay_types?.usdt)
  const subtotal = item.unit_price_cents * quantity
  const buyerFee = item.seller_pays_fee ? 0 : Math.min(subtotal, Math.ceil((subtotal * item.fee_percent) / 100))
  const name = (action: Action) =>
    t('deskAccount.listingActions.' + action + (action === 'offer' && sell ? 'Bargain' : ''))
  const choose = (action: Action, offerId?: number) => {
    if (!requireSignIn()) return
    mutate.reset()
    setUnitPrice('')
    setQuantity(1)
    setNote('')
    setEditor({
      kind: item.kind,
      unit_price_cents: item.unit_price_cents,
      quantity: item.quantity,
      delivery: item.delivery,
      allow_bargain: item.allow_bargain,
      seller_pays_fee: item.seller_pays_fee
    })
    select({ action, offerId })
  }
  const submit = () => {
    if (!selected || !user || mutate.isPending) return
    const { action, offerId } = selected
    const base = '/api/v1/trades/' + item.id
    const req: ApiRequest = { path: base, method: 'POST', expectedUsername: user, priority: 'user' }
    switch (action) {
      case 'order':
        req.path += '/orders'
        req.json = { quantity }
        break
      case 'offer':
        req.path += '/offers'
        req.json = { quantity, unit_price_cents: Math.round(Number(unitPrice) * 100), note: note.trim() }
        break
      case 'edit':
        req.method = 'PATCH'
        req.json = editor
        break
      case 'close':
        req.path += '/close'
        break
      case 'withdraw':
        req.path = '/api/v1/trade-offers/' + offerId
        req.method = 'DELETE'
        break
      default:
        req.path = '/api/v1/trade-offers/' + offerId + '/' + action
    }
    if (action === 'accept' || action === 'order') {
      const payload = JSON.stringify(req)
      if (operation.current.payload !== payload) operation.current = { payload, key: crypto.randomUUID() }
      req.idempotencyKey = operation.current.key
    }
    mutate.mutate(req, {
      onSuccess: () => {
        operation.current.payload = ''
      }
    })
  }
  const amount = (cents: number) => '¥' + (cents / 100).toFixed(2)
  return (
    <section className={styles.tradeCard}>
      <strong>
        {t(sell ? 'deskAccount.sell' : 'deskAccount.buy')} ·{' '}
        {item.unit_price_cents ? amount(item.unit_price_cents) : t('deskAccount.noBudget')}
      </strong>
      <p>
        {t('deskAccount.remaining', { count: item.remaining })} · {t('deskAccount.feeRate', { rate: item.fee_percent })}
      </p>
      {item.delivery && <p>{item.delivery}</p>}
      <div className={styles.actions}>
        {mine && item.status !== 'closed' && (
          <>
            <Button onClick={() => choose('edit')}>{name('edit')}</Button>
            <Button onClick={() => choose('close')}>{name('close')}</Button>
          </>
        )}
        {!mine && open && sell && (
          <Button
            variant="primary"
            disabled={!canPay}
            title={!canPay ? t('deskAccount.noPay') : undefined}
            onClick={() => choose('order')}
          >
            {name('order')}
          </Button>
        )}
        {!mine && open && (!sell || item.allow_bargain) && (
          <Button onClick={() => choose('offer')}>{name('offer')}</Button>
        )}
        {item.my_orders > 0 && <Link to="/trades">{t('deskAccount.trades')}</Link>}
        {!open && <span>{t('deskAccount.tradeStatus.' + item.status, { defaultValue: item.status })}</span>}
      </div>
      {item.offers.map((offer) => (
        <div className={styles.row} key={offer.id}>
          <Link to={paths.user(offer.user)}>{offer.user}</Link>
          <b>
            {amount(offer.unit_price_cents)} × {offer.quantity}
          </b>
          <span>{offer.note}</span>
          {offer.status === 'pending' && open ? (
            <>
              {mine && (
                <>
                  <Button size="sm" onClick={() => choose('accept', offer.id)}>
                    {name('accept')}
                  </Button>
                  <Button size="sm" onClick={() => choose('reject', offer.id)}>
                    {name('reject')}
                  </Button>
                </>
              )}
              {offer.user === user && (
                <Button size="sm" onClick={() => choose('withdraw', offer.id)}>
                  {name('withdraw')}
                </Button>
              )}
            </>
          ) : (
            <span>{t('deskAccount.tradeStatus.' + offer.status, { defaultValue: offer.status })}</span>
          )}
        </div>
      ))}
      <Dialog
        open={selected !== null}
        title={selected ? name(selected.action) : ''}
        onClose={() => {
          if (!mutate.isPending) select(null)
        }}
      >
        {selected && (
          <form
            className={styles.form}
            onSubmit={(event) => {
              event.preventDefault()
              submit()
            }}
          >
            {selected.action === 'edit' && <TradeFields value={editor} onChange={setEditor} />}
            {(selected.action === 'offer' || selected.action === 'order') && (
              <label>
                {t('deskAccount.quantity')}
                <input
                  type="number"
                  required
                  min="1"
                  max={item.remaining}
                  value={quantity || ''}
                  onChange={(event) => setQuantity(Number(event.target.value))}
                />
              </label>
            )}
            {selected.action === 'offer' && (
              <>
                <label>
                  {t('deskAccount.unitPrice')}
                  <input
                    type="number"
                    min="1"
                    max={sell ? (item.unit_price_cents - 1) / 100 : 100000}
                    step=".01"
                    required
                    value={unitPrice}
                    onChange={(e) => setUnitPrice(e.target.value)}
                  />
                </label>
                <label>
                  {t('deskAccount.memo')}
                  <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
                </label>
              </>
            )}
            {selected.action === 'order' && (
              <p>
                {t('deskAccount.amountHeader')} {amount(subtotal + buyerFee)}
                {buyerFee > 0 && ' · ' + t('deskAccount.buyerFee', { amount: amount(buyerFee) })}
              </p>
            )}
            {mutate.isError && <p role="alert">{describe(mutate.error)}</p>}
            <Button
              variant="primary"
              type="submit"
              disabled={mutate.isPending || (selected.action === 'edit' && !validTrade(editor))}
            >
              {name(selected.action)}
            </Button>
          </form>
        )}
      </Dialog>
    </section>
  )
}
