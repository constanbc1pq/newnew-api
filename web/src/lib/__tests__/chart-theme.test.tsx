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
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ThemeManager } from '@visactor/vchart'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  ThemeCustomizationProvider,
  useThemeCustomization,
} from '@/context/theme-customization-provider'
import { ThemeProvider, useTheme } from '@/context/theme-provider'
import { RIVER_THEME_MIGRATION_KEY } from '@/lib/theme-storage'

import { useChartTheme } from '../use-chart-theme'

function ChartThemeFixture() {
  const { themeName, themeReady } = useChartTheme()
  const { setTheme } = useTheme()
  const { setPreset } = useThemeCustomization()
  return (
    <>
      <output aria-label='Chart theme'>
        {themeReady ? themeName : 'loading'}
      </output>
      <button type='button' onClick={() => setTheme('dark')}>
        Dark chart
      </button>
      <button type='button' onClick={() => setPreset('rose-garden')}>
        Rose chart
      </button>
    </>
  )
}

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem(RIVER_THEME_MIGRATION_KEY, '1')
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})
afterEach(() => {
  localStorage.clear()
  vi.restoreAllMocks()
})

describe('Canvas theme follows the interface', () => {
  it('updates the registered chart palette after mode and preset changes', async () => {
    render(
      <ThemeProvider defaultTheme='light'>
        <ThemeCustomizationProvider>
          <ChartThemeFixture />
        </ThemeCustomizationProvider>
      </ThemeProvider>
    )
    await waitFor(() =>
      expect(screen.getByLabelText('Chart theme')).toHaveTextContent(
        'river-river-light'
      )
    )
    const lightName = screen.getByLabelText('Chart theme').textContent ?? ''
    const light = ThemeManager.getTheme(lightName)
    expect(light.background).toBe('transparent')
    expect(light.animationThreshold).toBe(0)
    expect(light.colorScheme?.default).toMatchObject({
      dataScheme: expect.arrayContaining(['#2457F5', '#9BB6FF']),
    })
    fireEvent.click(screen.getByRole('button', { name: 'Dark chart' }))
    await waitFor(() =>
      expect(screen.getByLabelText('Chart theme')).toHaveTextContent(
        'river-river-dark'
      )
    )
    fireEvent.click(screen.getByRole('button', { name: 'Rose chart' }))
    await waitFor(() =>
      expect(screen.getByLabelText('Chart theme')).toHaveTextContent(
        'river-rose-garden-dark'
      )
    )
  })
})
