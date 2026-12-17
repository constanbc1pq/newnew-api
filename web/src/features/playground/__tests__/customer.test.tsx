import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { expect, it, vi } from 'vitest'

import { api } from '@/lib/api'

import type { PlaygroundInput } from '../components/input/playground-input'
import { Playground } from '../index'

const { view, stream } = vi.hoisted(() => {
  const actor = { Role: 'customer', Customer: 'client', Agency: 1, UserID: 2 }
  const key = {
    Customer: 'client',
    Enabled: true,
    Name: 'Work',
    Mask: '123456',
    TokenID: 7,
    Models: ['chat', 'image'],
  }
  return {
    stream: vi.fn(),
    view: {
      actor,
      agency: {
        Enabled: true,
        Models: ['chat', 'image', 'other', 'blocked'],
        Customers: {
          client: { Enabled: true, Models: ['chat', 'image', 'other'] },
        },
        Keys: {
          work: key,
          extra: {
            ...key,
            Name: 'Extra',
            TokenID: 8,
            Models: ['other', 'blocked'],
          },
          foreign: { ...key, Customer: 'another', TokenID: 9 },
          expired: { ...key, Expires: 1, TokenID: 10 },
          disabled: { ...key, Enabled: false, TokenID: 11 },
          revoked: { ...key, Revoked: true, TokenID: 12 },
          exhausted: { ...key, Limit: 5, Spent: 5, TokenID: 13 },
          image: { ...key, Models: ['image'], TokenID: 14 },
        },
      },
      endpoints: {
        chat: ['/v1/chat/completions'],
        image: ['/v1/images/generations'],
        other: ['/v1/chat/completions'],
        blocked: ['/v1/chat/completions'],
      },
    },
  }
})
vi.mock('@/features/river-partner/api', () => ({
  useRiverIdentity: () => ({ data: view.actor }),
  useRiverView: () => ({ data: view }),
}))
vi.mock('@/lib/api', () => ({
  api: { post: vi.fn(), get: vi.fn() },
  getFreshAuthHeaders: async () => ({}),
}))
vi.mock('sse.js', () => ({
  SSE: class {
    constructor(url: string, options: unknown) {
      stream(url, options)
    }
    addEventListener() {}
    close() {}
    stream() {}
  },
}))
vi.mock('../components/chat/playground-chat', () => ({
  PlaygroundChat: () => null,
}))
vi.mock('../components/input/playground-input', () => ({
  PlaygroundInput: (props: ComponentProps<typeof PlaygroundInput>) => (
    <div>
      <span>{props.models.map((m) => m.value).join(',')}</span>
      <button
        type='button'
        onClick={() => props.onConfigChange('stream', false)}
      >
        Plain
      </button>
      <button type='button' onClick={() => props.onSubmit('Hello')}>
        Send
      </button>
    </div>
  ),
}))
function openPlayground() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Playground />
    </QueryClientProvider>
  )
}
it('requires a choice, filters the models and sends the selected key ID for streaming chat', async () => {
  openPlayground()
  const picker = screen.getByRole('combobox')
  expect(screen.getAllByRole('option')).toHaveLength(3)
  expect(screen.queryByText('Send')).toBeNull()
  fireEvent.change(picker, { target: { value: '7' } })
  expect(screen.getByText('chat')).toBeInTheDocument()
  fireEvent.change(screen.getByRole('combobox'), { target: { value: '8' } })
  expect(screen.getByText('other')).toBeInTheDocument()
  fireEvent.click(screen.getByText('Send'))
  await waitFor(() =>
    expect(stream).toHaveBeenCalledWith(
      '/pg/chat/completions',
      expect.objectContaining({
        headers: expect.objectContaining({ 'X-River-Playground-Key': '8' }),
        payload: expect.stringContaining('"model":"other"'),
      })
    )
  )
  expect(api.get).not.toHaveBeenCalled()
})
it('selects the only usable key for non-streaming chat', async () => {
  view.agency.Keys.extra.Enabled = false
  try {
    vi.mocked(api.post).mockResolvedValueOnce({
      data: { choices: [{ message: { content: 'OK' } }] },
    })
    openPlayground()
    expect(screen.getByRole('combobox')).toHaveValue('7')
    fireEvent.click(screen.getByText('Plain'))
    fireEvent.click(screen.getByText('Send'))
    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith(
        '/pg/chat/completions',
        expect.objectContaining({ model: 'chat' }),
        expect.objectContaining({ headers: { 'X-River-Playground-Key': '7' } })
      )
    )
    expect(vi.mocked(api.post).mock.calls[0]?.[1]).not.toHaveProperty('group')
  } finally {
    view.agency.Keys.extra.Enabled = true
  }
})
