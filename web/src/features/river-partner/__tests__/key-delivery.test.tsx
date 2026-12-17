import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { it, expect, vi } from 'vitest'

import { KeyDelivery } from '../KeyDelivery'

function delivery() {
  return {
    view: {
      actor: { Role: 'owner', Agency: 1, UserID: 1, Customer: '' },
      gateway: 'https://example.invalid/',
      site: '',
      events: [],
      endpoints: { alpha: ['/v1/responses'] },
    },
    customer: 'Test customer',
    names: ['Development'],
    keys: ['fixture-value-one'],
    models: ['alpha', 'beta'],
    rotated: false,
    close: vi.fn(),
  }
}

it('masks a newly issued key, identifies the customer and reveals only on request', async () => {
  const user = userEvent.setup()
  const props = delivery()
  render(<KeyDelivery {...props} />)
  const dialog = screen.getByRole('dialog', {
    name: 'API Key created successfully',
  })
  expect(dialog).toHaveTextContent(props.customer)
  expect(dialog).toHaveTextContent('Development')
  expect(screen.getByRole('alert')).toHaveTextContent('Save your API key now')
  expect(dialog).not.toHaveTextContent(props.keys[0])
  const reveal = screen.getByRole('button', { name: 'Reveal API key' })
  reveal.focus()
  await user.keyboard('{Enter}')
  expect(screen.getByText(props.keys[0])).toHaveClass('break-all')
  await user.click(screen.getByRole('button', { name: 'Hide API key' }))
  expect(dialog).not.toHaveTextContent(props.keys[0])
})

it('resets disclosure on key change and tracks only successful copies by key', async () => {
  const user = userEvent.setup()
  const props = delivery()
  render(
    <KeyDelivery
      {...props}
      keys={[...props.keys, 'fixture-value-two']}
      names={['Development', 'Production']}
    />
  )
  await user.click(screen.getByRole('button', { name: 'Reveal API key' }))
  const select = screen.getByRole('combobox', { name: 'API Key Name' })
  await user.selectOptions(select, '1')
  expect(screen.queryByText('fixture-value-two')).toBeNull()
  expect(screen.queryByText(props.keys[0])).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Copy API key' }))
  expect(await navigator.clipboard.readText()).toBe('fixture-value-two')
  expect(
    screen.getByRole('option', { name: /Production.*Copied/ })
  ).toBeInTheDocument()
  expect(
    screen.queryByRole('option', { name: /Development.*Copied/ })
  ).toBeNull()
  await user.selectOptions(select, '0')
  await user.click(
    screen.getByRole('button', {
      name: 'Copy connection details (includes API key)',
    })
  )
  expect(await navigator.clipboard.readText()).toBe(
    ['https://example.invalid/v1', props.keys[0], 'alpha, beta'].join('\n')
  )
})

it('keeps connection examples collapsed and excludes the key when expanded', async () => {
  const user = userEvent.setup()
  const props = delivery()
  render(<KeyDelivery {...props} />)
  const toggle = screen.getByRole('button', { name: 'Connection guide' })
  expect(toggle).toHaveAttribute('aria-expanded', 'false')
  expect(screen.queryByRole('combobox', { name: 'Client' })).toBeNull()
  await user.click(toggle)
  expect(toggle).toHaveAttribute('aria-expanded', 'true')
  fireEvent.change(screen.getByRole('combobox', { name: 'Client' }), {
    target: { value: 'Codex' },
  })
  expect(screen.getByText(/model_provider/)).toBeVisible()
  expect(screen.getByRole('dialog')).not.toHaveTextContent(props.keys[0])
})

it('requires intentional dismissal on Escape and retains the key on cancel', async () => {
  const user = userEvent.setup()
  const props = delivery()
  render(<KeyDelivery {...props} rotated models={[]} />)
  expect(
    screen.getByRole('dialog', { name: 'API key rotated' })
  ).toHaveTextContent('No available models')
  await user.keyboard('{Escape}')
  const confirm = await screen.findByRole('alertdialog')
  expect(props.close).not.toHaveBeenCalled()
  await user.click(within(confirm).getByRole('button', { name: 'Cancel' }))
  await user.click(screen.getByRole('button', { name: 'Reveal API key' }))
  expect(screen.getByText(props.keys[0])).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'I have saved my keys' }))
  expect(props.close).toHaveBeenCalledOnce()
})

it('keeps a long key available for manual copying after a failed copy', async () => {
  const user = userEvent.setup()
  const props = delivery()
  const secret = 'test'.repeat(64)
  const error = vi
    .spyOn(navigator.clipboard, 'writeText')
    .mockRejectedValue(new Error('blocked'))
  const orig = Object.getOwnPropertyDescriptor(document, 'execCommand')
  Object.defineProperty(document, 'execCommand', {
    value: () => false,
    configurable: true,
  })
  try {
    render(<KeyDelivery {...props} keys={[secret]} />)
    await user.click(screen.getByRole('button', { name: 'Copy API key' }))
    expect(
      await screen.findByText(
        'Copy failed. Reveal the key and copy it manually.'
      )
    ).toBeVisible()
    expect(screen.queryByText(secret)).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Reveal API key' }))
    expect(screen.getByText(secret)).toBeVisible()
  } finally {
    error.mockRestore()
    if (orig) Object.defineProperty(document, 'execCommand', orig)
    else Reflect.deleteProperty(document, 'execCommand')
  }
})

it('warns before discarding the rest of a batch and allows explicit dismissal', async () => {
  const user = userEvent.setup()
  const props = delivery()
  render(
    <KeyDelivery
      {...props}
      keys={[...props.keys, 'fixture-value-two']}
      names={['Development', 'Production']}
    />
  )
  await user.click(screen.getByRole('button', { name: 'Copy API key' }))
  await user.click(screen.getByRole('button', { name: 'I have saved my keys' }))
  expect(props.close).not.toHaveBeenCalled()
  const confirm = await screen.findByRole('alertdialog')
  await user.click(
    within(confirm).getByRole('button', { name: 'Close anyway' })
  )
  expect(props.close).toHaveBeenCalledOnce()
})
