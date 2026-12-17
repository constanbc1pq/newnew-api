import type { Agency, Edit } from '../types'
import { fixed, quote, type Fields } from './actions'

export const methods = {
  offline: 'Offline payment',
  wechat: 'WeChat Pay',
  alipay: 'Alipay',
  bank: 'Bank transfer',
  usdt: 'USDT',
  other: 'Other',
}

export function topUpEdit(customer: string, rate: number): Edit {
  return {
    title: 'Customer top-up',
    action: { Op: 'receipt', Customer: customer, Rate: rate },
  }
}

export function preferredCurrency(agency: number) {
  try {
    return localStorage.getItem(`river.topUp.currency.${agency}`) === 'USD'
      ? 'USD'
      : 'CNY'
  } catch {
    return 'CNY'
  }
}

export function rememberCurrency(agency: number, value: string) {
  try {
    localStorage.setItem(`river.topUp.currency.${agency}`, value)
  } catch {
    // Storage may be disabled for this browser session.
  }
}

export function topUpQuote(v: Fields, rate: number, exchange?: number) {
  const cny = v.Currency === 'CNY'
  if (cny && (!exchange || !Number.isSafeInteger(exchange) || exchange <= 0)) {
    return null
  }
  if (!cny && v.Currency !== 'USD') return null
  try {
    const amount = fixed(v.OriginalAmount, cny ? 2 : 6)
    if (!amount || rate < 10000 || rate > 1000000) return null
    return quote({ ...v, Exchange: String((exchange || 0) / 1e6) }, rate)
  } catch {
    return null
  }
}

export function topUpPayload(
  edit: Edit,
  v: Fields,
  id: string,
  a: Agency,
  exchange?: number
) {
  const customer = a.Customers[String(edit.action.Customer)]
  if (
    !customer?.Enabled ||
    customer.Transferred ||
    customer.TransferPending ||
    customer.Rate !== edit.action.Rate
  ) {
    throw new Error('Conflicting operation')
  }
  const q = topUpQuote(v, customer.Rate, exchange)
  if (!q || v.Upload || !Object.hasOwn(methods, v.Method)) {
    throw new Error('Invalid input')
  }
  if (q.cost > a.Available) throw new Error('Insufficient balance')
  return {
    ...edit.action,
    ID: id,
    Method: v.Method,
    Currency: v.Currency,
    OriginalAmount: fixed(v.OriginalAmount),
    Amount: q.retail,
    Exchange: q.exchange,
    Proof: v.Proof || undefined,
  }
}
