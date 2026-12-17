import { useTranslation } from 'react-i18next'

import { toIntlLocale } from '@/i18n/languages'
import { formatUnitPrice } from '@/lib/currency'

// Both the ledger amount and the site exchange rate arrive in millionths.
// Always start from USD, independent of the global single-currency display mode.
export function useCustomerMoney(exchange?: number) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const rate =
    exchange && Number.isSafeInteger(exchange) && exchange > 0
      ? exchange / 1e6
      : null
  const yuan = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'CNY',
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  const usd = (amount: number) => {
    const formatted = formatUnitPrice(Math.abs(amount) / 1e6, 'USD', locale)
    return amount < 0 ? `-${formatted}` : formatted
  }
  const cny = (amount: number) => {
    if (!rate || !Number.isFinite(amount)) return ''
    const value = (Math.abs(amount) / 1e6) * rate
    const formatted =
      value > 0 && value < 1
        ? formatUnitPrice(value, 'CNY', locale)
        : yuan.format(value)
    return amount < 0 ? `-${formatted}` : formatted
  }
  const text = (amount: number) => {
    const equivalent = cny(amount)
    return equivalent ? `${usd(amount)} ≈ ${equivalent}` : usd(amount)
  }
  const rateLabel = rate
    ? t('Current exchange rate: 1 USD = {{rate}} {{currency}}', {
        rate: new Intl.NumberFormat(locale, {
          maximumFractionDigits: 6,
        }).format(rate),
        currency: 'CNY',
      })
    : t('CNY exchange rate unavailable')
  return { usd, cny, text, rateLabel }
}
