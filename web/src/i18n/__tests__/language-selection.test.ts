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
import { afterEach, describe, expect, test, vi } from 'vitest'

import {
  convertDetectedLanguage,
  INTERFACE_LANGUAGE_OPTIONS,
  normalizeInterfaceLanguage,
  LANGUAGE_PREFERENCE_KEY,
  readInterfaceLanguagePreference,
  rememberInterfaceLanguage,
  toIntlLocale,
} from '../languages'

afterEach(() => {
  localStorage.clear()
  vi.restoreAllMocks()
})

describe('River interface language selection', () => {
  test('offers only English and Simplified Chinese', () => {
    expect(INTERFACE_LANGUAGE_OPTIONS.map((language) => language.code)).toEqual(
      ['en', 'zhCN']
    )
  })

  test.each(['zh', 'zh-CN', 'zh_Hans', 'ZH_cn', 'zhTW', 'zh-Hant-TW', 'en-CN'])(
    'selects Simplified Chinese for the Chinese locale or region %s',
    (value) => {
      expect(convertDetectedLanguage(value)).toBe('zhCN')
    }
  )

  test.each(['en', 'en-GB', 'fr-FR', 'ja', 'ru', 'vi', 'not-a-locale'])(
    'falls back to English for the unsupported locale %s',
    (value) => {
      expect(convertDetectedLanguage(value)).toBe('en')
    }
  )

  test.each(['zhCN', 'zh-CN', 'ZH_cn', 'zhTW'])(
    'normalizes the saved Chinese preference %s',
    (value) => {
      expect(normalizeInterfaceLanguage(value)).toBe('zhCN')
    }
  )

  test('does not offer legacy languages as current interface preferences', () => {
    expect(normalizeInterfaceLanguage('fr')).toBe('en')
    expect(normalizeInterfaceLanguage(null)).toBe('en')
  })

  test('keeps an explicit English preference ahead of an older Chinese cache', () => {
    localStorage.setItem('i18nextLng', 'zh-CN')
    rememberInterfaceLanguage('en')
    expect(readInterfaceLanguagePreference()).toBe('en')
    expect(localStorage.getItem('i18nextLng')).toBe('zh-CN')
  })

  test('migrates a supported legacy preference without clearing unrelated storage', () => {
    localStorage.setItem('i18nextLng', 'zhTW')
    localStorage.setItem('auth-session', 'preserve')
    expect(readInterfaceLanguagePreference()).toBe('zhCN')
    expect(localStorage.getItem(LANGUAGE_PREFERENCE_KEY)).toBe('zhCN')
    expect(localStorage.getItem('auth-session')).toBe('preserve')
  })

  test('lets navigator detection run when only an unsupported legacy preference exists', () => {
    localStorage.setItem('i18nextLng', 'fr')
    expect(readInterfaceLanguagePreference()).toBeUndefined()
    expect(localStorage.getItem(LANGUAGE_PREFERENCE_KEY)).toBeNull()
  })

  test('continues automatic detection when browser storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('Storage blocked', 'SecurityError')
    })
    expect(readInterfaceLanguagePreference()).toBeUndefined()
  })

  test('detects the browser Chinese region on first visit and updates the HTML language', async () => {
    vi.resetModules()
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['zh-CN'])
    const { default: language } = await import('../config')
    expect(language.resolvedLanguage).toBe('zhCN')
    expect(document.documentElement.lang).toBe('zh-CN')
    expect(localStorage.getItem(LANGUAGE_PREFERENCE_KEY)).toBeNull()
  })

  test('restores a manual choice before browser region detection after a reload', async () => {
    vi.resetModules()
    localStorage.setItem(LANGUAGE_PREFERENCE_KEY, 'en')
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['zh-CN'])
    const { default: language } = await import('../config')
    expect(language.resolvedLanguage).toBe('en')
    await language.changeLanguage('zhCN')
    expect(document.documentElement.lang).toBe('zh-CN')
  })

  test('keeps all legacy Intl conversions valid without enabling their UI locales', () => {
    for (const [value, expected] of [
      ['zhCN', 'zh-CN'],
      ['zhTW', 'zh-TW'],
      ['en', 'en'],
      ['fr', 'fr'],
      ['ja', 'ja'],
      ['ru', 'ru'],
      ['vi', 'vi'],
    ]) {
      expect(toIntlLocale(value)).toBe(expected)
    }
    expect(toIntlLocale('invalid-locale-tag-!')).toBeUndefined()
    expect(toIntlLocale(null)).toBeUndefined()
  })
})
