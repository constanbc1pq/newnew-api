import { fireEvent, render, screen } from '@testing-library/react'
import { it, expect, vi } from 'vitest'

import { ConnectionGuide } from '../ConnectionGuide'
import { CustomerFields, CustomerCreated } from '../CustomerFields'
import { Customers } from '../Customers'
import {
  initialFields,
  buildAction,
  fieldsFor,
  customerError,
} from '../lib/actions'
import { purchaseQuote, walletPayload } from '../lib/wallet'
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

it('starts with managed keys, inherited concurrency and the reseller rate', () => {
  const edit = { title: 'Add customer', action: { Op: 'customer' } }
  const fields = initialFields(edit, {
    ...props.a,
    DefaultRate: 20000,
    MaxConcurrent: 5,
  })
  expect(fields).toMatchObject({
    Rate: '2',
    SelfKeys: 'no',
    MaxConcurrent: '',
    Models: '',
  })
  expect(buildAction(edit, { ...fields, Name: ' A ' }, 'id')).toMatchObject({
    Name: 'A',
    Rate: 20000,
    SelfKeys: false,
    MaxConcurrent: 0,
    Models: [],
  })
})
it('updates only the requested customer fields', () => {
  expect(fieldsFor({ Op: 'customerProfile' })).toEqual([
    'Name',
    'Contact',
    'Note',
  ])
  expect(fieldsFor({ Op: 'retailRate' })).toEqual(['Rate'])
  expect(fieldsFor({ Op: 'customerLimits' })).not.toContain('Rate')
  expect(canOpen(props.data.actor, 'defaults', false)).toBe(true)
  expect(
    canOpen({ ...props.data.actor, Role: 'sales' }, 'defaults', false)
  ).toBe(false)
})

it('keeps onboarding to three inputs and opens the authorized model selector on demand', () => {
  const agency = {
    ...props.a,
    Models: ['model-a', 'model-b'],
    MaxConcurrent: 4,
    CustomerDefaults: {
      MaxConcurrent: 0,
      Daily: 1000000,
      Monthly: 0,
      RPM: 0,
      SelfKeys: false,
      Models: ['model-a'],
    },
  }
  const values = initialFields(
    { title: 'Add customer', action: { Op: 'customer' } },
    agency
  )
  const args = {
    values,
    agency,
    op: 'customer',
    toggle: () => {},
    set: () => {},
  }
  const { rerender } = render(<CustomerFields {...args} advanced={false} />)
  expect(screen.getAllByRole('textbox')).toHaveLength(3)
  expect(screen.queryByRole('spinbutton')).toBeNull()
  expect(screen.getByText('model-a')).toBeVisible()
  expect(customerError('customer', agency, values)).toBe(
    'Enter a customer name'
  )
  expect(
    customerError('customer', agency, { ...values, Name: 'A', Models: 'other' })
  ).toBe('Unavailable models')
  expect(customerError('customer', agency, { ...values, Name: 'A' })).toBe('')
  rerender(<CustomerFields {...args} advanced />)
  expect(screen.getByRole('button', { name: 'Select all' })).toBeVisible()
  expect(
    screen.getByRole('button', { name: 'Follow reseller models' })
  ).toBeVisible()
  expect(screen.getByLabelText('Daily limit (USD)')).toHaveValue(1)
})

it('targets the new customer with its real retail rate and limits staff shortcuts', () => {
  const next = vi.fn()
  const agency = {
    ...props.a,
    Customers: {
      created: {
        ID: 'created',
        Name: 'New',
        UserID: 23,
        Contact: '',
        Note: '',
        MaxConcurrent: 4,
        RPM: 0,
        Daily: 0,
        Monthly: 0,
        Models: null,
        Rate: 25000,
        Enabled: true,
        SelfKeys: false,
        TransferPending: false,
        Transferred: false,
      },
    },
  }
  const view = { ...props.data, agency }
  const args = { name: 'New', view, Customer: 'created', next, close: () => {} }
  const { rerender } = render(<CustomerCreated {...args} />)
  fireEvent.click(screen.getByRole('button', { name: 'Top up customer' }))
  expect(next).toHaveBeenCalledWith(
    expect.objectContaining({
      action: { Op: 'receipt', Customer: 'created', Rate: 25000 },
    })
  )
  fireEvent.click(screen.getByRole('button', { name: 'Issue key' }))
  expect(next).toHaveBeenCalledWith(
    expect.objectContaining({ action: { Op: 'issue', Customer: 'created' } })
  )
  rerender(
    <CustomerCreated
      {...args}
      view={{ ...view, actor: { ...view.actor, Role: 'sales' } }}
    />
  )
  expect(screen.queryByRole('button', { name: 'Top up customer' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Issue key' })).toBeNull()
  fireEvent.click(
    screen.getByRole('button', { name: 'Invite to claim account' })
  )
  expect(next).toHaveBeenCalledWith(
    expect.objectContaining({
      action: { Op: 'invitation', Customer: 'created' },
    })
  )
})

it('quotes both currencies and rejects unsupported personal transfers', () => {
  const m = {
    Currency: 'CNY',
    Exchange: 7000000,
    Minimum: 1e6,
    Threshold: 500e6,
    Discount: 500,
    Second: 1000e6,
    Extra: 1000,
    Instructions: 'wire',
    QR: '',
  }
  const quote = purchaseQuote({ Currency: 'USD', Amount: '500' }, m)
  expect(quote).toMatchObject({
    Amount: 500e6,
    OriginalAmount: 3325e6,
    Discount: 25e6,
  })
  expect(purchaseQuote({ Currency: 'CNY', Amount: '3500' }, m)).toEqual(quote)
  expect(
    purchaseQuote({ Currency: 'USD', Amount: '1000' }, m).OriginalAmount
  ).toBe(6300e6)
  expect(() =>
    walletPayload(
      { title: '', action: { Op: 'walletTransfer' } },
      { Amount: '1' },
      props.data,
      'test'
    )
  ).toThrow()
  expect(() =>
    walletPayload(
      { title: '', action: { Op: 'procure' } },
      { Amount: '1' },
      props.data,
      'test'
    )
  ).toThrow()
})
it('restricts wallet controls to the selected role', () => {
  const { rerender } = render(<Orders {...props} section='wallet' />)
  expect(screen.getByText('Offline purchase').closest('button')?.disabled).toBe(
    true
  )
  expect(screen.queryByText('Grant credit')).toBeNull()
  rerender(
    <Orders
      {...props}
      section='orders'
      data={{ ...props.data, actor: { ...props.data.actor, Role: 'platform' } }}
    />
  )
  expect(screen.getByText('Grant credit')).toBeTruthy()
  expect(screen.queryByText('Offline purchase')).toBeNull()
})
