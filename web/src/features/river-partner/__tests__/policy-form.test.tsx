import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, it, expect, vi } from 'vitest'

import { api } from '@/lib/api'

import { initialFields } from '../lib/actions'
import { PolicyFields } from '../PolicyFields'
import type { View, Catalog } from '../types'

const view: View = {
  actor: { Role: 'platform', UserID: 1, Agency: 0, Customer: '' },
  gateway: '',
  site: '',
  events: [],
  plans: [
    {
      TemplateID: 'gold',
      Revision: 2,
      Plan: 'Gold',
      Rate: 8000,
      Group: 'vip',
      Models: ['m1'],
      Rates: { m1: 5000 },
      AllowBrand: true,
      AllowPayments: false,
      CustomerLimit: 20,
      Threshold: 0,
      MaxConcurrent: 4,
      Daily: 0,
      Monthly: 0,
      RPM: 0,
      ProcurementInstructions: 'Bank',
    },
  ],
}
const routes = [
  { Group: 'vip', Models: ['m1', 'm2'] },
  { Group: 'second', Models: ['m3'] },
]
function Fixture(props: { routes: Catalog['routes']; op: string }) {
  const [values, set] = useState(() =>
    initialFields({ title: '', action: { Op: props.op } })
  )
  return (
    <PolicyFields
      op={props.op}
      view={view}
      catalog={{ routes: props.routes, stripe: false, tiered: ['m1'] }}
      values={values}
      set={(key, value) => set((v) => ({ ...v, [key]: value }))}
    />
  )
}
function show(op = 'policy', available = routes) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Fixture op={op} routes={available} />
    </QueryClientProvider>
  )
  return userEvent.setup()
}
describe('Policy form', () => {
  it('fills the selected user name and leaves the public contact empty', async () => {
    vi.spyOn(api, 'post').mockResolvedValue({
      data: {
        success: true,
        data: {
          users: [
            {
              id: 2,
              username: 'example',
              name: 'Example partner',
              email: 'test@example.invalid',
            },
          ],
          more: false,
        },
      },
    })
    const user = show('agency')
    await user.click(
      screen.getByRole('combobox', { name: 'Select a platform user' })
    )
    await user.click(
      await screen.findByRole('option', { name: /Example partner/ })
    )
    expect(screen.getByLabelText('Reseller name')).toHaveValue(
      'Example partner'
    )
    expect(screen.getByLabelText(/Contact/)).toHaveValue('')
  })
  it('applies a plan and clears the previous model overrides on channel group change', async () => {
    const user = show()
    await user.selectOptions(screen.getByLabelText('Wholesale plan'), 'gold')
    expect(screen.getByLabelText('Price multiplier')).toHaveValue(0.8)
    expect(screen.getByLabelText('m1 · Price multiplier')).toHaveValue(0.5)
    expect(
      screen.getByRole('switch', { name: 'Custom branding' })
    ).toBeChecked()
    await user.selectOptions(screen.getByLabelText('Channel group'), 'second')
    expect(screen.queryByLabelText('m1 · Price multiplier')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Select all' }))
    expect(screen.getByLabelText('m3 · Price multiplier')).toHaveValue(null)
  })
  it('exposes advanced limits on demand and enables numeric input when a cap is set', async () => {
    const user = show()
    await user.click(screen.getByText(/Advanced limits/))
    const toggle = screen.getByRole('switch', {
      name: 'Customer limit · Unlimited',
    })
    expect(toggle).toBeChecked()
    await user.click(toggle)
    expect(screen.getByLabelText('Customer limit')).toBeEnabled()
  })
  it('explains missing routes and prevents selecting unavailable models', () => {
    show('saveTemplate', [])
    expect(screen.getByRole('alert')).toHaveTextContent('No enabled channels')
    expect(screen.getByRole('button', { name: 'Select all' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Stripe' })).toBeNull()
  })
})
