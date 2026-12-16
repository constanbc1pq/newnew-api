import { describe, expect, it } from 'vitest'

import { fixed, quote, ceilRatio } from '../lib/actions'

describe('Customer receipts', () => {
  it('backs a CNY receipt at the locked retail rate', () => {
    expect(
      quote({ Currency: 'CNY', OriginalAmount: '7000', Exchange: '7' }, 20000)
    ).toEqual({ retail: 1000000000, cost: 500000000, exchange: 7000000 })
  })
  it('rounds backing up and ignores local exchange rates for USD', () => {
    expect(
      quote(
        { Currency: 'USD', OriginalAmount: '0.000003', Exchange: '7' },
        20000
      )
    ).toEqual({ retail: 3, cost: 2, exchange: 1000000 })
  })
  it('rejects ambiguous or unsafe ledger amounts', () => {
    for (const input of ['-1', '1e5', '0.0000001', '1,000', '1000000001']) {
      expect(() => fixed(input)).toThrow()
    }
    expect(() => ceilRatio(1, 10000, 0)).toThrow()
  })
})

it('uses the original currency rate for non-USD receipts', () => {
  expect(
    quote({ Currency: 'EUR', OriginalAmount: '90', Exchange: '0.9' }, 20000)
      .retail
  ).toBe(100000000)
})
