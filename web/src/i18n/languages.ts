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
export const INTERFACE_LANGUAGE_OPTIONS = [
  { code: 'en', label: 'English' },
  { code: 'zhCN', label: '简体中文' },
] as const

export type InterfaceLanguageCode =
  (typeof INTERFACE_LANGUAGE_OPTIONS)[number]['code']

export function normalizeInterfaceLanguage(
  value?: string | null
): InterfaceLanguageCode {
  return convertDetectedLanguage(value ?? '')
}

/**
 * Map a browser-detected locale onto the interface language codes this project
 * uses with i18next (`zhCN` / `zhTW`).
 *
 * Chinese language tags and Chinese regions use Simplified Chinese in this
 * release. All other regions fall back to English. This uses the browser's
 * locale, not device geolocation or an external IP lookup.
 */
export function convertDetectedLanguage(value: string): InterfaceLanguageCode {
  const lower = value.trim().replaceAll('_', '-').toLowerCase()
  if (
    /^zh(?:-|$)/.test(lower) ||
    lower === 'zhcn' ||
    lower === 'zhtw' ||
    /-(cn|tw|hk|mo)(?:-|$)/.test(lower)
  ) {
    return 'zhCN'
  }
  return 'en'
}

export const LANGUAGE_PREFERENCE_KEY = 'river:interface-language:v1'

/** Only explicit choices are persisted; automatic detection runs on each visit. */
export function rememberInterfaceLanguage(value: string): void {
  try {
    window.localStorage.setItem(
      LANGUAGE_PREFERENCE_KEY,
      normalizeInterfaceLanguage(value)
    )
  } catch {
    // Language switching must remain usable when browser storage is blocked.
  }
}

export function readInterfaceLanguagePreference():
  | InterfaceLanguageCode
  | undefined {
  if (typeof window === 'undefined') return undefined
  try {
    const preferred = window.localStorage.getItem(LANGUAGE_PREFERENCE_KEY)
    if (preferred === 'en' || preferred === 'zhCN') return preferred

    // Preserve supported pre-River preferences without accepting inactive
    // locales or removing unrelated authentication and theme preferences.
    const legacy = window.localStorage.getItem('i18nextLng')
    if (legacy && /^(en(?:-|$)|zh(?:-|$)|zhcn$|zhtw$)/i.test(legacy)) {
      const language = normalizeInterfaceLanguage(legacy)
      rememberInterfaceLanguage(language)
      return language
    }
  } catch {
    // Continue to navigator detection when storage is unavailable.
  }
  return undefined
}

/**
 * Convert an interface language code (the values i18next uses, such as `zhCN` /
 * `zhTW`) into a valid BCP-47 locale tag that the `Intl.*` APIs accept.
 *
 * `new Intl.NumberFormat('zhCN')` throws `RangeError: Invalid language tag`, so
 * any locale derived from `i18n.language` / `i18n.resolvedLanguage` MUST be run
 * through this before it reaches an `Intl` constructor. Unknown values fall back
 * to `undefined`, which makes `Intl` use the runtime default locale.
 */
export function toIntlLocale(value?: string | null): string | undefined {
  if (!value) return undefined
  switch (value) {
    case 'zhCN':
      return 'zh-CN'
    case 'zhTW':
      return 'zh-TW'
    default:
      break
  }
  try {
    return Intl.getCanonicalLocales(value)[0]
  } catch {
    return undefined
  }
}
