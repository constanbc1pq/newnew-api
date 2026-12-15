/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { afterEach, expect, it, vi } from 'vitest'

import { LegalDocument } from '../legal-document'
import type { LegalDocumentResponse } from '../types'

let client: QueryClient
function renderContent(content: ReactNode) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['status'], { system_name: 'RIVER', logo: '' })
  client.setQueryData(['notice'], { success: true, data: '' })
  const root = createRootRoute({ component: () => content })
  const router = createRouter({
    routeTree: root,
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
}
afterEach(() => {
  client?.clear()
  vi.restoreAllMocks()
})

it('retries a failed document request and preserves the configured Markdown body', async () => {
  const user = userEvent.setup()
  const fetchDocument = vi
    .fn<() => Promise<LegalDocumentResponse>>()
    .mockRejectedValueOnce(new Error('Offline'))
    .mockResolvedValue({
      success: true,
      data: '# Published terms\nExisting document body.',
    })
  renderContent(
    <LegalDocument
      title='Terms'
      queryKey='terms'
      fetchDocument={fetchDocument}
      emptyMessage='No terms configured'
    />
  )
  await user.click(await screen.findByRole('button', { name: 'Retry' }))
  expect(await screen.findByText('Existing document body.')).toBeVisible()
})

it('keeps an external document link instead of replacing it with brand copy', async () => {
  renderContent(
    <LegalDocument
      title='Terms'
      queryKey='terms'
      fetchDocument={async () => ({
        success: true,
        data: 'https://example.com/terms',
      })}
      emptyMessage='No terms configured'
    />
  )
  expect(
    await screen.findByRole('button', { name: 'View document' })
  ).toHaveAttribute('href', 'https://example.com/terms')
})

it('distinguishes an empty configured document from a failed request', async () => {
  renderContent(
    <LegalDocument
      title='Terms'
      queryKey='terms'
      fetchDocument={async () => ({ success: true, data: '' })}
      emptyMessage='No terms configured'
    />
  )
  expect(await screen.findByText('No terms configured')).toBeVisible()
  expect(
    screen.queryByRole('button', { name: 'Retry' })
  ).not.toBeInTheDocument()
})
