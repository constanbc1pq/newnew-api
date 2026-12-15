import { describe, expect, it } from 'vitest'

import { buildAction, initialFields } from '../lib/actions'

const edit = { title: 'Enable reseller', action: { Op: 'agency' } }
const valid = {
  ...initialFields(edit),
  UserID: '42',
  Name: 'Example',
  Group: 'vip',
  Models: 'a,b',
  Plan: 'Standard',
}

describe('Reseller onboarding', () => {
  it('does not assume a route or a wholesale template before loading the catalog', () => {
    expect(initialFields(edit)).toMatchObject({ Group: '', Plan: '' })
  })
  it.each<Record<string, string>>([
    { Group: '' },
    { Models: '' },
    { UserID: 'yifan' },
    { Rate: '0' },
    { Rate: '100.01' },
    { Rates: 'c=1' },
    { MaxConcurrent: '501' },
    { RPM: '100001' },
    { LimitedDaily: 'yes', Daily: '0' },
  ])('rejects invalid settings %j before confirmation', (patch) => {
    expect(() =>
      buildAction(edit, { ...valid, ...patch }, 'operation')
    ).toThrow()
  })
  it('preserves fixed-point overrides, optional limits and the selected account ID', () => {
    expect(
      buildAction(
        edit,
        { ...valid, Rates: 'a=0.8255', Daily: '5' },
        'operation'
      )
    ).toMatchObject({
      UserID: 42,
      Models: ['a', 'b'],
      Rates: { a: 8255 },
      Rate: 10000,
      Daily: 5000000,
      Monthly: 0,
    })
  })
})
