import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import i18next from 'i18next'
import { it, expect, vi } from 'vitest'

import { useAuthStore } from '@/stores/auth-store'

import { ActionDialog } from '../ActionDialog'
import { ActivationPanel } from '../ActivationPanel'
import * as riverAPI from '../api'
import { ConnectionGuide } from '../ConnectionGuide'
import { CustomerFields, CustomerCreated } from '../CustomerFields'
import { Customers } from '../Customers'
import { RiverWorkspace } from '../index'
import {
  initialFields,
  buildAction,
  fieldsFor,
  customerError,
} from '../lib/actions'
import { topUpEdit, topUpQuote, topUpPayload } from '../lib/top-up'
import { purchaseQuote, walletPayload } from '../lib/wallet'
import { canOpen, partnerSections } from '../navigation'
import { Orders } from '../Orders'
import { Reports } from '../Reports'
import { Settings } from '../Settings'
import { TopUpFields } from '../TopUpFields'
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
const customerOverview: PanelProps = {
  ...props,
  section: 'overview',
  data: {
    ...props.data,
    actor: { ...props.data.actor, Role: 'customer', Customer: 'client' },
  },
}

const fundedCustomer = {
  ...customerOverview,
  a: {
    ...props.a,
    Lots: [{ Customer: 'client', Retail: 13698631, Cost: 0 }],
    Brand: { ...props.a.Brand, Contact: '  ' },
  },
  data: { ...customerOverview.data, receiptExchange: 7300000 },
}

it('shows a dual currency wallet without empty contact text and keeps the transfer action', () => {
  const edit = vi.fn()
  render(<Orders {...fundedCustomer} section='wallet' edit={edit} />)
  const panel = within(
    screen.getByRole('region', { name: 'Available balance' })
  )
  expect(panel.getByText('$13.698631')).toBeVisible()
  expect(panel.getByText('≈ ¥100.00')).toBeVisible()
  expect(
    panel.getByText('Current exchange rate: 1 USD = 7.3 CNY')
  ).toBeVisible()
  expect(panel.getByRole('heading', { name: 'Agency' })).toHaveClass(
    'wrap-anywhere'
  )
  expect(panel.queryByText('Contact')).toBeNull()
  expect(
    panel.getByText('Contact your service provider to top up.')
  ).toBeVisible()
  fireEvent.click(panel.getByRole('button', { name: 'Request transfer' }))
  expect(edit).toHaveBeenCalledWith(
    expect.objectContaining({
      action: { Op: 'transferRequest', Customer: 'client' },
    })
  )
})

it('keeps configured wallet contact and payment actions on a narrow card', () => {
  const edit = vi.fn()
  const contact = 'x'.repeat(90)
  const a = {
    ...fundedCustomer.a,
    Brand: { ...props.a.Brand, Name: 'Provider', Contact: contact },
    Offline: 'Payment instructions',
    ActiveMode: 'live',
  }
  render(<Orders {...fundedCustomer} section='wallet' a={a} edit={edit} />)
  expect(screen.getByRole('heading', { name: 'Provider' })).toBeVisible()
  expect(screen.getByText(contact)).toHaveClass('wrap-anywhere')
  expect(screen.getByText(a.Offline)).toBeVisible()
  expect(
    screen.getByRole('button', { name: 'Copy payment details' })
  ).toBeEnabled()
  fireEvent.click(
    screen.getByRole('button', { name: 'Submit transfer reference' })
  )
  expect(edit).toHaveBeenCalledWith(
    expect.objectContaining({ action: { Op: 'proof', Customer: 'client' } })
  )
  fireEvent.click(screen.getByRole('button', { name: 'Stripe' }))
  expect(edit).toHaveBeenCalledWith(
    expect.objectContaining({ action: { Op: 'checkout', Customer: 'client' } })
  )
})

it('preserves tiny usage in both currencies in the customer overview and reports', ({
  onTestFinished,
}) => {
  const rect = vi
    .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
    .mockReturnValue(new DOMRect(0, 0, 800, 224))
  onTestFinished(() => {
    rect.mockRestore()
  })
  const daily = [
    {
      Day: new Date().toISOString().slice(0, 10),
      Customer: 'client',
      Model: 'm',
      Calls: 1,
      Retail: 1,
      Cost: 0,
      Images: 0,
    },
  ]
  render(
    <Reports {...fundedCustomer} data={{ ...fundedCustomer.data, daily }} />
  )
  expect(screen.getByText('$13.698631')).toBeVisible()
  expect(screen.getByText('≈ ¥100.00')).toBeVisible()
  expect(screen.getByText('$0.000001')).toBeVisible()
  expect(screen.getByText('≈ ¥0.000007')).toBeVisible()
  expect(screen.getAllByText(/\$0\.000001 ≈ ¥0\.000007/)).toHaveLength(2)
  expect(screen.getByText(/-\$0\.000001 ≈ -¥0\.000007/)).toBeVisible()
})

it('keeps exact customer USD when the exchange rate is invalid', () => {
  render(
    <Orders
      {...fundedCustomer}
      section='wallet'
      data={{ ...fundedCustomer.data, receiptExchange: 0 }}
    />
  )
  expect(screen.getByText('$13.698631')).toBeVisible()
  expect(screen.getByText('CNY exchange rate unavailable')).toBeVisible()
  expect(screen.queryByText(/¥/)).toBeNull()
})

it('updates the customer wallet currency format as the interface language changes', async () => {
  const initial = i18next.language
  render(<Orders {...fundedCustomer} section='wallet' />)
  try {
    for (const code of [
      'zhCN',
      'zhTW',
      'en',
      'fr',
      'ja',
      'ru',
      'vi',
      'invalid_locale',
    ]) {
      await act(() => i18next.changeLanguage(code))
      const decimalComma = ['fr', 'ru', 'vi'].includes(code)
      expect(
        screen.getByText(decimalComma ? /13,698631/ : /13\.698631/)
      ).toBeVisible()
      expect(screen.getByText(/≈ .*100[.,]00/)).toBeVisible()
    }
  } finally {
    await act(() => i18next.changeLanguage(initial))
  }
})

it('groups each model with its exact multiplier and omits blank reseller details', () => {
  const longModel = `model-${'x'.repeat(80)}`
  const a = {
    ...props.a,
    Brand: { ...props.a.Brand, Contact: '  ', Name: '  ' },
    RetailRates: { standard: 200000000, [longModel]: 125000001 },
  }
  render(<Reports {...customerOverview} a={a} />)
  const panel = within(screen.getByRole('region', { name: 'Reseller' }))
  expect(panel.getByRole('heading', { name: 'Agency' })).toBeVisible()
  expect(panel.queryByText(/Contact/)).not.toBeInTheDocument()
  const list = panel.getByRole('list', {
    name: 'Retail multipliers for new credit',
  })
  const items = within(list).getAllByRole('listitem')
  expect(items).toHaveLength(2)
  expect(within(items[0]).getByText('standard')).toBeVisible()
  expect(within(items[0]).getByText('2×')).toBeVisible()
  expect(within(items[1]).getByText(longModel)).toBeVisible()
  expect(within(items[1]).getByText('1.25000001×')).toBeVisible()
})

it('keeps configured brand details and hides the rates section when there are no rates', () => {
  const Brand = {
    ...props.a.Brand,
    Name: 'Custom brand',
    Slogan: 'Team tools',
    Contact: 'support@example.org',
    Home: 'example.org',
    Help: 'Customer guide',
    Terms: 'Service agreement',
  }
  render(<Reports {...customerOverview} a={{ ...props.a, Brand }} />)
  const panel = within(screen.getByRole('region', { name: 'Reseller' }))
  expect(panel.getByRole('heading', { name: Brand.Name })).toBeVisible()
  for (const text of [
    Brand.Slogan,
    Brand.Contact,
    Brand.Home,
    Brand.Help,
    Brand.Terms,
  ]) {
    expect(panel.getByText(text)).toBeVisible()
  }
  expect(
    panel.queryByText('Retail multipliers for new credit')
  ).not.toBeInTheDocument()
})

it('keeps the customer reseller panel out of the owner overview', () => {
  render(<Reports {...props} section='overview' />)
  expect(
    screen.queryByRole('region', { name: 'Reseller' })
  ).not.toBeInTheDocument()
})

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

it('shows the current CNY equivalent for both amounts in customer top-up history', () => {
  const sale = {
    ...order,
    Kind: 'receipt',
    Customer: 'client',
    Refunded: 500000,
  }
  render(
    <Orders
      {...fundedCustomer}
      section='wallet'
      a={{ ...fundedCustomer.a, Orders: { sale } }}
    />
  )
  expect(screen.getByText('$1 ≈ ¥7.30')).toBeVisible()
  expect(screen.getByText('$0.5 ≈ ¥3.65')).toBeVisible()
})

it('excludes procurement orders from sales history', () => {
  render(
    <Orders
      {...props}
      section='orders'
      a={{
        ...props.a,
        Orders: {
          p: order,
          r: {
            ...order,
            ID: 'sale-1',
            Kind: 'receipt',
            Customer: 'cust',
            HasProof: true,
            ProofID: 'proof-1',
          },
        },
      }}
    />
  )
  expect(screen.getByRole('button', { name: 'Payment receipt' })).toBeEnabled()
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
it('sends only the verified ID and customer fields for account linking', () => {
  const edit = { title: 'Add customer', action: { Op: 'customer' } }
  const values = {
    ...initialFields(edit, props.a),
    Name: 'Client',
    AccountMode: 'link',
    MatchedLabel: 'private',
  }
  expect(customerError('customer', props.a, values)).toBe(
    'Find an eligible account first'
  )
  const action = buildAction(edit, { ...values, MatchedUser: '23' }, 'id')
  expect(action).toMatchObject({
    Op: 'linkCustomer',
    Name: 'Client',
    UserID: 23,
  })
  expect(action).not.toHaveProperty('MatchedLabel')
  expect(action).not.toHaveProperty('AccountMode')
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

it('shows the reserved login field and opens the authorized model selector on demand', () => {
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
  expect(
    screen.queryByRole('button', { name: 'Preview retail prices' })
  ).toBeNull()
  rerender(<CustomerFields {...args} canPreview advanced={false} />)
  expect(
    screen.getByRole('button', { name: 'Preview retail prices' })
  ).toHaveAttribute('aria-haspopup', 'dialog')
  expect(screen.getAllByRole('textbox')).toHaveLength(4)
  expect(screen.queryByRole('spinbutton')).toBeNull()
  expect(screen.getByText('model-a')).toBeVisible()
  expect(customerError('customer', agency, values)).toBe(
    'Enter a customer name'
  )
  expect(
    customerError('customer', agency, {
      ...values,
      Name: 'test-client',
      Models: 'other',
    })
  ).toBe('Unavailable models')
  expect(customerError('customer', agency, { ...values, Name: 'A' })).toBe(
    'Invalid customer login'
  )
  const edit = { title: '', action: { Op: 'customer' } }
  expect(buildAction(edit, { ...values, Name: 'client-01' }, 'id').Login).toBe(
    'client-01'
  )
  expect(
    buildAction(
      edit,
      { ...values, Name: 'Example Incorporated', Login: 'user-23' },
      'id'
    ).Login
  ).toBe('user-23')
  expect(
    customerError('customer', agency, {
      ...values,
      Name: 'Example Incorporated',
      Login: 'user-23',
    })
  ).toBe('')
  rerender(<CustomerFields {...args} canPreview advanced />)
  expect(
    screen.getByRole('button', { name: 'Preview retail prices' })
  ).toBeEnabled()
  expect(screen.getByRole('button', { name: 'Select all' })).toBeVisible()
  expect(
    screen.getByRole('button', { name: 'Follow reseller models' })
  ).toBeVisible()
  expect(screen.getByLabelText('Daily limit (USD)')).toHaveValue(1)
})

const keyEdit = {
  title: 'Issue key',
  action: { Op: 'issue', Customer: 'client' },
}
function renderKeyDialog(
  models: string[] = ['standard', 'removed'],
  cap?: string
) {
  const customer = {
    ID: 'client',
    UserID: 2,
    Name: 'Client',
    Enabled: true,
    Contact: '',
    Note: '',
    Rate: 10000,
    TransferPending: false,
    Transferred: false,
    SelfKeys: false,
    MaxConcurrent: 3,
    Daily: 0,
    Monthly: 0,
    RPM: 0,
    Models: models,
  }
  const agency = {
    ...fundedCustomer.a,
    MaxConcurrent: 10,
    Models: ['standard', 'restricted'],
    Customers: { client: customer },
  }
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ActionDialog
        edit={
          cap === undefined
            ? keyEdit
            : {
                title: 'Change limit',
                action: { Op: 'limit', Customer: 'client', Key: 'key' },
                defaults: { Limit: cap },
              }
        }
        view={{ ...props.data, agency, receiptExchange: 7300000 }}
        close={vi.fn()}
        next={vi.fn()}
        select={vi.fn()}
      />
    </QueryClientProvider>
  )
  return within(screen.getByRole('dialog'))
}

const capSwitch = { name: 'No cumulative spending limit' }

it('defaults to shared balance and previews RMB when a cap is enabled', () => {
  const dialog = renderKeyDialog()
  expect(dialog.getByText('$13.698631 ≈ ¥100.00')).toBeVisible()
  expect(dialog.queryByLabelText('Concurrency')).toBeNull()
  const names = dialog.getByLabelText(/Key names/)
  const toggle = dialog.getByRole('switch', capSwitch)
  expect(toggle).toBeChecked()
  expect(dialog.queryByLabelText('Spending limit per key (USD)')).toBeNull()
  fireEvent.click(toggle)
  const limit = dialog.getByLabelText('Spending limit per key (USD)')
  expect(names).toBeRequired()
  expect(limit).toBeRequired()
  fireEvent.change(names, { target: { value: 'alpha\n \nbeta' } })
  expect(dialog.getByText('2 / 20')).toBeVisible()
  fireEvent.change(limit, { target: { value: '7.3' } })
  expect(dialog.getByText('≈ ¥53.29')).toBeVisible()
  expect(dialog.getByText('standard')).toBeVisible()
  expect(dialog.queryByText('restricted')).toBeNull()
  expect(dialog.queryByText('removed')).toBeNull()
})

it('keeps advanced limits when collapsed and rejects concurrency above the customer cap', async () => {
  const dialog = renderKeyDialog()
  fireEvent.change(dialog.getByLabelText(/Key names/), {
    target: { value: 'alpha' },
  })
  fireEvent.click(dialog.getByRole('button', { name: 'Advanced settings' }))
  const concurrency = dialog.getByLabelText('Concurrency')
  expect(concurrency).toHaveAttribute('max', '3')
  fireEvent.change(concurrency, { target: { value: '4' } })
  fireEvent.click(
    dialog.getByRole('button', { name: 'Hide advanced settings' })
  )
  fireEvent.click(dialog.getByRole('button', { name: 'Review and confirm' }))
  expect(await dialog.findByRole('alert')).toHaveTextContent(/Concurrency/)
  expect(dialog.getByLabelText('Concurrency')).toHaveValue(4)
})

it('offers only the intersection of the reseller and customer model lists', async () => {
  const user = userEvent.setup()
  const dialog = renderKeyDialog()
  await user.click(dialog.getByRole('button', { name: 'Advanced settings' }))
  await user.click(dialog.getByRole('combobox'))
  expect(await screen.findByRole('option', { name: 'standard' })).toBeVisible()
  expect(screen.queryByRole('option', { name: 'restricted' })).toBeNull()
  expect(screen.queryByRole('option', { name: 'removed' })).toBeNull()
})

it('reveals invalid network restrictions before requesting verification', async () => {
  const dialog = renderKeyDialog([])
  fireEvent.change(dialog.getByLabelText(/Key names/), {
    target: { value: 'alpha' },
  })
  fireEvent.click(dialog.getByRole('button', { name: 'Advanced settings' }))
  fireEvent.change(dialog.getByLabelText('Allowed IPs or networks'), {
    target: { value: '10.0.0.1/48' },
  })
  fireEvent.click(dialog.getByRole('button', { name: 'Review and confirm' }))
  expect(await dialog.findByRole('alert')).toHaveTextContent(
    /Allowed IPs or networks/
  )
})

it('blocks issuing a key if no authorized model remains', () => {
  const dialog = renderKeyDialog(['removed'])
  expect(dialog.getByRole('alert')).toHaveTextContent('No available models')
  expect(
    dialog.getByRole('button', { name: 'Review and confirm' })
  ).toBeDisabled()
})

it('issues uncapped keys without submitting a hidden amount or dropping daily limits', () => {
  const values = {
    ...initialFields(keyEdit),
    Names: 'first\nsecond',
    Daily: '1',
  }
  expect(buildAction(keyEdit, values, 'id')).toMatchObject({
    Names: ['first', 'second'],
    Limit: 0,
    Unlimited: true,
    Daily: 1000000,
  })
  expect(
    buildAction(keyEdit, { ...values, Limit: 'invalid' }, 'id')
  ).toMatchObject({ Limit: 0, Unlimited: true })
  expect(() =>
    buildAction(keyEdit, { ...values, Unlimited: 'no' }, 'id')
  ).toThrow()
})

it('preserves an existing cap and lets the reseller remove it', () => {
  const dialog = renderKeyDialog(undefined, '7.3')
  const toggle = dialog.getByRole('switch', capSwitch)
  expect(toggle).not.toBeChecked()
  expect(dialog.getByLabelText('Spending limit per key (USD)')).toHaveValue(
    '7.3'
  )
  fireEvent.click(toggle)
  expect(dialog.queryByLabelText('Spending limit per key (USD)')).toBeNull()
  const edit = {
    title: 'Change limit',
    action: { Op: 'limit', Key: 'key' },
    defaults: { Limit: '7.3' },
  }
  const original = initialFields(edit)
  expect(buildAction(edit, original, 'id')).toMatchObject({ Limit: 7300000 })
  expect(
    buildAction(edit, { ...original, Unlimited: 'yes' }, 'id')
  ).toMatchObject({ Limit: 0, Unlimited: true })
})

it('requires a positive amount when restoring a cap', async () => {
  const dialog = renderKeyDialog(undefined, '0')
  const toggle = dialog.getByRole('switch', capSwitch)
  expect(toggle).toBeChecked()
  fireEvent.click(toggle)
  fireEvent.change(dialog.getByLabelText('Spending limit per key (USD)'), {
    target: { value: '0' },
  })
  fireEvent.click(dialog.getByRole('button', { name: 'Review and confirm' }))
  expect(await dialog.findByRole('alert')).toHaveTextContent(
    'Amount must be greater than 0'
  )
  fireEvent.click(toggle)
  expect(dialog.queryByRole('alert')).toBeNull()
})

it('keeps the same cap per key and sends only explicit model restrictions', () => {
  const values = {
    ...initialFields(keyEdit),
    Names: 'alpha\n \nbeta',
    Unlimited: 'no',
    Limit: '7.3',
  }
  expect(buildAction(keyEdit, values, 'id')).toMatchObject({
    Names: ['alpha', 'beta'],
    Limit: 7300000,
    MaxConcurrent: 1,
    Models: [],
    Expires: 0,
    IPs: '',
    Daily: 0,
    Monthly: 0,
    RPM: 0,
  })
  expect(
    buildAction(keyEdit, { ...values, Models: 'standard', Daily: '0.1' }, 'id')
  ).toMatchObject({ Models: ['standard'], Daily: 100000 })
  expect(() => buildAction(keyEdit, { ...values, Limit: '0' }, 'id')).toThrow()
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
  rerender(<CustomerCreated {...args} pending />)
  expect(screen.getByText('Copy confirmation page')).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Issue key' })).toBeNull()
  rerender(
    <CustomerCreated
      {...args}
      invitation='https://example.org/sign-up#activate=example'
    />
  )
  expect(screen.getByText('Copy activation link')).toBeVisible()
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

it('opens a specific management page from the list and returns to the list', async () => {
  const actor = { ...props.data.actor, Role: 'platform' }
  expect(canOpen(props.data.actor, 'manage', true)).toBe(false)
  const client = new QueryClient()
  const uid = useAuthStore.getState().auth.user?.id
  const view = {
    ...props.data,
    actor,
    agencies: [
      {
        ID: 17,
        Name: 'Partner Z',
        Owner: 3,
        State: 'active',
        Available: 0,
        Count: 0,
      },
    ],
  }
  client.setQueryData(['river', uid, 'identity'], actor)
  client.setQueryData(['river', uid, 'view', 0, 0], view)
  client.setQueryData(['river', uid, 'view', 17, 0], {
    ...view,
    agency: {
      ...props.a,
      ID: 17,
      Name: 'Partner Z',
      Group: 'retail',
      Plan: 'Custom',
      Available: 500000000,
      Models: ['model-a', 'model-b'],
      Rates: { 'model-b': 12345 },
    },
  })
  const root = createRootRoute()
  const route = createRoute({
    getParentRoute: () => root,
    path: '/dashboard/resellers/$page',
    validateSearch: (search: Record<string, unknown>) => ({
      agency: typeof search.agency === 'number' ? search.agency : undefined,
    }),
    component: function Workspace() {
      const { page } = route.useParams()
      const { agency } = route.useSearch()
      return (
        <RiverWorkspace
          key={page}
          section={page}
          platform
          initialAgency={agency}
        />
      )
    },
  })
  const router = createRouter({
    routeTree: root.addChildren([route]),
    history: createMemoryHistory({
      initialEntries: ['/dashboard/resellers/list'],
    }),
  })
  const screenView = render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
  try {
    const manage = await screen.findByText('Manage', {}, { timeout: 5000 })
    expect(manage.closest('a')).toHaveAttribute(
      'href',
      '/dashboard/resellers/manage?agency=17'
    )
    fireEvent.click(manage)
    expect(
      await screen.findByRole(
        'button',
        { name: 'Wholesale pricing' },
        { timeout: 5000 }
      )
    ).toBeInTheDocument()
    const title = screen.getByRole('heading', { name: /Partner Z/ })
    expect(within(title).getByText('active')).toBeVisible()
    expect(screen.getByText('Partner Z')).toHaveAttribute('title', 'Partner Z')
    expect(screen.getByText('Not set')).toBeVisible()
    expect(screen.getByText('retail')).toBeVisible()
    const models = screen.getByRole('list', { name: 'Available models' })
    expect(models).toHaveClass('flex-wrap')
    const [base, override] = within(models).getAllByRole('listitem')
    expect(base).toHaveTextContent('1×')
    expect(override).toHaveTextContent('1.2345×')
    for (const [label, page] of [
      ['End customers', 'customers'],
      ['Customer usage', 'usage'],
      ['Procurement wallet', 'orders'],
    ]) {
      expect(screen.getByText(label).closest('a')).toHaveAttribute(
        'href',
        `/dashboard/resellers/${page}?agency=17`
      )
    }
    expect(screen.getByRole('region', { name: 'Overview' })).toHaveClass(
      'grid-cols-1',
      '@min-[52rem]:grid-cols-3'
    )
    expect(
      screen.getByRole('button', { name: 'Reseller status' })
    ).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Enable reseller' })).toBeNull()
    fireEvent.click(screen.getByText('Reseller list'))
    expect(
      await screen.findByText('Manage', {}, { timeout: 5000 })
    ).toBeInTheDocument()
  } finally {
    screenView.unmount()
    client.clear()
  }
})

it('keeps management read-only after termination and wraps long model names', async () => {
  const client = new QueryClient()
  const root = createRootRoute({
    component: () => (
      <Settings
        {...props}
        section='manage'
        data={{
          ...props.data,
          actor: { ...props.data.actor, Role: 'platform' },
        }}
        a={{
          ...props.a,
          State: 'terminated',
          Models: ['long-name-'.repeat(15)],
        }}
      />
    ),
  })
  const router = createRouter({
    routeTree: root,
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  await router.load()
  const view = render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
  try {
    expect(screen.getByText('long-name-'.repeat(15))).toHaveClass(
      'wrap-anywhere'
    )
    expect(
      screen.queryByRole('button', { name: 'Wholesale pricing' })
    ).toBeNull()
    expect(screen.queryByRole('button', { name: 'Reseller status' })).toBeNull()
  } finally {
    view.unmount()
    client.clear()
  }
})

it('quotes only valid currencies and rejects stale or underfunded top-ups', () => {
  const customer = {
    ID: 'c',
    Name: 'Client',
    Rate: 20000,
    UserID: 2,
    Contact: '',
    Note: '',
    MaxConcurrent: 1,
    RPM: 0,
    Daily: 0,
    Monthly: 0,
    Models: null,
    Enabled: true,
    SelfKeys: false,
    TransferPending: false,
    Transferred: false,
  }
  const agency = { ...props.a, Available: 5000000, Customers: { c: customer } }
  const values = { OriginalAmount: '72.00', Currency: 'CNY', Method: 'offline' }
  const edit = topUpEdit('c', customer.Rate)
  expect(topUpQuote(values, customer.Rate)).toBeNull()
  expect(
    topUpQuote({ ...values, OriginalAmount: '0.001' }, customer.Rate, 7200000)
  ).toBeNull()
  expect(topUpQuote({ ...values, Currency: 'USD' }, customer.Rate)).toEqual({
    retail: 72000000,
    cost: 36000000,
    exchange: 1000000,
  })
  expect(topUpPayload(edit, values, 'txn', agency, 7200000)).toEqual({
    Op: 'receipt',
    Customer: 'c',
    Rate: 20000,
    ID: 'txn',
    Amount: 10000000,
    OriginalAmount: 72000000,
    Exchange: 7200000,
    Method: 'offline',
    Currency: 'CNY',
  })
  expect(() =>
    topUpPayload(
      edit,
      values,
      'txn',
      { ...agency, Available: 4999999 },
      7200000
    )
  ).toThrow('Insufficient balance')
  expect(() =>
    topUpPayload(topUpEdit('c', 25000), values, 'txn', agency, 7200000)
  ).toThrow('Conflicting operation')
  const args = { agency, customer, values, exchange: 7200000, set: vi.fn() }
  const { rerender } = render(<TopUpFields {...args} />)
  expect(screen.getByLabelText(/Top-up amount/)).toHaveValue('72.00')
  expect(screen.getByLabelText('Payment receipt')).not.toBeRequired()
  expect(
    screen.getByRole('option', { name: 'Offline payment' })
  ).toBeInTheDocument()
  expect(screen.queryByText('Fee (USD)')).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
  rerender(<TopUpFields {...args} agency={{ ...agency, Available: 0 }} />)
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Insufficient procurement credit'
  )
})

it('offers link generation only before activation and shows the reserved login', async () => {
  const info = {
    username: 'client01',
    displayName: 'Client A',
    customerName: 'Client A',
    agencyName: 'Partner A',
    state: 'inactive',
    activatedAt: 0,
    canIssue: true,
    expires: 0,
  }
  const request = vi.spyOn(riverAPI, 'sendRiver').mockResolvedValue(info)
  const client = new QueryClient()
  const manage = vi.fn()
  try {
    render(
      <QueryClientProvider client={client}>
        <ActivationPanel
          user={7}
          customer='client'
          agency={1}
          manage={manage}
        />
      </QueryClientProvider>
    )
    expect(await screen.findByText('client01')).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Generate activation link' })
    ).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Manage account' })).toBeNull()
    request.mockResolvedValue({
      ...info,
      state: 'active',
      activatedAt: 1700000000,
      canIssue: false,
    })
    await client.invalidateQueries({ queryKey: ['river'] })
    fireEvent.click(
      await screen.findByRole('button', { name: 'Manage account' })
    )
    expect(manage).toHaveBeenCalledOnce()
    expect(screen.getByText('Activated at')).toBeVisible()
    expect(screen.queryByText('Activation link')).toBeNull()
  } finally {
    request.mockRestore()
    client.clear()
  }
})
