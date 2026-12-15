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
import i18next from 'i18next'
import { afterEach, beforeEach, expect, it } from 'vitest'

import zh from '@/i18n/locales/zh.json'

import dayjs from '../dayjs'
import { formatCompactNumber, formatNumber } from '../format'

beforeEach(() => {
  i18next.addResourceBundle('zhCN', 'translation', zh.translation)
})

afterEach(async () => {
  await i18next.changeLanguage('en')
})

it('follows the interface language for compact numbers and calendar words', async () => {
  await i18next.changeLanguage('zhCN')
  expect(formatCompactNumber(10000)).toBe('1万')
  expect(dayjs('2026-11-09').format('MMMM')).toBe('十一月')
  await i18next.changeLanguage('en')
  expect(formatCompactNumber(10000)).toBe('10K')
  expect(dayjs('2026-11-09').format('MMMM')).toBe('November')
})

it('preserves explicit locale overrides, precision, zero and missing values', async () => {
  await i18next.changeLanguage('zhCN')
  expect(formatCompactNumber(10000, 'en-US')).toBe('10K')
  expect(formatNumber(1.23456)).toBe('1.23')
  expect(formatNumber(0)).toBe('0')
  expect(formatNumber(null)).toBe('-')
})
