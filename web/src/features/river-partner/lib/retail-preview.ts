import {
  BILLING_PRICING_VARS,
  CLAUDE_CACHE_CREATION_1H_MULTIPLIER,
  OPENAI_CACHE_CREATION_12H_MULTIPLIER,
  parseTiersFromExpr,
  splitBillingExprAndRequestRules,
  type ParsedTier,
} from '@/features/pricing/lib/billing-expr'

export type PriceSource = {
  name: string
  unavailable?: boolean
  factor?: number
  expression?: string
  fixedPrice?: number
  prices?: Record<string, number>
}

export type RetailQuote = { exchange: number; rows: PriceSource[] }

export function priceTiers(row: PriceSource): ParsedTier[] {
  if (
    row.factor === undefined ||
    !Number.isFinite(row.factor) ||
    row.factor < 0
  ) {
    return []
  }
  const base = { label: '', conditions: [] }
  if (row.fixedPrice !== undefined) {
    return [{ ...base, billingUnit: 'request', fixedPrice: row.fixedPrice }]
  }
  if (row.prices) return [{ ...base, ...row.prices }]
  const { billingExpr, requestRuleExpr } = splitBillingExprAndRequestRules(
    (row.expression ?? '').replace(/^v1:/, '')
  )
  const tiers = parseTiersFromExpr(billingExpr)
  // The relay excludes a cache lane globally when any tier references it.
  const used = (field: string) =>
    tiers.some((tier) => tier[field] !== undefined)
  return tiers.map((tier) => {
    const result = { ...tier, conditional: !!requestRuleExpr }
    if (tier.billingUnit === 'request') return result
    const input = typeof tier.inputPrice === 'number' ? tier.inputPrice : 0
    const fallback = used('cacheCreatePrice') ? 0 : input
    const short =
      typeof tier.cacheCreatePrice === 'number'
        ? tier.cacheCreatePrice
        : fallback
    return {
      ...result,
      cacheReadPrice:
        tier.cacheReadPrice ?? (used('cacheReadPrice') ? 0 : input),
      cacheCreatePrice: short,
      cacheCreate1hPrice:
        tier.cacheCreate1hPrice ??
        (used('cacheCreate1hPrice')
          ? 0
          : short * CLAUDE_CACHE_CREATION_1H_MULTIPLIER),
      cacheCreate12hPrice:
        tier.cacheCreate12hPrice ??
        (used('cacheCreate12hPrice')
          ? 0
          : short * OPENAI_CACHE_CREATION_12H_MULTIPLIER),
    }
  })
}

export function priceColumns(tiers: ParsedTier[]) {
  return BILLING_PRICING_VARS.filter(
    ({ field, isBase, key }) =>
      field &&
      (isBase ||
        key === 'cr' ||
        key === 'cc' ||
        tiers.some((tier) => tier[field] !== undefined))
  )
}
