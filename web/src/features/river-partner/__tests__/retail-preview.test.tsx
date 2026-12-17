import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'

import { priceTiers } from '../lib/retail-preview'
import { RetailPreview } from '../RetailPreview'

afterEach(() => {
  vi.restoreAllMocks()
})

function openPreview() {
  const onApply = vi.fn()
  const onClose = vi.fn()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RetailPreview
        agency={3}
        name='Customer X'
        models={['model-a']}
        rate='2'
        onApply={onApply}
        onClose={onClose}
      />
    </QueryClientProvider>
  )
  return { onApply, onClose, user: userEvent.setup() }
}

const price = {
  name: 'model-a',
  factor: 0.5,
  expression: 'tier("base", p * 2 + c * 8 + cr * 0.08)',
}
const response = {
  data: { success: true, data: { exchange: 7.3, rows: [price] } },
}

it('quotes selected models in two currencies and applies only the confirmed draft', async () => {
  const post = vi.spyOn(api, 'post').mockResolvedValue(response)
  const { user, onApply } = openPreview()
  const table = within(await screen.findByRole('table'))
  expect(post).toHaveBeenCalledWith(
    '/api/river/console',
    JSON.stringify({
      Agency: 3,
      Action: { Op: 'retailPreview', Models: ['model-a'] },
    }),
    expect.anything()
  )
  expect(table.getByText('$0.08')).toBeVisible()
  expect(table.getByText('¥0.584')).toBeVisible()
  expect(table.queryByText('Purchase price')).toBeNull()
  await user.click(
    screen.getByRole('switch', { name: 'Show purchase prices and profit' })
  )
  expect(table.getByText('Purchase price')).toBeVisible()
  expect(table.getByText('Gross profit')).toBeVisible()
  await user.click(screen.getByRole('button', { name: '2.5×' }))
  expect(table.getByText('$0.1')).toBeVisible()
  expect(screen.getByText(/60%/)).toBeVisible()
  expect(onApply).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Apply multiplier' }))
  expect(onApply).toHaveBeenCalledWith('2.5')
})

it('rejects invalid multipliers and cancels without applying', async () => {
  vi.spyOn(api, 'post').mockResolvedValue(response)
  const { user, onApply, onClose } = openPreview()
  await screen.findByRole('table')
  const field = screen.getByRole('spinbutton', { name: 'Trial multiplier' })
  fireEvent.change(field, { target: { value: '0.5' } })
  expect(field).toHaveAttribute('aria-invalid', 'true')
  expect(
    screen.getByRole('button', { name: 'Apply multiplier' })
  ).toBeDisabled()
  expect(screen.queryByRole('table')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Back to editing' }))
  expect(onClose).toHaveBeenCalled()
  expect(onApply).not.toHaveBeenCalled()
})

it('retries a failed request and handles empty authorization', async () => {
  vi.spyOn(api, 'post')
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue({
      data: { success: true, data: { exchange: 0, rows: [] } },
    })
  const { user } = openPreview()
  await user.click(await screen.findByRole('button', { name: 'Retry' }))
  expect(await screen.findByText('No available models')).toBeVisible()
  expect(
    screen.getByRole('button', { name: 'Apply multiplier' })
  ).toBeDisabled()
})

it('preserves explicit zero, TTL fallback and fixed charges across tiers', () => {
  const tiers = priceTiers({
    ...price,
    expression:
      'len <= 100 ? tier("small", p * 2 + cr * 0 + cc * 5) : tier("large", fixed(0.03))',
  })
  expect(tiers[0]).toMatchObject({
    cacheReadPrice: 0,
    cacheCreate1hPrice: 8,
    cacheCreate12hPrice: 10,
  })
  expect(tiers[1]).toMatchObject({ fixedPrice: 0.03, billingUnit: 'request' })
  expect(priceTiers(price)[0].cacheCreatePrice).toBe(2)
  expect(priceTiers({ ...price, expression: 'max(p,c)' })).toEqual([])
})

it('shows both active price tiers with dual-currency amounts and keeps zero prices explicit', async () => {
  vi.spyOn(api, 'post').mockResolvedValue({
    data: {
      success: true,
      data: {
        exchange: 7.3,
        rows: [
          {
            ...price,
            factor: 1,
            expression:
              'len <= 100 ? tier("short", p * 0.06849315 + c * 0.34246575 + cr * 0.00342466) : tier("long", fixed(0))',
          },
        ],
      },
    },
  })
  openPreview()
  const table = within(await screen.findByRole('table'))
  expect(table.getByText('$0.00684932')).toBeVisible()
  expect(table.getByText('¥0.05')).toBeVisible()
  expect(table.getByText('Per request')).toBeVisible()
  expect(table.getByText('$0')).toBeVisible()
  expect(
    table.getByRole('columnheader', { name: 'Cache Write (12h)' })
  ).toBeVisible()
})
