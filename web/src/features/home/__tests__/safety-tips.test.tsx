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
import { act, cleanup, render, screen } from '@testing-library/react'
import i18next from 'i18next'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import en from '@/i18n/locales/en.json'
import zh from '@/i18n/locales/zh.json'

import { SafetyTips } from '../components/safety-tips'
import { RIVER_SAFETY_TIP_KEYS } from '../safety-tips'

let reduceMotion = false
beforeEach(async () => {
  reduceMotion = false
  vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
    matches: reduceMotion && query === '(prefers-reduced-motion: reduce)',
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: () => false,
  }))
  i18next.addResourceBundle('en', 'translation', en.translation, true, true)
  i18next.addResourceBundle('zhCN', 'translation', zh.translation, true, true)
  await i18next.changeLanguage('en')
  vi.useFakeTimers()
})

afterEach(async () => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  await i18next.changeLanguage('en')
})

it('types each character and waits exactly eight seconds after the completed tip before starting the next', () => {
  render(<SafetyTips />)
  const visible = screen.getByTestId('safety-tip-typing')
  const first = RIVER_SAFETY_TIP_KEYS[0]
  expect(visible.textContent).toBe('')
  act(() => vi.advanceTimersByTime(28))
  expect(visible).toHaveTextContent(first[0])
  for (let index = 1; index < [...first].length; index++) {
    act(() => vi.advanceTimersByTime(28))
  }
  expect(visible).toHaveTextContent(first)
  act(() => vi.advanceTimersByTime(7999))
  expect(visible).toHaveTextContent(first)
  act(() => vi.advanceTimersByTime(1))
  expect(visible.textContent).toBe('')
  act(() => vi.advanceTimersByTime(28))
  expect(visible.textContent).toBe(RIVER_SAFETY_TIP_KEYS[1][0])
})

it.each(['en', 'zhCN'])(
  'renders only the tip without a counter or playback controls in %s',
  async (language) => {
    await act(async () => {
      await i18next.changeLanguage(language)
    })
    render(<SafetyTips />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.queryByText(/\d+\s*\/\s*20/)).not.toBeInTheDocument()
  }
)

it.each(['en', 'zhCN'])(
  'offers twenty distinct complete tips and wraps to the first one in %s with reduced motion',
  async (language) => {
    reduceMotion = true
    await act(async () => {
      await i18next.changeLanguage(language)
    })
    render(<SafetyTips />)
    expect(RIVER_SAFETY_TIP_KEYS).toHaveLength(20)
    const messages: string[] = []
    for (let index = 0; index < 20; index++) {
      const message = screen.getByTestId('safety-tip-typing').textContent || ''
      expect(message).not.toBe('')
      if (language === 'zhCN') expect(message).toMatch(/[\u4e00-\u9fff]/)
      messages.push(message)
      act(() => vi.advanceTimersByTime(8000))
    }
    expect(new Set(messages).size).toBe(20)
    expect(screen.getByTestId('safety-tip-typing')).toHaveTextContent(
      messages[0]
    )
    act(() => vi.advanceTimersByTime(7999))
    expect(screen.getByTestId('safety-tip-typing')).toHaveTextContent(
      messages[0]
    )
    act(() => vi.advanceTimersByTime(1))
    expect(screen.getByTestId('safety-tip-typing')).toHaveTextContent(
      messages[1]
    )
  }
)

it('restarts in Simplified Chinese when the interface language changes during typing', async () => {
  render(<SafetyTips />)
  act(() => vi.advanceTimersByTime(28))
  await act(async () => {
    await i18next.changeLanguage('zhCN')
  })
  expect(screen.getByRole('region', { name: '接入安全小贴士' })).toBeVisible()
  expect(screen.getByTestId('safety-tip-typing').textContent).toBe('')
  act(() => vi.advanceTimersByTime(28))
  expect(screen.getByTestId('safety-tip-typing').textContent).toBe('为')
})

it('cancels the pending animation timer when the tips leave the page', () => {
  const view = render(<SafetyTips />)
  view.unmount()
  expect(vi.getTimerCount()).toBe(0)
})
