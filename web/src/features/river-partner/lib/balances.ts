import { formatBillingCurrencyFromUSD } from '@/lib/currency'
import type { Agency, Limits } from '../types'

export function money(n: number) {
  return formatBillingCurrencyFromUSD(n / 1000000, {
    digitsLarge: 6,
    digitsSmall: 6,
    abbreviate: false,
  })
}
export function balances(a: Agency, cid?: string) {
  const lots = (a.Lots ?? []).filter((l) => !cid || l.Customer === cid)
  const holds = Object.values(a.Holds).filter((h) => !cid || h.Customer === cid)
  const reserved = holds.reduce(
    (n, h) => n + h.Parts.reduce((r, p) => r + p.Retail, 0),
    0
  )
  const retail = lots.reduce((n, l) => n + l.Retail, 0)
  const allocated = lots.reduce((n, l) => n + l.Cost, 0)
  const pending = Object.values(a.Orders)
    .filter(
      (o) =>
        o.Kind === 'checkout' &&
        o.Status === 'pending' &&
        (!cid || o.Customer === cid)
    )
    .reduce((n, o) => n + o.Cost, 0)
  return { retail, available: retail - reserved, reserved, allocated, pending }
}
export function limitDefaults(data: Limits) {
  return {
    MaxConcurrent: String(data.MaxConcurrent),
    RPM: String(data.RPM),
    Daily: String(data.Daily / 1e6),
    Monthly: String(data.Monthly / 1e6),
    Models: (data.Models ?? []).join(', '),
  }
}
