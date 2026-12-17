import { useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { toIntlLocale } from '@/i18n/languages'
import { formatUnitPrice } from '@/lib/currency'

import type { Fields } from './lib/actions'
import { balances } from './lib/balances'
import { methods, rememberCurrency, topUpQuote } from './lib/top-up'
import type { Agency, CustomerAccount } from './types'

type Props = {
  agency: Agency
  customer: CustomerAccount
  values: Fields
  exchange?: number
  set: (key: string, value: string) => void
}

async function screenshot(file: File) {
  if (
    !['image/jpeg', 'image/png'].includes(file.type) ||
    file.size > 10 * 1024 * 1024
  ) {
    throw new Error('Invalid file')
  }
  const bitmap = await createImageBitmap(file)
  try {
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Invalid file')
    for (const size of [1600, 1280, 960]) {
      const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height))
      canvas.width = Math.max(1, Math.round(bitmap.width * scale))
      canvas.height = Math.max(1, Math.round(bitmap.height * scale))
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      const data = canvas.toDataURL('image/jpeg', 0.86).split(',')[1]
      if (data && data.length <= 400000) return data
    }
    throw new Error('Invalid file')
  } finally {
    bitmap.close()
  }
}

export function TopUpFields({
  agency,
  customer,
  values: v,
  exchange,
  set,
}: Props) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const usd = (n: number) => formatUnitPrice(n / 1e6, 'USD', locale)
  const q = topUpQuote(v, customer.Rate, exchange)
  const current = balances(agency, customer.ID).available
  const cny = v.Currency === 'CNY'
  const upload = useRef(0)
  const attach = async (file?: File) => {
    const seq = ++upload.current
    set('Proof', '')
    set('Upload', file ? 'busy' : '')
    if (!file) return
    try {
      const proof = await screenshot(file)
      if (seq !== upload.current) return
      set('Proof', proof)
      set('Upload', '')
    } catch {
      if (seq === upload.current) set('Upload', 'error')
    }
  }
  return (
    <div
      className='col-span-full grid min-w-0 gap-4 text-sm'
      onPaste={(event) => {
        const file = event.clipboardData.files[0]
        if (file) {
          event.preventDefault()
          void attach(file)
        }
      }}
    >
      <div className='grid gap-1.5'>
        <label htmlFor='top-up-amount'>{t('Top-up amount')} *</label>
        <div className='flex items-center gap-2'>
          <Input
            id='top-up-amount'
            type='text'
            inputMode='decimal'
            autoComplete='off'
            required
            maxLength={18}
            value={v.OriginalAmount || ''}
            placeholder='0.00'
            aria-invalid={!!v.OriginalAmount && !q}
            onChange={(e) => set('OriginalAmount', e.target.value)}
          />
          <NativeSelect
            aria-label={t('Currency')}
            value={v.Currency}
            onChange={(e) => {
              const value = e.target.value
              set('Currency', value)
              rememberCurrency(agency.ID, value)
            }}
          >
            <NativeSelectOption value='CNY'>{t('RMB (¥)')}</NativeSelectOption>
            <NativeSelectOption value='USD'>
              {t('Platform USD ($)')}
            </NativeSelectOption>
          </NativeSelect>
        </div>
        {cny &&
          (exchange && exchange > 0 ? (
            <span className='text-muted-foreground text-xs'>
              {t('USD 1 ≈ CNY {{rate}}', { rate: exchange / 1e6 })}
            </span>
          ) : (
            <span role='alert'>{t('CNY exchange rate unavailable')}</span>
          ))}
        {v.OriginalAmount && !q && (!cny || !!exchange) && (
          <span role='alert' className='text-destructive'>
            {t(
              'Enter a positive amount with up to 2 decimals for CNY or 6 for USD.'
            )}
          </span>
        )}
      </div>
      <label className='grid gap-1.5'>
        {t('Payment method')}
        <NativeSelect
          className='w-full'
          value={v.Method}
          onChange={(e) => set('Method', e.target.value)}
        >
          {Object.entries(methods).map(([key, label]) => (
            <NativeSelectOption key={key} value={key}>
              {t(label)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </label>
      <div className='grid gap-1.5'>
        <span>
          {t('Payment receipt')} · {t('Optional')}
        </span>
        <label
          className='bg-muted/30 text-muted-foreground focus-within:ring-ring relative flex min-h-16 cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed p-3 text-center text-xs focus-within:ring-2'
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            void attach(e.dataTransfer.files[0])
          }}
        >
          <input
            type='file'
            accept='image/jpeg,image/png'
            className='sr-only'
            aria-label={t('Payment receipt')}
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void attach(file)
            }}
          />
          {v.Proof && (
            <img
              src={`data:image/jpeg;base64,${v.Proof}`}
              alt={t('Payment receipt')}
              className='max-h-24 max-w-40 object-contain'
            />
          )}
          {v.Upload === 'busy'
            ? t('Loading...')
            : t('Click, paste or drop a JPG or PNG up to 10 MB')}
        </label>
        {v.Upload === 'error' && (
          <span role='alert' className='text-destructive'>
            {t('Invalid file')}
          </span>
        )}
        {(v.Proof || v.Upload) && (
          <Button
            type='button'
            variant='ghost'
            size='sm'
            className='justify-self-end'
            onClick={() => void attach()}
          >
            {t('Remove receipt')}
          </Button>
        )}
      </div>
      <dl
        aria-live='polite'
        className='bg-muted/50 grid gap-2 rounded-xl border p-4 tabular-nums'
      >
        {[
          [t('Customer balance'), usd(current)],
          [t('Top-up amount'), q ? usd(q.retail) : '—'],
          [
            t('Balance after top-up'),
            q && q.cost <= agency.Available ? usd(current + q.retail) : '—',
          ],
          [t('Retail multiplier'), `${customer.Rate / 10000}×`],
          [t('Required procurement'), q ? usd(q.cost) : '—'],
          [
            t('Remaining procurement credit'),
            q && q.cost <= agency.Available
              ? usd(agency.Available - q.cost)
              : usd(agency.Available),
          ],
        ].map(([label, value], index) => (
          <div
            key={label}
            className={
              index === 3
                ? 'flex justify-between gap-2 border-t pt-2'
                : 'flex justify-between gap-2'
            }
          >
            <dt className='text-muted-foreground'>{label}</dt>
            <dd className='font-medium'>{value}</dd>
          </div>
        ))}
      </dl>
      {q && q.cost > agency.Available && (
        <p className='text-destructive' role='alert'>
          {t('Insufficient procurement credit. Add {{amount}} to continue.', {
            amount: usd(q.cost - agency.Available),
          })}
        </p>
      )}
    </div>
  )
}
