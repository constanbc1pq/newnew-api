import { useTranslation } from 'react-i18next'
import { LineChart, Line, XAxis, YAxis, CartesianGrid } from 'recharts'

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartLegend,
  ChartLegendContent,
} from '@/components/ui/chart'

import { money } from './lib/balances'
import type { Order, View } from './types'

type Input = {
  offset: number
  from: string
  to: string
  financial: boolean
  orders: Order[]
  daily: NonNullable<View['daily']>
}
type Point = {
  day: string
  income: number
  retail: number
  cost: number
  profit: number
}

function statement(props: Input) {
  const dayOf = (stamp: number) =>
    new Date((stamp + props.offset * 60) * 1000).toISOString().slice(0, 10)
  let opening = 0,
    added = 0,
    recovered = 0,
    usage = 0
  const rows = new Map<string, Point>()
  function point(day: string) {
    const row = rows.get(day) ?? {
      day,
      income: 0,
      retail: 0,
      cost: 0,
      profit: 0,
    }
    rows.set(day, row)
    return row
  }
  for (const o of props.orders) {
    if (['receipt', 'checkout'].includes(o.Kind) && o.PaidAt) {
      const paid = dayOf(o.PaidAt)
      if (paid >= props.from && paid <= props.to) point(paid).income += o.Amount
      const allocated =
        o.AllocatedAt || (o.Status === 'allocated' ? o.PaidAt : 0)
      if (!allocated) continue
      const day = dayOf(allocated)
      if (day < props.from) opening += o.Amount
      else if (day <= props.to) added += o.Amount
    }
    if (o.Kind === 'credit' && o.AllocatedAt) {
      const day = dayOf(o.AllocatedAt)
      if (day < props.from) opening += o.Amount
      else if (day <= props.to) added += o.Amount
    }
    if (['refund', 'reversal'].includes(o.Kind) && o.FromBalance) {
      const day = dayOf(o.RecoveredAt || o.Created)
      if (day < props.from) opening -= o.Amount
      else if (day <= props.to) recovered += o.Amount
    }
  }
  for (const row of props.daily) {
    if (row.Day < props.from) opening -= row.Retail
    else if (row.Day <= props.to) {
      usage += row.Retail
      const p = point(row.Day)
      p.retail += row.Retail
      p.cost += row.Cost
      p.profit += row.Retail - row.Cost
    }
  }
  return {
    opening,
    added,
    recovered,
    closing: opening + added - recovered - usage,
    rows: [...rows.values()].sort((a, b) => a.day.localeCompare(b.day)),
  }
}
export function Statement(props: Input) {
  const { t } = useTranslation()
  const s = statement(props)
  const config = {
    income: { label: t('Receipts'), color: 'var(--chart-1)' },
    retail: { label: t('Retail usage'), color: 'var(--chart-2)' },
    cost: { label: t('Cost'), color: 'var(--chart-3)' },
    profit: { label: t('Realized gross profit'), color: 'var(--chart-4)' },
  }
  return (
    <div className='space-y-3 rounded-xl border p-4'>
      <p className='text-sm leading-relaxed tabular-nums'>
        {t('Opening balance')} {money(s.opening)} · {t('Credit added')}{' '}
        {money(s.added)} · {t('Recovered')} {money(s.recovered)} ·{' '}
        {t('Closing balance')} {money(s.closing)}
      </p>
      {s.rows.length > 0 && (
        <ChartContainer className='h-56 w-full' config={config}>
          <LineChart data={s.rows}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey='day' tickFormatter={(v: string) => v.slice(5)} />
            <YAxis tickFormatter={money} width={105} />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  formatter={(value, name) => (
                    <span>
                      {configLabel(String(name))} · {money(Number(value))}
                    </span>
                  )}
                />
              }
            />
            <ChartLegend content={<ChartLegendContent />} />
            {Object.entries(config).map(
              ([key, value]) =>
                (props.financial || key === 'retail') && (
                  <Line
                    key={key}
                    dataKey={key}
                    stroke={value.color}
                    strokeWidth={2}
                    isAnimationActive={false}
                  />
                )
            )}
          </LineChart>
        </ChartContainer>
      )}
    </div>
  )
  function configLabel(name: string) {
    return (
      Object.entries(config).find(([key]) => name === key)?.[1].label ?? name
    )
  }
}
