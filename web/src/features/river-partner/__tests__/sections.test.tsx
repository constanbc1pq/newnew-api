import { fireEvent, render, screen } from '@testing-library/react'
import { it, expect } from 'vitest'

import { ConnectionGuide } from '../ConnectionGuide'
import { Customers } from '../Customers'
import { canOpen, partnerSections } from '../navigation'
import { Orders } from '../Orders'
import type { PanelProps } from '../types'

const props: PanelProps = {
  offset: 0,
  section: 'transfers',
  edit: () => {},
  select: () => {},
  data: {
    actor: { Role: 'owner', Agency: 1, UserID: 1, Customer: '' },
    gateway: '',
    site: '',
    events: [],
  },
  a: {
    ID: 1,
    Name: 'Agency',
    Available: 0,
    Enabled: true,
    Group: 'default',
    Contact: '',
    Plan: '',
    ProcurementInstructions: '',
    Offline: '',
    State: 'active',
    CustomerLimit: 0,
    DefaultRate: 10000,
    Threshold: 0,
    Wholesale: 10000,
    Rates: null,
    AllowBrand: false,
    AllowPayments: false,
    V2: true,
    Brand: {
      Name: '',
      Logo: '',
      Slogan: '',
      Home: '',
      Contact: '',
      Help: '',
      Terms: '',
      Domain: '',
      Challenge: '',
      Verified: false,
    },
    ActiveMode: '',
    Customers: {},
    Keys: {},
    Orders: {},
    Lots: [],
    Holds: {},
    Daily: 0,
    Monthly: 0,
    RPM: 0,
    MaxConcurrent: 1,
    Models: [],
  },
}
it('keeps administration out of the top-up customer selector', () => {
  render(<Customers {...props} />)
  expect(
    screen.queryByRole('button', { name: 'Invitation link' })
  ).not.toBeInTheDocument()
  expect(screen.getByText(/Select a customer/)).toBeInTheDocument()
})
it('limits the business audit page to owners and finance', () => {
  expect(partnerSections.transfers).toBe('Customer top-ups')
  expect(canOpen(props.data.actor, 'audit', false)).toBe(true)
  expect(
    canOpen({ ...props.data.actor, Role: 'support' }, 'audit', false)
  ).toBe(false)
})
it('excludes procurement orders from sales history', () => {
  const order = {
    ID: 'purchase-1',
    Kind: 'procure',
    Customer: '',
    Created: 1700000000,
    Amount: 1000000,
    Status: 'paid',
    Original: '',
    AllocatedAt: 0,
    RecoveredAt: 0,
    FromBalance: false,
    Currency: 'USD',
    OriginalAmount: 1000000,
    Exchange: 1000000,
    Rate: 10000,
    Refunded: 0,
    Fee: 0,
    PaidAt: 0,
    Cost: 0,
    Method: 'bank',
    Reference: '',
    Note: '',
    Mode: '',
    Exception: '',
  }
  render(
    <Orders
      {...props}
      section='orders'
      a={{
        ...props.a,
        Orders: {
          p: order,
          r: { ...order, ID: 'sale-1', Kind: 'receipt', Customer: 'cust' },
        },
      }}
    />
  )
  expect(screen.getByText('sale-1')).toBeInTheDocument()
  expect(screen.queryByText('purchase-1')).not.toBeInTheDocument()
})

it('shows only compatible examples and resets the client when switching models', () => {
  render(
    <ConnectionGuide
      view={{
        ...props.data,
        gateway: 'https://example.invalid/v1',
        endpoints: { a: ['/v1/responses'], b: ['/v1/chat/completions'] },
      }}
      models={['a', 'b']}
    />
  )
  expect(screen.getByRole('combobox', { name: 'Client' })).toHaveValue(
    'General API'
  )
  fireEvent.change(screen.getByRole('combobox', { name: 'Client' }), {
    target: { value: 'Codex' },
  })
  expect(screen.getByText(/model_provider/)).toBeVisible()
  fireEvent.change(screen.getByRole('combobox', { name: 'Available models' }), {
    target: { value: 'b' },
  })
  expect(screen.queryByRole('option', { name: 'Codex' })).toBeNull()
  expect(screen.getByRole('combobox', { name: 'Client' })).toHaveValue(
    'General API'
  )
})
it('does not offer a client example when channel capabilities are unavailable', () => {
  render(<ConnectionGuide view={props.data} models={['a']} />)
  expect(screen.queryByRole('option', { name: 'Codex' })).toBeNull()
  expect(screen.queryByText('Copy example')).toBeNull()
})
