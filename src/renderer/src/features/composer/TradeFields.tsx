import { useTranslation } from 'react-i18next'
import type { TradeConfig } from './trade'
import styles from '../account/DeskAccount.module.css'

export function TradeFields({ value, onChange }: { value: TradeConfig; onChange: (trade: TradeConfig) => void }) {
  const { t } = useTranslation()
  const set = (patch: Partial<TradeConfig>) => onChange({ ...value, ...patch })
  return (
    <div className={styles.form}>
      <label>
        {t('deskAccount.tradeKind')}
        <select value={value.kind} onChange={(e) => set({ kind: e.target.value as TradeConfig['kind'] })}>
          <option value="sell">{t('deskAccount.sell')}</option>
          <option value="buy">{t('deskAccount.buy')}</option>
        </select>
      </label>
      <label>
        {t(value.kind === 'sell' ? 'deskAccount.unitPrice' : 'deskAccount.budget')}
        <input
          type="number"
          min={value.kind === 'buy' ? 0 : 1}
          max="100000"
          step=".01"
          value={value.unit_price_cents ? value.unit_price_cents / 100 : ''}
          onChange={(e) => set({ unit_price_cents: Math.round(Number(e.target.value) * 100) })}
        />
      </label>
      <label>
        {t('deskAccount.quantity')}
        <input
          type="number"
          min="1"
          max="10000"
          value={value.quantity || ''}
          onChange={(e) => set({ quantity: Number(e.target.value) })}
        />
      </label>
      {value.kind === 'sell' && (
        <>
          <label>
            {t('deskAccount.orderFields.delivery_info')}
            <input maxLength={200} value={value.delivery} onChange={(e) => set({ delivery: e.target.value })} />
          </label>
          <label className={styles.checkbox}>
            <input
              type="checkbox"
              checked={value.allow_bargain}
              onChange={(e) => set({ allow_bargain: e.target.checked })}
            />
            {t('deskAccount.allowBargain')}
          </label>
          <label className={styles.checkbox}>
            <input
              type="checkbox"
              checked={value.seller_pays_fee}
              onChange={(e) => set({ seller_pays_fee: e.target.checked })}
            />
            {t('deskAccount.sellerFee')}
          </label>
        </>
      )}
    </div>
  )
}
