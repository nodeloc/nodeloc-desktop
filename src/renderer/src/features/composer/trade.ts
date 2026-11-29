export interface TradeConfig {
  kind: 'sell' | 'buy'
  unit_price_cents: number
  quantity: number
  delivery: string
  allow_bargain: boolean
  seller_pays_fee: boolean
}
export const newTrade: TradeConfig = {
  kind: 'sell',
  unit_price_cents: 0,
  quantity: 1,
  delivery: '',
  allow_bargain: true,
  seller_pays_fee: true
}
export function validTrade(t: TradeConfig): boolean {
  return (
    Number.isInteger(t.unit_price_cents) &&
    (t.unit_price_cents >= 100 || (t.kind === 'buy' && t.unit_price_cents === 0)) &&
    t.unit_price_cents <= 10_000_000 &&
    Number.isInteger(t.quantity) &&
    t.quantity >= 1 &&
    t.quantity <= 10000 &&
    Array.from(t.delivery.trim()).length <= 200
  )
}

export function tradeDraft(t: TradeConfig | null): Record<string, unknown> {
  if (!t) return { kind: 'text' }
  return {
    kind: 'trade',
    trade_kind: t.kind,
    trade_price: t.unit_price_cents / 100,
    trade_budget: t.unit_price_cents / 100,
    trade_quantity: t.quantity,
    trade_want: t.quantity,
    trade_delivery: t.delivery,
    trade_bargain: t.allow_bargain,
    trade_seller_fee: t.seller_pays_fee
  }
}

export function readTradeDraft(draft: Record<string, unknown>): TradeConfig | null {
  if (draft.kind !== 'trade') return null
  const buy = draft.trade_kind === 'buy'
  const checked = (value: unknown) => value === true || value === 'on' || value === '1'
  return {
    kind: buy ? 'buy' : 'sell',
    unit_price_cents: Math.round(Number((buy ? draft.trade_budget : draft.trade_price) || 0) * 100),
    quantity: Number((buy ? draft.trade_want : draft.trade_quantity) || 1),
    delivery: String(draft.trade_delivery ?? ''),
    allow_bargain: checked(draft.trade_bargain),
    seller_pays_fee: draft.trade_seller_fee === undefined || checked(draft.trade_seller_fee)
  }
}
