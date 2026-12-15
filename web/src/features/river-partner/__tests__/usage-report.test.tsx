import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, it, expect, vi } from 'vitest'

import { api } from '@/lib/api'

import type { UsageRow } from '../lib/usage'
import { spreadsheet } from '../lib/workbook'
import { canOpen, platformSections } from '../navigation'
import { UsageReport } from '../UsageReport'

const row: UsageRow = {
  Time: 1700000000,
  ID: 'req-one',
  Customer: 'c1',
  Key: 'k1',
  KeyName: '=1+1 & Sample',
  Model: 'astra',
  Status: 'settled',
  InputTokens: 4009,
  OutputTokens: 71,
  Images: 0,
  Retail: 95096,
  Original: 90000,
  Wholesale: 8000,
  Cost: 72000,
  Metrics: {
    StartedUS: 1700000000185038,
    CacheRead: 51456,
    CacheWrite: 0,
    Effort: 'medium',
    IP: '192.0.2.1',
    Endpoint: '/v1/responses',
    Stream: true,
    Mode: 'metered',
    FirstMS: 6390,
    DurationMS: 7999,
  },
}
const page = (items: UsageRow[], next = 0) => ({
  data: { success: true, data: { items, next, snapshot: 100 } },
})
function show(role = 'owner', agency = 7) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <UsageReport
        actor={{ UserID: 3, Role: role, Agency: 7, Customer: '' }}
        agency={{ ID: agency, Customers: {}, Keys: {}, Models: ['astra'] }}
      />
    </QueryClientProvider>
  )
  return userEvent.setup()
}
afterEach(() => {
  Reflect.deleteProperty(URL, 'createObjectURL')
  Reflect.deleteProperty(URL, 'revokeObjectURL')
})
describe('Partner request report', () => {
  it('exports both pages of a filtered snapshot with numeric amounts and literal key names', async () => {
    const post = vi
      .spyOn(api, 'post')
      .mockResolvedValueOnce(page([row], 91))
      .mockResolvedValueOnce(page([row], 91))
      .mockResolvedValueOnce(page([{ ...row, ID: 'req-two', Metrics: null }]))
    const url = vi.fn((_file: Blob) => 'blob:report')
    Object.defineProperty(URL, 'createObjectURL', {
      value: url,
      configurable: true,
    })
    Object.defineProperty(URL, 'revokeObjectURL', {
      value: vi.fn(),
      configurable: true,
    })
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {})
    const user = show()
    await screen.findByText('req-one')
    const details = screen.getByRole('button', { name: 'All columns' })
    await user.click(details)
    expect(details).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('/v1/responses')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Export Excel' }))
    await waitFor(() => expect(click).toHaveBeenCalledOnce())
    expect(JSON.parse(String(post.mock.calls[2][1]))).toMatchObject({
      Agency: 7,
      Before: 91,
      Action: { Op: 'view', Report: { Snapshot: 100, Limit: 500 } },
    })
    const book = url.mock.calls[0][0]
    expect(book.type).toContain('spreadsheetml.sheet')
    const xml = await book.text()
    expect(xml.startsWith('PK')).toBe(true)
    expect(xml).toContain('req-two')
    expect(xml).toContain('req-one')
    expect(xml).toContain('=1+1 &amp; Sample')
    expect(xml).not.toContain('<f>')
    expect(xml).toContain('<v>0.023096</v>')
    expect(xml).toContain('<v>51456</v>')
    expect(xml).toContain('.185038')
  })
  it('keeps restricted columns hidden and disables downloads for invalid or empty filters', async () => {
    const post = vi
      .spyOn(api, 'post')
      .mockResolvedValueOnce(page([row]))
      .mockResolvedValueOnce(page([]))
    const user = show('support')
    await screen.findByText('req-one')
    await user.click(screen.getByRole('button', { name: 'All columns' }))
    expect(screen.queryByText('Gross profit')).toBeNull()
    expect(screen.queryByText('192.0.2.1')).toBeNull()
    fireEvent.change(screen.getByLabelText('Start date'), {
      target: { value: '2026-12-09' },
    })
    fireEvent.change(screen.getByLabelText('End date'), {
      target: { value: '2026-12-08' },
    })
    expect(screen.getByRole('button', { name: 'Search' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Export Excel' })).toBeDisabled()
    fireEvent.change(screen.getByLabelText('End date'), {
      target: { value: '2026-12-09' },
    })
    await user.type(screen.getByLabelText('Request ID'), 'missing')
    await user.click(screen.getByRole('button', { name: 'Search' }))
    await screen.findByText('No records')
    expect(
      JSON.parse(String(post.mock.calls[1][1])).Action.Report.Request
    ).toBe('missing')
    expect(screen.getByRole('button', { name: 'Export Excel' })).toBeDisabled()
  })
  it('does not download a partial result when a later export page fails', async () => {
    vi.spyOn(api, 'post')
      .mockResolvedValueOnce(page([row]))
      .mockResolvedValueOnce(page([row], 91))
      .mockRejectedValueOnce(new Error('Offline'))
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {})
    const user = show()
    await screen.findByText('req-one')
    await user.click(screen.getByRole('button', { name: 'CSV' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Export failed')
    expect(click).not.toHaveBeenCalled()
  })
  it('protects CSV text against formulas while retaining numbers', async () => {
    const csv = spreadsheet(false, ['Key', 'Amount'])
    csv.append([['  +123', -0.1]])
    expect(await csv.file().text()).toContain(`"'  +123","-0.1"`)
  })
})

describe('Administrator usage access', () => {
  it('allows the platform usage route only for administrators', () => {
    const actor = { UserID: 1, Role: 'platform', Agency: 0, Customer: '' }
    expect(canOpen(actor, 'usage', true)).toBe(true)
    expect(Object.entries(platformSections)).toContainEqual([
      'usage',
      'Customer usage',
    ])
    expect(canOpen({ ...actor, Role: 'owner' }, 'usage', true)).toBe(false)
  })
  it('shows report columns without querying any tenant before selection', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue(page([]))
    const user = show('platform', 0)
    expect(
      screen.getByRole('columnheader', { name: 'Gross profit' })
    ).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'All columns' }))
    expect(
      screen.getByRole('columnheader', { name: 'Duration (ms)' })
    ).toBeVisible()
    expect(screen.getByRole('button', { name: 'Export Excel' })).toBeDisabled()
    expect(post).not.toHaveBeenCalled()
  })
  it('includes the selected agency and allows a platform export of its financial columns', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue(page([row]))
    const user = show('platform', 42)
    await screen.findByText('req-one')
    expect(JSON.parse(String(post.mock.calls[0][1])).Agency).toBe(42)
    expect(screen.getByRole('button', { name: 'Export Excel' })).toBeEnabled()
    expect(
      screen.getByRole('columnheader', { name: 'Procurement cost' })
    ).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'All columns' }))
    expect(screen.getByText('192.0.2.1')).toBeVisible()
  })
})
