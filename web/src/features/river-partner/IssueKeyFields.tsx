import { ChevronDown, ChevronUp } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { MultiSelect } from '@/components/multi-select'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { formatNumber } from '@/lib/format'

import { fixed, keyNames, labels, modelList, type Fields } from './lib/actions'
import { balances } from './lib/balances'
import { issueConcurrency, issueModels } from './lib/issue'
import { useCustomerMoney } from './lib/use-customer-money'
import type { Agency, CustomerAccount } from './types'

type Props = {
  agency: Agency
  customer: CustomerAccount
  exchange?: number
  values: Fields
  advanced: boolean
  toggle: () => void
  set: (key: string, value: string) => void
}

type LimitProps = Pick<Props, 'values' | 'set' | 'exchange'>

function KeyAmount({
  name: key,
  values,
  set,
  exchange,
}: LimitProps & { name: 'Limit' | 'Daily' | 'Monthly' }) {
  const { t } = useTranslation()
  const currency = useCustomerMoney(exchange)
  const required = key === 'Limit'
  const id = `key-${key}`
  let cny = ''
  try {
    if (Number(values[key]) > 0) cny = currency.cny(fixed(values[key].trim()))
  } catch {
    // Incomplete decimals have no quote. Validate the amount on submit.
  }
  return (
    <div className='grid min-w-0 content-start gap-1.5 text-sm'>
      <label htmlFor={id}>
        {required ? t('Spending limit per key (USD)') : t(labels[key])}
      </label>
      <Input
        value={values[key]}
        onChange={(event) => set(key, event.target.value)}
        maxLength={32}
        id={id}
        required={required}
        autoComplete='off'
        inputMode='decimal'
        placeholder={required ? '0.00' : t('No extra limit')}
        aria-describedby={cny ? `${id}-cny` : undefined}
      />
      {cny && (
        <span
          id={`${id}-cny`}
          className='text-muted-foreground text-xs tabular-nums'
          aria-live='polite'
        >
          ≈ {cny}
        </span>
      )}
    </div>
  )
}

export function KeySpendingLimit(props: LimitProps) {
  const { t } = useTranslation()
  const unlimited = props.values.Unlimited === 'yes'
  return (
    <div className='grid min-w-0 content-start gap-3 text-sm'>
      <div className='flex items-center gap-2'>
        <Switch
          id='key-unlimited'
          checked={unlimited}
          onCheckedChange={(checked) =>
            props.set('Unlimited', checked ? 'yes' : 'no')
          }
        />
        <label htmlFor='key-unlimited'>
          {t('No cumulative spending limit')}
        </label>
      </div>
      {!unlimited && <KeyAmount {...props} name='Limit' />}
    </div>
  )
}

export function IssueKeyFields(props: Props) {
  const { t } = useTranslation()
  const { agency, customer, values, advanced, set } = props
  const currency = useCustomerMoney(props.exchange)
  const balance = balances(agency, customer.ID).available
  const options = issueModels(agency, customer)
  const selected = modelList(values.Models)
  const models = selected.length ? selected : options
  const max = issueConcurrency(agency, customer)
  const count = keyNames(values.Names).length
  const field = (key: string) => ({
    value: values[key],
    onChange: (
      event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
    ) => set(key, event.target.value),
  })
  return (
    <>
      <div className='col-span-full grid min-w-0 gap-1.5 text-sm'>
        <div className='flex flex-wrap items-center justify-between gap-1'>
          <label htmlFor='issue-names'>{t(labels.Names)}</label>
          <span className='text-muted-foreground text-xs tabular-nums'>
            {formatNumber(count)} / 20
          </span>
        </div>
        <Textarea
          {...field('Names')}
          id='issue-names'
          required
          rows={2}
          className='max-h-36 min-h-16'
          autoComplete='off'
        />
      </div>
      <KeySpendingLimit values={values} set={set} exchange={props.exchange} />
      <div className='min-w-0 space-y-2 text-sm'>
        <p className='text-muted-foreground'>{t('Customer balance')}</p>
        <p className='font-semibold wrap-anywhere tabular-nums'>
          {currency.text(balance)}
        </p>
        <p className='text-muted-foreground text-xs'>{currency.rateLabel}</p>
      </div>
      <div className='bg-muted/50 col-span-full min-w-0 space-y-3 rounded-xl border p-4 text-sm'>
        <p className='text-muted-foreground text-xs'>
          {t(
            'Keys share the customer balance. Issuing a key does not reserve funds.'
          )}
        </p>
        <div className='flex flex-wrap items-center gap-2'>
          <span className='text-muted-foreground'>{t('Available models')}</span>
          {models.slice(0, 4).map((model) => (
            <Badge
              key={model}
              variant='secondary'
              className='h-auto max-w-full font-mono wrap-anywhere whitespace-normal'
            >
              {model}
            </Badge>
          ))}
          {models.length > 4 && <span>+{formatNumber(models.length - 4)}</span>}
        </div>
        <div className='flex flex-wrap gap-x-5 gap-y-1 text-xs'>
          <span>
            {t('Concurrency')} · {values.MaxConcurrent || formatNumber(max)}
          </span>
          <span>
            {values.Expires ? t('Expires at') : t('Never expires')}{' '}
            {values.Expires.replace('T', ' ')}
          </span>
        </div>
      </div>
      <Button
        type='button'
        variant='outline'
        size='sm'
        className='col-span-full justify-self-start'
        aria-expanded={advanced}
        onClick={props.toggle}
      >
        {advanced ? <ChevronUp /> : <ChevronDown />}
        {advanced ? t('Hide advanced settings') : t('Advanced settings')}
      </Button>
      {advanced && (
        <>
          <div className='col-span-full grid min-w-0 gap-1.5 text-sm'>
            <label htmlFor='issue-models'>{t('Available models')}</label>
            <MultiSelect
              id='issue-models'
              allowCreate={false}
              maxVisibleChips={4}
              options={options.map((value) => ({ value, label: value }))}
              selected={selected}
              onChange={(next) => set('Models', next.join(', '))}
              placeholder={t('All authorized models')}
            />
            <p className='text-muted-foreground text-xs'>
              {t('Leave empty to follow current and future authorized models.')}
            </p>
          </div>
          <label className='grid min-w-0 content-start gap-1.5 text-sm'>
            {t('Concurrency')}
            <Input
              {...field('MaxConcurrent')}
              type='number'
              min={1}
              max={max}
              placeholder={t('No extra limit')}
            />
          </label>
          <label className='grid min-w-0 content-start gap-1.5 text-sm'>
            {t('Requests per minute')}
            <Input
              {...field('RPM')}
              type='number'
              min={0}
              max={100000}
              placeholder={t('No extra limit')}
            />
          </label>
          <KeyAmount
            values={values}
            set={set}
            exchange={props.exchange}
            name='Daily'
          />
          <KeyAmount
            values={values}
            set={set}
            exchange={props.exchange}
            name='Monthly'
          />
          <label className='grid min-w-0 content-start gap-1.5 text-sm'>
            {t('Expires at')}
            <Input {...field('Expires')} type='datetime-local' />
          </label>
          <div className='grid min-w-0 content-start gap-1.5 text-sm'>
            <label htmlFor='issue-ips'>{t('Allowed IPs or networks')}</label>
            <Input
              {...field('IPs')}
              id='issue-ips'
              aria-describedby='issue-ip-help'
              placeholder={t('No extra limit')}
            />
            <span id='issue-ip-help' className='text-muted-foreground text-xs'>
              {t('Separate IP addresses or CIDR ranges with commas.')}
            </span>
          </div>
        </>
      )}
    </>
  )
}
