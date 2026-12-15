import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'
import { useAuthStore } from '@/stores/auth-store'

import { UsersMutateDrawer } from '../users-mutate-drawer'
import { UsersProvider } from '../users-provider'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  useAuthStore.getState().auth.reset()
})

function show(role: number) {
  useAuthStore.getState().auth.setUser({ id: 1, username: 'operator', role })
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const actor = { Role: 'platform', UserID: 1 }
  client.setQueryData(['river', 1, 'identity'], actor)
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url === '/api/verify/methods') {
      return {
        data: {
          success: true,
          data: {
            scope: 'river.write',
            methods: [{ method: '2fa', available: true }],
            oauth_providers: [],
            password_encryption_enabled: false,
          },
        },
      }
    }
    return { data: { success: true, data: [] } }
  })
  let attempt = 0
  const post = vi.spyOn(api, 'post').mockImplementation(async (url, body) => {
    if (url === '/api/user/') {
      return { data: { success: true, data: { id: 45 } } }
    }
    if (url === '/api/river/console') {
      const action = JSON.parse(String(body)).Action
      if (action.Op === 'agency') {
        if (++attempt === 1) {
          return { data: { success: false, message: 'Conflicting operation' } }
        }
        return { data: { success: true, data: { agency: 9 } } }
      }
      return {
        data: {
          success: true,
          data: {
            actor,
            plans: [],
            routes: [{ Group: 'vip', Models: ['alpha'] }],
            tiered: [],
          },
        },
      }
    }
    return {
      data: {
        success: true,
        data: {
          proof_token: 'verified',
          method: '2fa',
          scope: 'river.write',
          expires_at: Math.floor(Date.now() / 1000) + 60,
        },
      },
    }
  })
  const close = vi.fn()
  render(
    <QueryClientProvider client={client}>
      <UsersProvider>
        <UsersMutateDrawer open onOpenChange={close} />
      </UsersProvider>
    </QueryClientProvider>
  )
  return { post, close }
}
it('offers reseller without administrator privileges and clears the policy on switching back', async () => {
  show(10)
  await userEvent.click(screen.getByRole('combobox', { name: /Role/ }))
  expect(screen.queryByRole('option', { name: 'Admin' })).toBeNull()
  await userEvent.click(await screen.findByRole('option', { name: 'Reseller' }))
  expect(await screen.findByLabelText('Reseller name')).toBeRequired()
  expect(screen.queryByLabelText('Select a platform user')).toBeNull()
  await userEvent.click(screen.getByRole('combobox', { name: /Role/ }))
  await userEvent.click(screen.getByRole('option', { name: 'Common User' }))
  expect(screen.queryByLabelText('Reseller name')).toBeNull()
})
it('creates only a native user and retries the verified owner binding without creating a second account', async () => {
  const { post, close } = show(100)
  await userEvent.type(screen.getByLabelText('Username'), 'partner')
  await userEvent.type(screen.getByLabelText('Password'), 'Example1234')
  await userEvent.click(screen.getByRole('combobox', { name: /Role/ }))
  await userEvent.click(await screen.findByRole('option', { name: 'Reseller' }))
  await userEvent.selectOptions(
    await screen.findByLabelText('Channel group'),
    'vip'
  )
  await userEvent.click(screen.getByRole('button', { name: 'Select all' }))
  for (let i = 0; i < 2; i++) {
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await userEvent.type(
      await screen.findByLabelText('Authenticator code or backup code'),
      '123456'
    )
    await userEvent.click(screen.getByRole('button', { name: 'Verify' }))
    if (!i) await screen.findByText(/Account created/)
  }
  await waitFor(() => expect(close).toHaveBeenCalledWith(false))
  const creates = post.mock.calls.filter(([url]) => url === '/api/user/')
  expect(creates).toHaveLength(1)
  expect(creates[0][1]).toMatchObject({ role: 1 })
  const attempts = post.mock.calls.filter(
    ([url, body]) =>
      url === '/api/river/console' &&
      JSON.parse(String(body)).Action.Op === 'agency'
  )
  expect(attempts).toHaveLength(2)
  expect(attempts[0][1]).toEqual(attempts[1][1])
  expect(JSON.parse(String(attempts[1][1])).Action).toMatchObject({
    UserID: 45,
    Name: 'partner',
    Group: 'vip',
    Models: ['alpha'],
  })
  expect(attempts[1][2]).toMatchObject({ singleUseAuthorization: true })
})
