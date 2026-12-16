import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'

import { AccountPicker } from './AccountPicker'
import { templateDefaults, labels, type Fields } from './lib/actions'
import { RouteFields } from './RouteFields'
import type { Catalog, View } from './types'

type Props = {
  newAccount?: boolean
  op: string
  view: View
  catalog: Catalog
  values: Fields
  set: (key: string, value: string) => void
}
function Limits(props: Pick<Props, 'values' | 'set'>) {
  const { t } = useTranslation()
  const { values: v, set } = props
  return (
    <details className='rounded-lg border p-3'>
      <summary className='cursor-pointer font-medium'>
        {t('Advanced limits')} · {t('Concurrency')} {v.MaxConcurrent}
      </summary>
      <p className='text-muted-foreground my-3 text-xs'>
        {t('Daily and monthly limits use retail spend in UTC.')}
      </p>
      <div className='grid items-start gap-4 sm:grid-cols-2'>
        {[
          'MaxConcurrent',
          'Threshold',
          'CustomerLimit',
          'RPM',
          'Daily',
          'Monthly',
        ].map((k) => {
          const optional = k !== 'MaxConcurrent' && k !== 'Threshold'
          const unlimited = optional && v[k] === '0' && !v[`Limited${k}`]
          const usd = ['Daily', 'Monthly', 'Threshold'].includes(k)
          const max = usd ? 1e9 : 100000
          return (
            <div key={k} className='grid gap-2'>
              <div className='flex flex-wrap items-center justify-between gap-2'>
                <label htmlFor={`policy-${k}`}>{t(labels[k])}</label>
                {optional && (
                  <div className='flex items-center gap-2 text-xs'>
                    <Switch
                      size='sm'
                      aria-label={`${t(labels[k])} · ${t('Unlimited')}`}
                      checked={unlimited}
                      onCheckedChange={(checked) => {
                        set(`Limited${k}`, checked ? '' : 'yes')
                        set(k, checked ? '0' : '')
                      }}
                    />
                    {t('Unlimited')}
                  </div>
                )}
              </div>
              <Input
                id={`policy-${k}`}
                type='number'
                disabled={unlimited}
                value={unlimited ? '' : v[k]}
                placeholder={unlimited ? t('Unlimited') : ''}
                min={k === 'Threshold' ? 0 : 1 / (usd ? 1e6 : 1)}
                max={k === 'MaxConcurrent' ? 500 : max}
                step={usd ? 0.000001 : 1}
                onChange={(e) => {
                  if (optional) set(`Limited${k}`, 'yes')
                  set(k, e.target.value)
                }}
              />
            </div>
          )
        })}
      </div>
    </details>
  )
}

export function PolicyFields(props: Props) {
  const { t } = useTranslation()
  const { op, values: v, view, catalog, set } = props
  const template = op === 'saveTemplate'
  const plans = view.plans ?? []
  function apply(id: string) {
    const plan = plans.find((p) => p.TemplateID === id)
    set('TemplateID', id)
    set('Revision', String(plan?.Revision ?? 0))
    if (!plan) {
      set('Plan', '')
      return
    }
    for (const key of ['CustomerLimit', 'RPM', 'Daily', 'Monthly']) {
      set(`Limited${key}`, '')
    }
    for (const [key, val] of Object.entries(templateDefaults(plan))) {
      set(key, val)
    }
  }
  return (
    <div className='col-span-full grid min-w-0 gap-4 text-sm'>
      {op === 'agency' && !props.newAccount && (
        <>
          <AccountPicker
            actor={view.actor.UserID}
            id={v.UserID}
            select={(u) => {
              set('UserID', u ? String(u.id) : '')
              if (!u || !v.Name || v.UserID !== String(u.id)) {
                set('Name', u?.name || u?.username || '')
              }
            }}
          />
          <p className='text-muted-foreground text-xs'>
            {t('Only active, unassigned user accounts are eligible.')}
          </p>
        </>
      )}
      {!template && (
        <div className='grid items-start gap-4 sm:grid-cols-2'>
          {op === 'agency' && (
            <label className='grid gap-1.5'>
              {t('Reseller name')}
              <Input
                value={v.Name}
                onChange={(e) => set('Name', e.target.value)}
                required
                maxLength={150}
              />
            </label>
          )}
          <label className='grid gap-1.5'>
            {t('Contact')}
            <Input
              value={v.Contact}
              onChange={(e) => set('Contact', e.target.value)}
              maxLength={300}
            />
            <span className='text-muted-foreground text-xs'>
              {t('Shown to customers if no brand contact is set.')}
            </span>
          </label>
        </div>
      )}
      {template ? (
        <div className='grid gap-2'>
          <label className='grid gap-1.5'>
            {t('Plan name')}
            <Input
              value={v.Plan}
              required
              maxLength={100}
              onChange={(e) => set('Plan', e.target.value)}
            />
          </label>
          <div className='flex flex-wrap gap-1'>
            {['Standard', 'Silver', 'Gold', 'Strategic'].map((name) => (
              <Button
                type='button'
                key={name}
                size='sm'
                variant='outline'
                onClick={() => set('Plan', t(name))}
              >
                {t(name)}
              </Button>
            ))}
          </div>
        </div>
      ) : (
        <div className='grid gap-1.5 border-t pt-4'>
          <label htmlFor='agency-plan'>{t('Wholesale plan')}</label>
          <NativeSelect
            id='agency-plan'
            className='w-full'
            value={v.TemplateID ?? ''}
            onChange={(e) => apply(e.target.value)}
          >
            <NativeSelectOption value=''>
              {v.Plan && !v.TemplateID ? v.Plan : t('Custom')}
            </NativeSelectOption>
            {plans.map((plan) => (
              <NativeSelectOption key={plan.TemplateID} value={plan.TemplateID}>
                {plan.Plan} · {plan.Group} · {plan.Rate / 10000}×
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <p className='text-muted-foreground text-xs'>
            {plans.length
              ? t(
                  'Applying a plan replaces the channel group, models, rates, limits, permissions and collection instructions.'
                )
              : t(
                  'Configure a custom policy here or create a reusable plan in Reseller plans.'
                )}
          </p>
        </div>
      )}
      <RouteFields values={v} set={set} catalog={catalog} />
      <div className='grid gap-3 sm:grid-cols-2'>
        {['AllowBrand', 'AllowPayments'].map((k) => (
          <div
            key={k}
            className='flex items-center justify-between gap-2 rounded-lg border p-3'
          >
            {t(labels[k])}
            <Switch
              aria-label={t(labels[k])}
              checked={v[k] === 'yes'}
              onCheckedChange={(value) => set(k, value ? 'yes' : 'no')}
            />
          </div>
        ))}
      </div>
      <p className='text-muted-foreground text-xs'>
        {t(
          'Independent payments allow the reseller to connect Stripe for customer payments.'
        )}
      </p>
      {op === 'agency' && (
        <label className='grid gap-2 text-sm'>
          {t('Suggested retail multiplier')}
          <Input
            type='number'
            step='0.0001'
            min={1}
            max={100}
            value={v.DefaultRate || ''}
            onChange={(e) => set('DefaultRate', e.target.value)}
          />
        </label>
      )}
      <Limits key={v.TemplateID || 'custom'} values={v} set={set} />
      <div className='grid gap-2'>
        <label htmlFor='agency-collection'>
          {t('Platform collection instructions')}
        </label>
        <p className='text-muted-foreground text-xs'>
          {t(
            'For reseller purchases only. This does not configure payment gateways.'
          )}
        </p>
        <div className='flex flex-wrap gap-2'>
          {catalog.stripe && (
            <Button
              type='button'
              size='sm'
              variant='outline'
              onClick={() =>
                set(
                  'ProcurementInstructions',
                  t('Use Stripe in the procurement wallet.')
                )
              }
            >
              Stripe
            </Button>
          )}
          <Button
            type='button'
            size='sm'
            variant='outline'
            onClick={() =>
              set(
                'ProcurementInstructions',
                t(
                  'Contact the platform for bank details and submit the transfer reference.'
                )
              )
            }
          >
            {t('Bank transfer')}
          </Button>
        </div>
        <Textarea
          id='agency-collection'
          maxLength={2000}
          value={v.ProcurementInstructions}
          onChange={(e) => set('ProcurementInstructions', e.target.value)}
        />
      </div>
    </div>
  )
}
