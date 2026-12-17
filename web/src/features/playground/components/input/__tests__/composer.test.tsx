import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'

import { TooltipProvider } from '@/components/ui/tooltip'

import { DEFAULT_CONFIG, DEFAULT_PARAMETER_ENABLED } from '../../../constants'
import { PlaygroundInput } from '../playground-input'

function renderComposer(generating = false) {
  render(
    <TooltipProvider>
      <PlaygroundInput
        config={DEFAULT_CONFIG}
        parameterEnabled={DEFAULT_PARAMETER_ENABLED}
        disabled={generating}
        isGenerating={generating}
        models={[{ label: 'Chat', value: 'chat' }]}
        modelValue='chat'
        groups={[]}
        groupValue=''
        onClearMessages={vi.fn()}
        onConfigChange={vi.fn()}
        onParameterEnabledChange={vi.fn()}
        onModelChange={vi.fn()}
        onSubmit={vi.fn()}
        onStop={vi.fn()}
      />
    </TooltipProvider>
  )
}

it('keeps a new chat at normal contrast while clear and send are disabled', async () => {
  const user = userEvent.setup()
  renderComposer()
  const input = screen.getByRole('textbox')
  const group = input.closest('[data-slot="input-group"]')
  const clear = screen.getByRole('button', { name: 'Clear chat history' })
  const send = screen.getAllByRole('button', { name: /^Send/ })
  expect(input).toBeEnabled()
  expect(clear).toBeDisabled()
  for (const button of send) {
    expect(button).toBeDisabled()
  }
  await user.type(input, 'Hello')
  expect(input).toHaveFocus()
  expect(clear).toBeDisabled()
  for (const button of send) {
    expect(button).toBeEnabled()
  }
  expect(group).not.toHaveClass('has-disabled:opacity-50')
  expect(group).not.toHaveClass('has-disabled:bg-input/50')
  expect(group).not.toHaveClass('dark:has-disabled:bg-input/80')
})

it('keeps stop available while the textarea is disabled during generation', () => {
  renderComposer(true)
  expect(screen.getByRole('textbox')).toBeDisabled()
  for (const button of screen.getAllByRole('button', { name: /^Stop/ })) {
    expect(button).toBeEnabled()
  }
})
