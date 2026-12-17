import { QRCodeSVG } from 'qrcode.react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { CopyButton } from '@/components/copy-button'
import { Dialog } from '@/components/dialog'
import { MultiSelect } from '@/components/multi-select'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'

import { CustomerAccountChoice } from './CustomerAccount'
import { validCustomerLogin, modelList, type Fields } from './lib/actions'
import { topUpEdit } from './lib/top-up'
import { RetailPreview } from './RetailPreview'
import type { Agency, CustomerAccount, Edit, View } from './types'

type SummaryProps = { agency: Agency; values: Fields }

export function CustomerSummary({
  agency,
  values: v,
  preview,
}: SummaryProps & { preview?: React.ReactNode }) {
  const { t } = useTranslation()
  const models = modelList(v.Models)
  const limits = [
    [t('Concurrency'), v.MaxConcurrent || agency.MaxConcurrent].join(' '),
    v.Daily &&
      Number(v.Daily) > 0 &&
      [t('Daily limit (USD)'), v.Daily].join(' '),
    v.Monthly &&
      Number(v.Monthly) > 0 &&
      [t('Monthly limit (USD)'), v.Monthly].join(' '),
    v.RPM && Number(v.RPM) > 0 && [t('Requests per minute'), v.RPM].join(' '),
  ].filter(Boolean)
  const entries = [
    [t('Retail multiplier'), `${v.Rate}×`],
    [
      t('Available models'),
      models.length
        ? models.join(', ')
        : `${t('All authorized models')} (${agency.Models?.length ?? 0})`,
    ],
    [
      t('Key management'),
      v.SelfKeys === 'yes' ? t('Self-service keys') : t('Managed by reseller'),
    ],
    [
      t('Usage limits'),
      limits.length === 1 && !v.MaxConcurrent
        ? [t('Follow reseller limits'), limits[0]].join(' · ')
        : limits.join(' · '),
    ],
  ]
  return (
    <dl className='bg-muted/50 col-span-full grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 rounded-xl border p-4 text-sm'>
      {entries.map(([label, value], index) => (
        <div key={label} className='contents'>
          <dt className='text-muted-foreground'>{label}</dt>
          <dd className='min-w-0 text-end font-medium break-words tabular-nums'>
            {value} {index === 0 && preview}
          </dd>
        </div>
      ))}
    </dl>
  )
}

type Props = SummaryProps & {
  canPreview?: boolean
  customer?: CustomerAccount
  op: string
  advanced: boolean
  toggle: () => void
  set: (k: string, v: string) => void
}
export function CustomerFields({
  canPreview,
  customer,
  agency,
  values: v,
  op,
  advanced,
  toggle,
  set,
}: Props) {
  const { t } = useTranslation()
  const [preview, setPreview] = useState(false)
  const adding = op === 'customer'
  const options = agency.Models ?? []
  const models = modelList(v.Models)
  const missing = models.filter((m) => !options.includes(m))
  const text = (key: string) => ({
    value: v[key] ?? '',
    onChange: (
      e: React.ChangeEvent<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >
    ) => set(key, e.target.value),
  })
  const show = !adding || advanced
  const previewButton = canPreview && v.Rate !== undefined && (
    <Button
      type='button'
      aria-haspopup='dialog'
      variant='outline'
      size='sm'
      onClick={() => setPreview(true)}
    >
      {t('Preview retail prices')}
    </Button>
  )
  return (
    <>
      {adding && <CustomerAccountChoice values={v} set={set} />}
      {(adding || op === 'customerProfile') && (
        <>
          <label className='grid gap-1.5 text-sm'>
            {t('Customer name')} *
            <Input
              {...text('Name')}
              required
              autoComplete='off'
              maxLength={150}
            />
          </label>
          {adding && v.AccountMode !== 'link' && (
            <label className='grid gap-1.5 text-sm'>
              {t('Customer login')} *
              <Input
                {...text('Login')}
                autoComplete='off'
                maxLength={20}
                placeholder={
                  validCustomerLogin(v.Name?.trim())
                    ? v.Name.trim()
                    : t('Enter a unique username')
                }
              />
              <span className='text-muted-foreground text-xs'>
                {t('Leave blank to use a valid customer name as the login.')}
                {!validCustomerLogin(v.Login?.trim() || v.Name?.trim()) &&
                  v.Name &&
                  t(
                    'Use 3–20 letters, digits, underscores, dots or hyphens. Start with a letter, digit or underscore.'
                  )}
              </span>
            </label>
          )}
          <label className='grid gap-1.5 text-sm'>
            {t('Contact')}
            <Input
              {...text('Contact')}
              autoComplete='off'
              maxLength={300}
              placeholder={t('Optional')}
            />
          </label>
          <label className='col-span-full grid gap-1.5 text-sm'>
            {t('Note')}
            <Textarea
              {...text('Note')}
              rows={2}
              maxLength={500}
              placeholder={t('Optional')}
            />
          </label>
        </>
      )}
      {adding && (
        <>
          <CustomerSummary
            agency={agency}
            values={v}
            preview={!advanced && previewButton}
          />
          <Button
            type='button'
            className='col-span-full justify-self-start'
            variant='outline'
            size='sm'
            aria-expanded={advanced}
            onClick={toggle}
          >
            {advanced ? t('Hide advanced settings') : t('Advanced settings')}
          </Button>
        </>
      )}
      {op === 'customerDefaults' && (
        <p className='text-muted-foreground col-span-full text-sm'>
          {t('Changes apply only to new customers.')}
        </p>
      )}
      {show && v.Rate !== undefined && (
        <div className='col-span-full grid gap-1.5 text-sm'>
          <label htmlFor='customer-retail-rate'>{t('Retail multiplier')}</label>
          <div className='flex flex-wrap items-center gap-2'>
            <Input
              id='customer-retail-rate'
              className='min-w-32 flex-1'
              type='number'
              step='0.0001'
              min={1}
              max={100}
              required
              {...text('Rate')}
            />
            {previewButton}
          </div>
          <span className='text-muted-foreground text-xs'>
            {t('Retail price = reseller purchase price × retail multiplier')}
          </span>
        </div>
      )}
      {preview && canPreview && (
        <RetailPreview
          agency={agency.ID}
          name={customer?.Name || v.Name}
          models={op === 'retailRate' ? (customer?.Models ?? []) : models}
          rate={v.Rate}
          onClose={() => setPreview(false)}
          onApply={(rate) => {
            set('Rate', rate)
            setPreview(false)
          }}
        />
      )}
      {show && v.SelfKeys !== undefined && (
        <>
          <label className='grid gap-1.5 text-sm'>
            {t('Key management')}
            <NativeSelect {...text('SelfKeys')} className='w-full'>
              <NativeSelectOption value='no'>
                {t('Managed by reseller')}
              </NativeSelectOption>
              <NativeSelectOption value='yes'>
                {t('Self-service after account claim')}
              </NativeSelectOption>
            </NativeSelect>
          </label>
          <label className='grid gap-1.5 text-sm'>
            {t('Concurrency')}
            <Input
              type='number'
              min={1}
              max={agency.MaxConcurrent}
              placeholder={`${t('Follow reseller limits')} (${agency.MaxConcurrent})`}
              {...text('MaxConcurrent')}
            />
          </label>
          <div className='col-span-full grid gap-3 sm:grid-cols-3'>
            {['Daily', 'Monthly', 'RPM'].map((k, i) => (
              <label key={k} className='grid gap-1.5 text-sm'>
                {
                  [
                    t('Daily limit (USD)'),
                    t('Monthly limit (USD)'),
                    t('Requests per minute'),
                  ][i]
                }
                <Input
                  type='number'
                  min={0}
                  step={i === 2 ? '1' : '0.000001'}
                  max={i === 2 ? 100000 : 1000000000}
                  placeholder={t('No extra limit')}
                  {...text(k)}
                />
              </label>
            ))}
          </div>
          <div className='col-span-full grid min-w-0 gap-1.5'>
            <div className='flex flex-wrap items-center justify-between text-sm'>
              <label htmlFor='customer-models'>{t('Available models')}</label>
              <div className='flex gap-2'>
                <Button
                  type='button'
                  size='sm'
                  variant='ghost'
                  disabled={!options.length}
                  onClick={() => set('Models', options.join(', '))}
                >
                  {t('Select all')}
                </Button>
                <Button
                  type='button'
                  size='sm'
                  variant='ghost'
                  disabled={!models.length}
                  onClick={() => set('Models', '')}
                >
                  {t('Follow reseller models')}
                </Button>
              </div>
            </div>
            <MultiSelect
              id='customer-models'
              disabled={!options.length && !models.length}
              allowCreate={false}
              options={options.map((value) => ({ value, label: value }))}
              selected={models}
              onChange={(next) => set('Models', next.join(', '))}
              maxVisibleChips={4}
              placeholder={t('All authorized models')}
            />
            <span className='text-muted-foreground text-xs'>
              {t('Leave empty to follow current and future authorized models.')}
            </span>
            {!!missing.length && (
              <p role='alert' className='text-destructive text-sm'>
                {t('Unavailable models')} · {missing.join(', ')}
              </p>
            )}
          </div>
        </>
      )}
    </>
  )
}

export function CustomerCreated(props: {
  view: View
  Customer: string
  pending?: boolean
  invitation?: string
  name: string
  next: (edit: Edit) => void
  close: () => void
}) {
  const { t } = useTranslation()
  const { Customer } = props
  const account = props.view.agency?.Customers[Customer]
  const actor = props.view.actor
  const canIssue =
    actor.Role === 'owner' ||
    actor.Role === 'support' ||
    (actor.Role === 'sales' && actor.Permissions?.includes('keys'))
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) props.close()
      }}
      title={props.pending ? t('Awaiting confirmation') : t('Customer created')}
      description={account?.Name || props.name}
    >
      {props.pending && (
        <div className='grid justify-items-start gap-3 text-sm'>
          <p>
            {t(
              'Ask the user to sign in to RIVER and confirm the association in their console. Only the selected account can accept.'
            )}
          </p>
          <CopyButton
            value={`${window.location.origin}/dashboard/partner/overview`}
          >
            {t('Copy confirmation page')}
          </CopyButton>
        </div>
      )}
      {props.invitation && (
        <div className='grid justify-items-center gap-3 text-sm'>
          <p>
            {t(
              'Share this one-time link privately with the customer. It expires in 24 hours. You can top up and issue keys before activation.'
            )}
          </p>
          <QRCodeSVG
            value={props.invitation}
            size={156}
            marginSize={4}
            title={t('Invitation QR code')}
          />
          <CopyButton value={props.invitation}>
            {t('Copy activation link')}
          </CopyButton>
        </div>
      )}
      <div className='flex flex-wrap gap-2'>
        {!props.pending && actor.Role === 'owner' && (
          <Button
            disabled={!account?.Enabled}
            onClick={() =>
              account && props.next(topUpEdit(Customer, account.Rate))
            }
          >
            {t('Top up customer')}
          </Button>
        )}
        {!props.pending && canIssue && (
          <Button
            disabled={!account?.Enabled}
            variant='outline'
            onClick={() =>
              props.next({
                title: 'Issue key',
                action: { Op: 'issue', Customer },
              })
            }
          >
            {t('Issue key')}
          </Button>
        )}
        {!props.pending && !props.invitation && (
          <Button
            disabled={!account?.Enabled}
            variant='outline'
            onClick={() =>
              props.next({
                title: 'Invite customer',
                action: { Op: 'invitation', Customer },
              })
            }
          >
            {t('Invite to claim account')}
          </Button>
        )}
        <Button variant='ghost' onClick={props.close}>
          {t('Done')}
        </Button>
      </div>
    </Dialog>
  )
}
