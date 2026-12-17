import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Dialog } from '@/components/dialog'
import { ErrorState } from '@/components/error-state'
import { LoadingState } from '@/components/loading-state'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from '@/components/ui/table'
import type { ParsedTier } from '@/features/pricing/lib/billing-expr'
import { toIntlLocale } from '@/i18n/languages'
import { formatUnitPrice } from '@/lib/currency'
import { formatNumber } from '@/lib/format'

import { sendRiver } from './api'
import { validRetailRate } from './lib/actions'
import {
  priceColumns,
  priceTiers,
  type RetailQuote,
} from './lib/retail-preview'

type Props = {
  agency: number
  name?: string
  models: string[]
  rate: string
  onClose: () => void
  onApply: (rate: string) => void
}

function Amount({ value, exchange }: { value: number; exchange: number }) {
  const { i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  return (
    <div className='grid gap-0.5 text-end tabular-nums'>
      <span>{formatUnitPrice(value, 'USD', locale)}</span>
      {exchange > 0 && (
        <span className='text-muted-foreground' data-table-text='secondary'>
          {formatUnitPrice(value * exchange, 'CNY', locale)}
        </span>
      )}
    </div>
  )
}

function TierName({ tier }: { tier: ParsedTier }) {
  const { t } = useTranslation()
  const condition =
    tier.conditionText ||
    tier.conditions
      .map((rule) =>
        [
          { len: t('Input length'), p: t('Input'), c: t('Output') }[rule.var],
          rule.op,
          formatNumber(rule.value),
        ].join(' ')
      )
      .join(' · ')
  return (
    <div
      className='text-muted-foreground whitespace-normal'
      data-table-text='secondary'
    >
      {[
        tier.label,
        condition,
        tier.conditional ? t('Request multipliers may apply') : '',
      ]
        .filter(Boolean)
        .join(' · ')}
    </div>
  )
}

function PriceTable({
  quote,
  rate,
  profit,
}: {
  quote: RetailQuote
  rate: number
  profit: boolean
}) {
  const { t } = useTranslation()
  const rows = useMemo(
    () => quote.rows.map((row) => ({ ...row, tiers: priceTiers(row) })),
    [quote]
  )
  const tiers = rows.flatMap((row) => row.tiers)
  const columns = priceColumns(tiers)
  const breakdown = profit
    ? [t('Retail price'), t('Purchase price'), t('Gross profit')]
    : [t('Retail price')]
  return (
    <div className='min-w-0 overflow-hidden rounded-lg border'>
      <Table aria-label={t('Customer retail prices')}>
        <TableHeader className='bg-muted/50'>
          <TableRow>
            <TableHead className='min-w-44'>{t('Model')}</TableHead>
            {profit && <TableHead>{t('Price type')}</TableHead>}
            {columns.map((col) => (
              <TableHead key={col.key} className='text-end'>
                {t(col.shortLabel)}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            if (!row.tiers.length || row.factor === undefined) {
              const missing = row.expression
                ? t('Dynamic price varies by request')
                : t('Price not configured')
              return (
                <TableRow key={row.name}>
                  <TableCell>{row.name}</TableCell>
                  <TableCell
                    colSpan={columns.length + Number(profit)}
                    className='text-muted-foreground whitespace-normal'
                  >
                    {row.unavailable ? t('Model unavailable') : missing}
                  </TableCell>
                </TableRow>
              )
            }
            const factor = row.factor
            return row.tiers.flatMap((tier, index) =>
              breakdown.map((label, line) => {
                const multiplier = factor * [rate, 1, rate - 1][line]
                const fixed = tier.fixedPrice
                return (
                  <TableRow
                    key={[row.name, index, line].join(':')}
                    className={line ? 'bg-muted/25' : undefined}
                  >
                    {line === 0 && (
                      <TableCell
                        rowSpan={breakdown.length}
                        className='max-w-64 wrap-anywhere whitespace-normal'
                      >
                        <div className='font-semibold'>{row.name}</div>
                        <TierName tier={tier} />
                      </TableCell>
                    )}
                    {profit && <TableCell>{label}</TableCell>}
                    {fixed !== undefined ? (
                      <TableCell colSpan={columns.length}>
                        <div className='flex items-center justify-end gap-4'>
                          {tier.imageCount ? t('Per image') : t('Per request')}
                          <Amount
                            value={fixed * multiplier}
                            exchange={quote.exchange}
                          />
                        </div>
                      </TableCell>
                    ) : (
                      columns.map((col) => {
                        const price = col.field ? tier[col.field] : undefined
                        return (
                          <TableCell
                            key={col.key}
                            className='min-w-28 text-end'
                          >
                            {typeof price === 'number' ? (
                              <Amount
                                value={price * multiplier}
                                exchange={quote.exchange}
                              />
                            ) : (
                              '—'
                            )}
                          </TableCell>
                        )
                      })
                    )}
                  </TableRow>
                )
              })
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}

export function RetailPreview({
  agency,
  name,
  models,
  rate,
  onApply,
  onClose,
}: Props) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState(rate)
  const [profit, setProfit] = useState(false)
  const valid = validRetailRate(draft)
  const query = useQuery({
    queryKey: ['river', agency, 'retailPreview', models],
    gcTime: 0,
    refetchOnWindowFocus: false,
    retry: false,
    queryFn: ({ signal }) =>
      sendRiver<RetailQuote>(
        JSON.stringify({
          Agency: agency,
          Action: { Op: 'retailPreview', Models: models },
        }),
        undefined,
        signal
      ),
  })
  const data = query.data
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={t('Customer retail prices')}
      description={[
        name,
        valid && `${draft}×`,
        data && t('{{count}} models', { count: data.rows.length }),
      ]
        .filter(Boolean)
        .join(' · ')}
      contentClassName='sm:max-w-6xl'
      bodyClassName='grid grid-cols-1 gap-4 text-sm'
      footer={
        <>
          <Button type='button' variant='outline' onClick={onClose}>
            {t('Back to editing')}
          </Button>
          <Button
            type='button'
            disabled={!valid || !data?.rows.length || query.isError}
            onClick={() => onApply(draft)}
          >
            {t('Apply multiplier')}
          </Button>
        </>
      }
    >
      <div className='flex flex-wrap items-center gap-2'>
        <label className='flex items-center gap-2 font-medium'>
          {t('Trial multiplier')}
          <Input
            className='w-28'
            type='number'
            min={1}
            max={100}
            step={0.0001}
            value={draft}
            aria-invalid={!valid}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.preventDefault()
            }}
          />
        </label>
        {['1.5', '2', '2.5', '3'].map((v) => (
          <Button
            key={v}
            type='button'
            size='sm'
            aria-pressed={Number(v) === Number(draft)}
            variant={Number(v) === Number(draft) ? 'secondary' : 'outline'}
            onClick={() => setDraft(v)}
          >
            {v}×
          </Button>
        ))}
        <label className='ms-auto flex items-center gap-2'>
          <Switch checked={profit} onCheckedChange={setProfit} />
          {t('Show purchase prices and profit')}
        </label>
      </div>
      {!valid && (
        <p role='alert' className='text-destructive'>
          {t(
            'Enter a retail multiplier from 1 to 100 with up to 4 decimal places.'
          )}
        </p>
      )}
      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState onRetry={() => void query.refetch()} />}
      {data && !query.isError && valid && (
        <>
          <div className='flex flex-wrap items-center justify-between gap-2 text-sm'>
            <span>
              {t('Per 1M tokens unless otherwise specified')} ·{' '}
              {data.exchange > 0
                ? t('USD 1 ≈ CNY {{rate}}', { rate: data.exchange })
                : t('CNY exchange rate unavailable')}
            </span>
            {profit && (
              <span className='font-medium tabular-nums'>
                {t('Gross margin')}{' '}
                {formatNumber((1 - 1 / Number(draft)) * 100)}%
              </span>
            )}
          </div>
          {data.rows.length ? (
            <PriceTable quote={data} rate={Number(draft)} profit={profit} />
          ) : (
            <p>{t('No available models')}</p>
          )}
          <div className='text-muted-foreground grid gap-1 text-xs leading-relaxed'>
            <p>
              {t(
                'USD is used for billing. CNY is for reference. This multiplier applies to new credit only.'
              )}
            </p>
            <p>
              {t(
                'Cache prices apply when supported. A dash means no separate price. Actual charges depend on usage and request rules.'
              )}
            </p>
            {profit && (
              <p>
                {t(
                  'Estimated gross margin excludes discounts, fees and rounding. Free items have no margin.'
                )}
              </p>
            )}
          </div>
        </>
      )}
    </Dialog>
  )
}
