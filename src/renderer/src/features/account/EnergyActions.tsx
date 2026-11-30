import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'
import { ArrowRight, Plus } from 'lucide-react'
import { apiRequest } from '../../api/client'
import { useErrorMessage } from '../../api/use-error-message'
import { Dialog } from '../../components/Dialog'
import { Button } from '../../components/Button'
import { showToast } from '../../components/toast-store'
import { OrderPayment, usePaymentOptions } from './OrderPayment'
import styles from './DeskAccount.module.css'
import energy from './EnergyPage.module.css'

export interface TransferTerms {
  min: number
  max: number
  fee_percent: number
  opens_at: string | null
}

export function EnergyActions({
  username,
  balance,
  terms
}: {
  username: string
  balance: number
  terms?: TransferTerms
}) {
  const { t, i18n } = useTranslation()
  const client = useQueryClient()
  const describe = useErrorMessage()
  const location = useLocation()
  const navigate = useNavigate()
  const recipient = location.state?.transferFrom === username && typeof location.state.transferTo === 'string' ? location.state.transferTo : ''
  const [dialog, setDialog] = useState<'topup' | 'transfer' | null>(terms && recipient ? 'transfer' : null)
  const [to, setTo] = useState(recipient)
  useEffect(() => {
    if (!recipient) return
    const { transferFrom: _viewer, transferTo: _recipient, ...state } = location.state
    navigate(location.pathname + location.search + location.hash, { replace: true, state })
  }, [recipient, location, navigate])
  const [amount, setAmount] = useState('')
  const [memo, setMemo] = useState('')
  const [order, setOrder] = useState('')
  const last = useRef({ payload: '', key: '' })
  const pricing = usePaymentOptions()
  const policy = pricing.data?.pricing
  const value = Number(amount)
  const recipientName = to.trim().replace(/^(?:u\/|@)/i, '')
  const fee = Math.ceil((value * (terms?.fee_percent ?? 0)) / 100)
  const refresh = () => {
    void client.invalidateQueries({ queryKey: ['desk-account', username] })
    void client.invalidateQueries({ queryKey: ['points-balance', username] })
  }
  const transfer = useMutation({
    mutationFn: () => {
      const json = { to: recipientName, amount: value, memo: memo.trim() }
      const payload = JSON.stringify(json)
      if (payload !== last.current.payload) last.current = { payload, key: crypto.randomUUID() }
      return apiRequest({
        path: '/api/v1/points/transfers',
        method: 'POST',
        json,
        expectedUsername: username,
        idempotencyKey: last.current.key
      })
    },
    onSuccess: () => {
      last.current = { payload: '', key: '' }
      setDialog(null)
      refresh()
      showToast(t('deskAccount.sent'), 'success')
    }
  })
  const topup = useMutation({
    mutationFn: () =>
      apiRequest<{ order: { order_number: string } }>({
        path: '/api/v1/points/topups',
        method: 'POST',
        expectedUsername: username,
        json: { amount_cents: Math.round(value * 100) }
      }),
    onSuccess: (data) => setOrder(data.order.order_number)
  })
  const busy = transfer.isPending || topup.isPending
  const open = (next: 'topup' | 'transfer') => {
    setTo('')
    setAmount('')
    setMemo('')
    setOrder('')
    transfer.reset()
    topup.reset()
    setDialog(next)
  }
  const locked = terms?.opens_at && new Date(terms.opens_at).getTime() > Date.now()
  const cents = Math.round(value * 100)
  const canTopup =
    !!policy &&
    policy.topup_points_per_yuan > 0 &&
    cents >= policy.topup_min_cents &&
    cents <= policy.topup_max_cents &&
    value > 0 &&
    Math.floor((cents * policy.topup_points_per_yuan) / 100) >= 1
  const canTransfer =
    !!terms &&
    !locked &&
    recipientName.length > 0 && recipientName.toLowerCase() !== username.toLowerCase() &&
    Number.isSafeInteger(value) &&
    value >= terms.min &&
    value <= terms.max &&
    value + fee <= balance
  return (
    <>
      <button className={energy.action} type="button" onClick={() => open('topup')}>
        <Plus size={16} />{t('deskAccount.topup')}
      </button>
      {terms && <button className={energy.action} type="button" onClick={() => open('transfer')}>
        <ArrowRight size={16} />{t('deskAccount.transfer')}
      </button>}
      <Dialog
        open={dialog !== null}
        onClose={() => {
          if (!busy) setDialog(null)
        }}
        title={t(dialog === 'topup' ? 'deskAccount.topup' : 'deskAccount.transfer')}
      >
        {order ? (
          <OrderPayment
            number={order}
            username={username}
            onPaid={() => {
              setDialog(null)
              refresh()
            }}
          />
        ) : (
          <form
            className={styles.form}
            onSubmit={(event) => {
              event.preventDefault()
              if (busy) return
              if (dialog === 'transfer' && canTransfer) transfer.mutate()
              if (dialog === 'topup' && canTopup) topup.mutate()
            }}
          >
            {dialog === 'transfer' && (
              <label>
                {t('deskAccount.recipient')}
                <input value={to} onChange={(event) => setTo(event.target.value)} required disabled={busy} maxLength={42} autoComplete="off" spellCheck={false} />
              </label>
            )}
            <label>
              {t(dialog === 'topup' ? 'deskAccount.rmb' : 'deskAccount.transferAmount')}
              <input
                type="number"
                step={dialog === 'topup' ? '0.01' : '1'}
                min={dialog === 'topup' ? (policy?.topup_min_cents ?? 0) / 100 : terms?.min}
                max={dialog === 'topup' ? (policy?.topup_max_cents ?? 0) / 100 : terms?.max}
                required
                value={amount}
                disabled={busy}
                onChange={(event) => setAmount(event.target.value)}
              />
            </label>
            {dialog === 'transfer' && (
              <>
                {terms && <div className={energy.presets} role="group" aria-label={t('deskAccount.transferAmount')}>
                  {[10, 50, 100].filter(n => n >= terms.min && n <= terms.max).map(n => (
                    <button key={n} type="button" aria-pressed={value === n} disabled={busy} onClick={() => setAmount(String(n))}>{n}</button>
                  ))}
                </div>}
                <label>
                  {t('deskAccount.memo')}
                  <input
                    maxLength={200}
                    value={memo}
                    disabled={busy}
                    onChange={(event) => setMemo(event.target.value)}
                  />
                </label>
                <p>{t('deskAccount.transferTotal', { fee, total: value + fee, balance })}</p>
                {locked && (
                  <span>
                    {t('deskAccount.unlockTransfer', {
                      time: new Date(terms!.opens_at!).toLocaleString(i18n.language)
                    })}
                  </span>
                )}
              </>
            )}
            {dialog === 'topup' && policy && (
              <small>
                {policy.topup_points_per_yuan > 0
                  ? t('deskAccount.exchange', { count: policy.topup_points_per_yuan })
                  : t('deskAccount.topupClosed')}
              </small>
            )}
            {dialog === 'topup' && pricing.isError && (
              <Button onClick={() => void pricing.refetch()}>{t('common.retry')}</Button>
            )}
            {Boolean(transfer.error || topup.error || (pricing.error && dialog === 'topup')) && (
              <p role="alert">{describe(transfer.error || topup.error || pricing.error)}</p>
            )}
            <Button variant="primary" type="submit" disabled={busy || !(dialog === 'topup' ? canTopup : canTransfer)}>
              {t(dialog === 'topup' ? 'deskAccount.createOrder' : 'deskAccount.confirmTransfer')}
            </Button>
          </form>
        )}
      </Dialog>
    </>
  )
}
