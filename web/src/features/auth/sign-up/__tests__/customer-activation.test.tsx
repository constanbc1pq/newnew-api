import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { AxiosError } from 'axios'
import { toast } from 'sonner'
import { afterEach, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'
import { useAuthStore } from '@/stores/auth-store'

import { CustomerActivation } from '../components/customer-activation'

vi.mock('@/hooks/use-status', () => ({
  useStatus: () => ({ status: {} }),
}))

const originalAdapter = api.defaults.adapter

afterEach(() => {
  api.defaults.adapter = originalAdapter
  useAuthStore.getState().auth.reset()
})

function requestCode() {
  useAuthStore.getState().auth.reset()
  const open = vi
    .spyOn(XMLHttpRequest.prototype, 'open')
    .mockImplementation(() => {
      throw new Error('Unexpected network request')
    })
  render(<CustomerActivation invite={'a'.repeat(64)} />)
  fireEvent.change(screen.getByLabelText('Email'), {
    target: { value: 'customer@example.com' },
  })
  fireEvent.click(
    screen.getByRole('button', { name: 'Send verification code' })
  )
  return open
}

it('lets a signed-out customer send, resend and activate without refreshing a session', async () => {
  const steps: string[] = []
  api.defaults.adapter = async (config) => {
    expect(config.url).toBe('/api/river/activate')
    expect(config.headers.get('X-River-Console')).toBe('1')
    expect(config.headers.has('Authorization')).toBe(false)
    steps.push(JSON.parse(config.data).Step)
    return {
      config,
      status: 200,
      statusText: 'OK',
      headers: {},
      data: {
        success: true,
        data: { username: 'customer', agency: 'Team', customer: 'Client' },
      },
    }
  }
  const open = requestCode()
  await waitFor(() => expect(steps).toEqual(['send']))
  fireEvent.click(await screen.findByRole('button', { name: 'Resend code' }))
  const activate = screen.getByRole('button', {
    name: 'Activate customer account',
  })
  await waitFor(() => expect(activate).toBeEnabled())
  for (const [label, value] of [
    ['Verification code', '12345678'],
    ['Password', 'Example-test-123'],
    ['Confirm password', 'Example-test-123'],
  ]) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
  }
  fireEvent.click(activate)
  expect(await screen.findByRole('status')).toHaveTextContent(
    'Account activated'
  )
  expect(steps).toEqual(['send', 'send', 'activate'])
  expect(open).not.toHaveBeenCalled()
})

it('shows a rejected invitation without refreshing or replaying a public request', async () => {
  const notify = vi.spyOn(toast, 'error').mockReturnValue('error')
  let attempts = 0
  api.defaults.adapter = async (config) => {
    attempts++
    throw new AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, undefined, {
      data: { success: false, message: 'Invitation expired' },
      status: 401,
      statusText: 'Unauthorized',
      headers: {},
      config,
    })
  }
  const open = requestCode()
  await waitFor(() => expect(notify).toHaveBeenCalled())
  expect(notify.mock.calls.map(([message]) => message)).toEqual([
    'Invitation expired',
  ])
  expect(attempts).toBe(1)
  expect(open).not.toHaveBeenCalled()
})
