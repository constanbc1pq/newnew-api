import { Link } from '@tanstack/react-router'
import {
  ArrowUpRight,
  Building2,
  ChartNoAxesCombined,
  Layers3,
  SlidersHorizontal,
  Users,
  Wallet,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { GroupBadge } from '@/components/group-badge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { TitledCard } from '@/components/ui/titled-card'
import { StatCard } from '@/features/dashboard/components/ui/stat-card'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber } from '@/lib/format'

import { balances, money } from './lib/balances'
import type { PanelProps } from './types'

type Props = Pick<PanelProps, 'a' | 'data'> & {
  pricingAction: ReactNode
  statusAction: ReactNode
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className='min-w-0 space-y-1.5'>
      <dt className='text-muted-foreground text-xs'>{label}</dt>
      <dd className='text-sm font-medium wrap-anywhere tabular-nums'>
        {children}
      </dd>
    </div>
  )
}

export function ResellerDetails({
  a,
  data,
  pricingAction,
  statusAction,
}: Props) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 6 })
  const multiplier = (rate: number) => `${decimal.format(rate / 10000)}×`
  const limit = (n: number) => (n ? formatNumber(n, locale) : t('Unlimited'))
  const usdLimit = (n: number) => (n ? decimal.format(n / 1e6) : t('Unlimited'))
  const account = data.agencies?.find((item) => item.ID === a.ID)
  const funds = balances(a)
  const models = a.Models ?? []
  const metrics = [
    {
      title: t('Available procurement'),
      icon: Wallet,
      tone: 'accent-1',
      value: money(a.Available),
      description: `${t('Pending checkout')} · ${money(funds.pending)}`,
      page: 'orders',
      link: t('Procurement wallet'),
    },
    {
      title: t('Allocated'),
      icon: ChartNoAxesCombined,
      tone: 'accent-2',
      value: money(funds.allocated),
      description: `${t('Customer balance')} · ${money(funds.available)}`,
      page: 'usage',
      link: t('Customer usage'),
    },
    {
      title: t('Customers'),
      icon: Users,
      tone: 'accent-3',
      value: formatNumber(
        account?.Count ??
          Object.values(a.Customers).filter((c) => !c.Transferred).length,
        locale
      ),
      description: `${t('Customer limit')} · ${limit(a.CustomerLimit)}`,
      page: 'customers',
      link: t('End customers'),
    },
  ] as const
  return (
    <div className='@container min-w-0 space-y-4 sm:space-y-5'>
      <section
        aria-label={t('Overview')}
        className='grid min-w-0 grid-cols-1 gap-3 @min-[52rem]:grid-cols-3 @min-[52rem]:gap-4'
      >
        {metrics.map(({ page, link, ...stat }) => (
          <div
            key={page}
            className='bg-card min-w-0 rounded-xl border p-4 sm:p-5'
          >
            <StatCard
              {...stat}
              action={
                <Button
                  size='sm'
                  variant='link'
                  className='text-primary h-auto px-0 py-1 text-xs'
                  render={
                    <Link
                      to='/dashboard/resellers/$page'
                      params={{ page }}
                      search={{ agency: a.ID }}
                    />
                  }
                >
                  {link}
                  <ArrowUpRight aria-hidden='true' />
                </Button>
              }
            />
          </div>
        ))}
      </section>
      <div className='grid min-w-0 gap-4 @min-[44rem]:grid-cols-2 @min-[44rem]:gap-5'>
        <TitledCard
          title={t('Basic Information')}
          icon={<Building2 />}
          iconTone='primary'
          action={statusAction}
          disableHoverEffect
          className='min-w-0'
        >
          <dl className='grid grid-cols-2 gap-x-4 gap-y-5'>
            <Field label={t('User ID')}>{account?.Owner || '—'}</Field>
            <Field label={t('Contact')}>
              {a.Contact?.trim() || t('Not set')}
            </Field>
            <Field label={t('Custom branding')}>
              {a.AllowBrand ? t('Enabled') : t('Disabled')}
            </Field>
            <Field label={t('Independent payments')}>
              {a.AllowPayments ? t('Enabled') : t('Disabled')}
            </Field>
          </dl>
        </TitledCard>
        <TitledCard
          title={t('Wholesale plan')}
          icon={<Layers3 />}
          iconTone='info'
          action={pricingAction}
          disableHoverEffect
          className='min-w-0'
        >
          <dl className='grid grid-cols-2 gap-x-4 gap-y-5'>
            <Field label={t('Name')}>
              {a.Plan === 'Custom' ? t('Custom') : a.Plan || t('Not set')}
            </Field>
            <Field label={t('Channel group')}>
              {a.Group ? (
                <GroupBadge group={a.Group} className='max-w-full' />
              ) : (
                t('Not set')
              )}
            </Field>
            <Field label={t('Default multiplier')}>
              {multiplier(a.Wholesale)}
            </Field>
            <Field label={t('Low balance threshold (USD)')}>
              {a.Threshold ? decimal.format(a.Threshold / 1e6) : t('Disabled')}
            </Field>
          </dl>
        </TitledCard>
      </div>
      <TitledCard
        title={t('Usage limits')}
        icon={<SlidersHorizontal />}
        iconTone='neutral'
        disableHoverEffect
      >
        <dl className='grid min-w-0 grid-cols-2 gap-4 @min-[44rem]:grid-cols-4'>
          <Field label={t('Concurrency')}>{limit(a.MaxConcurrent)}</Field>
          <Field label={t('Requests per minute')}>{limit(a.RPM)}</Field>
          <Field label={t('Daily limit (USD)')}>{usdLimit(a.Daily)}</Field>
          <Field label={t('Monthly limit (USD)')}>{usdLimit(a.Monthly)}</Field>
        </dl>
        <div className='mt-5 space-y-3 border-t pt-4'>
          <h3 className='text-sm font-medium'>
            {t('Available models')}{' '}
            <span className='text-muted-foreground ml-1 tabular-nums'>
              {formatNumber(models.length, locale)}
            </span>
          </h3>
          {models.length ? (
            <ul
              aria-label={t('Available models')}
              className='flex min-w-0 flex-wrap gap-2'
            >
              {models.map((model) => (
                <li key={model} className='max-w-full min-w-0'>
                  <Badge
                    variant='secondary'
                    className='h-auto max-w-full gap-2 py-1.5 whitespace-normal'
                  >
                    <span className='min-w-0 font-mono wrap-anywhere'>
                      {model}
                    </span>
                    <span className='text-muted-foreground border-border shrink-0 border-l pl-2 tabular-nums'>
                      <span className='sr-only'>{t('Price multiplier')} </span>
                      {multiplier(a.Rates?.[model] ?? a.Wholesale)}
                    </span>
                  </Badge>
                </li>
              ))}
            </ul>
          ) : (
            <p className='text-muted-foreground text-sm'>
              {t('No models available')}
            </p>
          )}
        </div>
      </TitledCard>
    </div>
  )
}
