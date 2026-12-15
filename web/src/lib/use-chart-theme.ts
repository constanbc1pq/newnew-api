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
import { useReducedMotion } from 'motion/react'
import { useEffect, useState } from 'react'

import { useThemeCustomization } from '@/context/theme-customization-provider'
import { useTheme } from '@/context/theme-provider'
import { resolveThemeColor } from '@/lib/theme-color'

let themeManagerPromise: Promise<
  (typeof import('@visactor/vchart'))['ThemeManager']
> | null = null

export function readChartPalette(): string[] {
  const fallback = [
    '#2457F5',
    '#525252',
    '#9BB6FF',
    '#167C49',
    '#8F5B00',
    '#7C66C2',
    '#16858E',
    '#B45A38',
    '#A45482',
    '#7F873A',
  ]
  if (typeof document === 'undefined') return fallback
  const styles = getComputedStyle(document.body)
  return fallback.map((color, index) => {
    const token = `--chart-${index + 1}`
    return styles.getPropertyValue(token).trim()
      ? (resolveThemeColor(token) ?? color)
      : color
  })
}

/** Share the actual Canvas palette with DOM tokens and preset changes. */
export function useChartTheme() {
  const { resolvedTheme } = useTheme()
  const reducedMotion = useReducedMotion()
  const { customization } = useThemeCustomization()
  const themeName = `river-${customization.preset}-${resolvedTheme}-${customization.font}`
  const [activeTheme, setActiveTheme] = useState<{
    name: string
    palette: string[]
  }>()

  useEffect(() => {
    let cancelled = false
    const updateTheme = async () => {
      if (!themeManagerPromise) {
        themeManagerPromise = import('@visactor/vchart').then(
          (m) => m.ThemeManager
        )
      }
      const ThemeManager = await themeManagerPromise
      if (cancelled) return
      const base = ThemeManager.getTheme(
        resolvedTheme === 'dark' ? 'dark' : 'light'
      )
      const colors = base.colorScheme?.default
      const palette =
        colors && !Array.isArray(colors) ? colors.palette : undefined
      const chartPalette = readChartPalette()
      ThemeManager.registerTheme(themeName, {
        ...base,
        name: themeName,
        background: 'transparent',
        animationThreshold: reducedMotion ? 0 : base.animationThreshold,
        fontFamily: getComputedStyle(document.body).fontFamily,
        colorScheme: {
          ...base.colorScheme,
          default: {
            dataScheme: chartPalette,
            palette: {
              ...palette,
              backgroundColor:
                resolveThemeColor('--card') ??
                (resolvedTheme === 'dark' ? '#19191B' : '#FFFFFF'),
              fontColor:
                resolveThemeColor('--foreground') ??
                (resolvedTheme === 'dark' ? '#EDEDED' : '#171717'),
              secondaryFontColor:
                resolveThemeColor('--muted-foreground') ??
                (resolvedTheme === 'dark' ? '#929298' : '#6B6B73'),
              axisLabelFontColor:
                resolveThemeColor('--muted-foreground') ??
                (resolvedTheme === 'dark' ? '#929298' : '#6B6B73'),
              axisGridColor:
                resolveThemeColor('--border') ??
                (resolvedTheme === 'dark' ? '#353539' : '#E3E5E8'),
            },
          },
        },
      })
      ThemeManager.setCurrentTheme(themeName)
      setActiveTheme({ name: themeName, palette: chartPalette })
    }
    void updateTheme()
    return () => {
      cancelled = true
    }
  }, [resolvedTheme, themeName, reducedMotion])

  return {
    resolvedTheme,
    themeName,
    themeReady: activeTheme?.name === themeName,
    chartPalette: activeTheme?.palette,
  }
}
