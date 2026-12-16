import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { formatNumber } from '@/lib/format'

import { Grid } from './Grid'
import { balances, money } from './lib/balances'
import { Statement } from './Statement'
import type { PanelProps } from './types'

export function Reports(props: PanelProps) {
  const { t } = useTranslation()
  const { data, a, offset } = props
  const day = (epoch: number) =>
    new Date((epoch + offset * 60) * 1000).toISOString().slice(0, 10)
  const [today] = useState(() => Math.floor(Date.now() / 1000))
  const [from, setFrom] = useState(() => day(today - 29 * 86400))
  const [to, setTo] = useState(() => day(today))
  const [customer, setCustomer] = useState(
    props.customer || data.actor.Customer
  )
  const role = data.actor.Role
  const isCustomer = role === 'customer'
  const finance = role === 'owner' || role === 'finance'
  const financial = finance || role === 'platform'
  const funds = balances(a, customer)
  const daily = (data.daily ?? []).filter(
    (u) => !customer || customer === u.Customer
  )
  const usage = daily.filter((u) => u.Day >= from && u.Day <= to)
  const orders = Object.values(a.Orders).filter(
    (o) => !customer || o.Customer === customer
  )
  const relevant = orders.filter(
    (o) =>
      day(o.PaidAt || o.Created) >= from && day(o.PaidAt || o.Created) <= to
  )
  const sales = relevant.filter(
    (o) => ['receipt', 'checkout'].includes(o.Kind) && o.PaidAt > 0
  )
  const refunds = relevant.filter(
    (o) => o.Kind === 'refund' && o.Status === 'refunded'
  )
  const pending = orders.filter(
    (o) =>
      [
        'received',
        'submitted',
        'review',
        'awaiting_refund',
        'submitting',
      ].includes(o.Status) || o.Exception
  )
  const retail = usage.reduce((n, u) => n + u.Retail, 0)
  const cost = usage.reduce((n, u) => n + u.Cost, 0)
  const calls = usage.reduce((n, u) => n + u.Calls, 0)
  const images = usage.reduce((n, u) => n + u.Images, 0)
  const received = sales.reduce((n, o) => n + o.Amount, 0)
  const returned = refunds.reduce((n, o) => n + o.Amount, 0)
  const fees = sales.reduce((n, o) => n + o.Fee, 0)
  const lastMonth = daily
    .filter((u) => u.Day >= day(today - 29 * 86400))
    .reduce((n, u) => n + u.Cost, 0)
  const daysLeft = lastMonth ? Math.floor((30 * a.Available) / lastMonth) : null
  const rank = Object.values(a.Customers)
    .filter((c) => !customer || customer === c.ID)
    .map((c) => ({
      c,
      total: usage
        .filter((u) => u.Customer === c.ID)
        .reduce((n, u) => n + u.Retail, 0),
    }))
    .sort((l, r) => r.total - l.total)
  const byModel = new Map<
    string,
    {
      retail: number
      cost: number
      calls: number
      images: number
      input: number
      output: number
      cache: number
    }
  >()
  for (const row of usage) {
    const total = byModel.get(row.Model) ?? {
      retail: 0,
      cost: 0,
      calls: 0,
      input: 0,
      output: 0,
      cache: 0,
      images: 0,
    }
    total.retail += row.Retail
    total.cost += row.Cost
    total.calls += row.Calls
    total.input += row.InputTokens ?? 0
    total.output += row.OutputTokens ?? 0
    total.cache += (row.CacheRead ?? 0) + (row.CacheWrite ?? 0)
    total.images += row.Images
    byModel.set(row.Model, total)
  }
  const overview =
    props.section === 'overview' && !isCustomer && !props.customer
  const totals = usage.reduce(
    (v, row) => ({
      input: v.input + (row.InputTokens ?? 0),
      output: v.output + (row.OutputTokens ?? 0),
      read: v.read + (row.CacheRead ?? 0),
      write: v.write + (row.CacheWrite ?? 0),
    }),
    { input: 0, output: 0, read: 0, write: 0 }
  )
  const balanceLabel = customer ? 'Customer balance' : 'Total customer balance'
  const cards = [
    {
      label: isCustomer ? 'Available balance' : balanceLabel,
      value: money(funds.available),
    },
    { label: 'Retail usage', value: money(retail) },
    { label: 'Calls', value: formatNumber(calls) },
    { label: 'Input tokens', value: formatNumber(totals.input) },
    { label: 'Output tokens', value: formatNumber(totals.output) },
    { label: 'Cache read tokens', value: formatNumber(totals.read) },
    { label: 'Cache creation tokens', value: formatNumber(totals.write) },
    ...(images > 0
      ? [{ label: 'Generated images', value: formatNumber(images) }]
      : []),
  ]
  if (!isCustomer) {
    cards.push({ label: 'Customers', value: formatNumber(rank.length) })
  }
  if (financial) {
    cards.push(
      { label: 'Available procurement', value: money(a.Available) },
      { label: 'Allocated', value: money(funds.allocated) },
      { label: 'Pending checkout', value: money(funds.pending) },
      { label: 'Receipts', value: money(received) },
      { label: 'Cost', value: money(cost) },
      { label: 'Realized gross profit', value: money(retail - cost) },
      { label: 'Fees', value: money(fees) },
      { label: 'Refunds', value: money(returned) }
    )
  }
  return (
    <>
      {isCustomer && (
        <div className='space-y-2'>
          <h2 className='text-xl font-medium'>{a.Brand.Name || a.Name}</h2>
          <p>{a.Brand.Slogan}</p>
          <p>{a.Brand.Home}</p>
          <p>
            {t('Contact')} · {a.Brand.Contact}
          </p>
          <p>{a.Brand.Help}</p>
          <p>{a.Brand.Terms}</p>
          <p>{t('Retail multipliers for new credit')}</p>
          <ul className='flex flex-wrap gap-3'>
            {Object.entries(a.RetailRates ?? {}).map(([model, rate]) => (
              <li key={model}>
                {model} · {rate / 100000000}×
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className='flex flex-wrap items-center gap-2 print:hidden'>
        {!isCustomer && !props.customer && (
          <NativeSelect
            aria-label={t('Customer')}
            value={customer}
            onChange={(e) => setCustomer(e.target.value)}
          >
            <NativeSelectOption value=''>{t('All')}</NativeSelectOption>
            {Object.values(a.Customers).map((c) => (
              <NativeSelectOption key={c.ID} value={c.ID}>
                {c.Name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
        <Input
          type='date'
          className='w-40'
          aria-label={t('Start date')}
          value={from}
          max={to}
          onChange={(e) => setFrom(e.target.value)}
        />
        <Input
          type='date'
          className='w-40'
          aria-label={t('End date')}
          value={to}
          min={from}
          onChange={(e) => setTo(e.target.value)}
        />
        <Button
          variant='outline'
          onClick={() => {
            setFrom(`${day(today).slice(0, 7)}-01`)
            setTo(day(today))
          }}
        >
          {t('This month')}
        </Button>
        {isCustomer && (
          <Button variant='outline' onClick={() => window.print()}>
            {t('Print / Save PDF')}
          </Button>
        )}
        <Button
          variant='outline'
          onClick={() => {
            setFrom(day(today))
            setTo(day(today))
          }}
        >
          {t('Today')}
        </Button>
      </div>
      <p className='hidden print:block'>
        {from} — {to} UTC{offset >= 0 ? '+' : ''}
        {offset / 60}
      </p>
      <div className='grid gap-3 sm:grid-cols-2 xl:grid-cols-4'>
        {cards.map((card) => (
          <div className='rounded-xl border p-4' key={card.label}>
            <p className='text-muted-foreground text-xs'>{t(card.label)}</p>
            <p className='mt-2 text-xl font-semibold tabular-nums'>
              {card.value}
            </p>
          </div>
        ))}
      </div>
      {!overview && (
        <Statement
          offset={offset}
          orders={orders}
          daily={daily}
          from={from}
          to={to}
          financial={financial}
        />
      )}
      {role === 'platform' && (
        <p className='text-muted-foreground text-sm'>
          {t(
            'Reseller gross profit excludes platform costs. Upstream costs pending reconciliation.'
          )}
        </p>
      )}
      {financial && (overview || props.customer) && (
        <div role='status' className='bg-muted rounded-lg p-4'>
          {a.Available <= a.Threshold && (
            <p className='text-destructive'>{t('Low procurement balance')}</p>
          )}
          {daysLeft !== null && (
            <p>
              {t('Estimated days of new sales coverage')} ·{' '}
              {formatNumber(daysLeft)}
            </p>
          )}
          <p>
            {t('Orders requiring attention')} · {formatNumber(pending.length)} ·{' '}
            {t('Review usage')} ·{' '}
            {Object.values(a.Holds).filter((h) => h.Status === 'review').length}
          </p>
          {rank
            .filter(
              (r) =>
                r.c.Daily > 0 &&
                daily
                  .filter((u) => u.Day === day(today) && u.Customer === r.c.ID)
                  .reduce((n, u) => n + u.Retail, 0) >=
                  r.c.Daily * 0.8
            )
            .map((r) => (
              <p key={r.c.ID}>
                {r.c.Name} · {t('Daily budget nearly exhausted')}
              </p>
            ))}
          {rank
            .filter((r) => balances(a, r.c.ID).available <= 0)
            .map((r) => (
              <p key={r.c.ID}>
                {r.c.Name} · {t('Insufficient balance')}
              </p>
            ))}
        </div>
      )}
      {!isCustomer && (
        <Grid
          title='Customer ranking'
          columns={['Customer', 'Retail usage', 'Customer balance']}
          rows={rank.map(({ c, total }) => ({
            id: c.ID,
            actions: role !== 'platform' && (
              <Link
                className='text-primary'
                to='/dashboard/partner/customers/$customerId'
                params={{ customerId: c.ID }}
              >
                {t('Details')}
              </Link>
            ),
            cells: [c.Name, money(total), money(balances(a, c.ID).available)],
          }))}
        />
      )}
      {!overview && (
        <>
          <Grid
            title='Usage by model'
            exportable
            columns={[
              'Model',
              'Calls',
              'Input tokens',
              'Output tokens',
              'Cache tokens',
              ...(images > 0 ? ['Generated images'] : []),
              'Retail usage',
              ...(financial ? ['Cost', 'Realized gross profit'] : []),
            ]}
            rows={Array.from(byModel, ([model, u]) => ({
              id: model,
              cells: [
                model,
                formatNumber(u.calls),
                formatNumber(u.input),
                formatNumber(u.output),
                formatNumber(u.cache),
                ...(images > 0 ? [formatNumber(u.images)] : []),
                money(u.retail),
                ...(financial ? [money(u.cost), money(u.retail - u.cost)] : []),
              ],
            }))}
          />
          <Grid
            title='Daily usage'
            exportable
            columns={[
              'Date',
              'Customer',
              'Model',
              'Calls',
              'Input tokens',
              'Output tokens',
              'Cache tokens',
              ...(images > 0 ? ['Generated images'] : []),
              'Retail usage',
              ...(financial ? ['Cost', 'Realized gross profit'] : []),
            ]}
            rows={usage.map((u) => ({
              id: u.Day + u.Customer + u.Model,
              cells: [
                u.Day,
                a.Customers[u.Customer]?.Name || '',
                u.Model,
                formatNumber(u.Calls),
                formatNumber(u.InputTokens ?? 0),
                formatNumber(u.OutputTokens ?? 0),
                formatNumber((u.CacheRead ?? 0) + (u.CacheWrite ?? 0)),
                ...(images > 0 ? [formatNumber(u.Images)] : []),
                money(u.Retail),
                ...(financial ? [money(u.Cost), money(u.Retail - u.Cost)] : []),
              ],
            }))}
          />
        </>
      )}
    </>
  )
}
