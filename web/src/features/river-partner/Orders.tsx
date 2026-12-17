import { ArrowLeftRight, Wallet } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { CopyButton } from '@/components/copy-button'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { IconBadge } from '@/components/ui/icon-badge'
import { formatTimestamp } from '@/lib/format'

import { Grid } from './Grid'
import { balances, money } from './lib/balances'
import { methods } from './lib/top-up'
import { useCustomerMoney } from './lib/use-customer-money'
import type { PanelProps, Order } from './types'
import { WalletPanel } from './Wallet'

export function Orders(props: PanelProps) {
  const { t } = useTranslation()
  const { data, a, edit } = props
  const actor = data.actor
  const customer = actor.Role === 'customer'
  const platform = actor.Role === 'platform'
  const finance = ['owner', 'finance'].includes(actor.Role)
  const refund = actor.Role === 'owner' || actor.Permissions?.includes('refund')
  const wallet = props.section === 'wallet'
  const funds = balances(a, actor.Customer)
  const currency = useCustomerMoney(data.receiptExchange)
  const amount = customer && wallet ? currency.text : money
  const equivalent = currency.cny(funds.available)
  const contact = a.Brand?.Contact?.trim()
  const offline = a.Offline?.trim()
  const orders = Object.values(a.Orders)
    .filter((o) => !props.customer || o.Customer === props.customer)
    .filter((o) => {
      const purchase =
        o.Kind.startsWith('procure') || o.Kind.startsWith('wallet')
      if (props.section === 'reconciliation') {
        return (
          !!o.Exception ||
          ['review', 'submitting', 'awaiting_refund', 'received'].includes(
            o.Status
          )
        )
      }
      if (platform || (wallet && !customer)) return purchase
      if (purchase || !o.Customer) return false
      if (props.section === 'transfers') {
        return (
          ['receipt', 'proof', 'credit', 'refund', 'reversal'].includes(
            o.Kind
          ) || o.Status === 'received'
        )
      }
      return true
    })
    .sort((l, r) => r.Created - l.Created)
  const actions = (o: Order) => {
    const base = { Customer: o.Customer, Original: o.ID }
    const button = (Op: string, title: string, Enabled = true) => (
      <Button
        size='sm'
        variant='outline'
        onClick={() => edit({ title, action: { Op, ...base, Enabled } })}
      >
        {t(title)}
      </Button>
    )
    return (
      <>
        {(o.Kind === 'procure' || (o.Kind === 'receipt' && finance)) &&
          o.HasProof &&
          button('walletProof', 'Payment receipt')}
        {o.Kind === 'procure' &&
          ['pending', 'supplement'].includes(o.Status) && (
            <>
              {platform &&
                o.Status === 'pending' &&
                button('walletEvidence', 'Request more information')}
              {platform && button('walletReject', 'Reject')}
              {finance &&
                o.Status === 'supplement' &&
                button('walletResubmit', 'Resubmit payment details')}
              {finance && button('walletCancel', 'Cancel request')}
            </>
          )}
        {platform &&
          o.Kind.startsWith('procure') &&
          o.Status === 'paid' &&
          !!o.Unspent &&
          (!o.Discount || o.Amount === o.Unspent) &&
          button('procurementReturn', 'Record procurement refund')}
        {platform &&
          o.Kind === 'procure' &&
          o.Status === 'pending' &&
          button('approve', 'Confirm deposit')}
        {platform &&
          (o.Exception || o.Status === 'review') &&
          button('paymentReview', 'Resolve payment')}
        {finance && o.Kind === 'proof' && o.Status === 'submitted' && (
          <>
            {button('confirmProof', 'Confirm receipt')}
            {button('confirmProof', 'Reject', false)}
          </>
        )}
        {(finance || actor.Permissions?.includes('allocate')) &&
          o.Status === 'received' &&
          button('allocate', 'Allocate')}
        {refund &&
          ['received', 'allocated'].includes(o.Status) &&
          button('recover', 'Recover unused credit')}
        {refund &&
          o.Status === 'awaiting_refund' &&
          !o.Mode &&
          button('refunded', 'Confirm refund')}
        {refund &&
          ['awaiting_refund', 'submitting'].includes(o.Status) &&
          o.Mode &&
          button('refundOnline', 'Refund through Stripe')}
      </>
    )
  }
  return (
    <>
      {platform && props.section === 'orders' && (
        <section className='rounded-xl border p-5'>
          <WalletPanel {...props} />
        </section>
      )}
      {wallet && customer && (
        <section
          aria-label={t('Available balance')}
          className='@container min-w-0'
        >
          <Card
            data-card-hover='false'
            className='gap-0 rounded-xl border py-0 ring-0'
          >
            <div className='grid min-w-0 items-center gap-5 p-5 @min-[40rem]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]'>
              <div className='min-w-0 space-y-2'>
                <div className='flex items-center gap-2'>
                  <IconBadge tone='primary' size='md'>
                    <Wallet />
                  </IconBadge>
                  <h2 className='text-muted-foreground text-sm'>
                    {t('Available balance')}
                  </h2>
                </div>
                <div className='space-y-1 wrap-anywhere tabular-nums'>
                  <p className='text-2xl font-semibold tracking-tight @min-[40rem]:text-3xl'>
                    {currency.usd(funds.available)}
                  </p>
                  {equivalent && (
                    <p className='text-muted-foreground text-base font-medium'>
                      ≈ {equivalent}
                    </p>
                  )}
                </div>
                <p className='text-muted-foreground text-xs wrap-anywhere'>
                  {currency.rateLabel}
                </p>
              </div>
              <div className='min-w-0 space-y-3 border-t pt-5 @min-[40rem]:border-s @min-[40rem]:border-t-0 @min-[40rem]:ps-5 @min-[40rem]:pt-0'>
                <div className='space-y-1'>
                  <p className='text-muted-foreground text-xs'>
                    {t('Reseller')}
                  </p>
                  <h3 className='text-base font-semibold wrap-anywhere'>
                    {a.Brand.Name?.trim() || a.Name}
                  </h3>
                  {contact && (
                    <p className='text-sm wrap-anywhere whitespace-pre-line'>
                      <span className='text-muted-foreground me-2'>
                        {t('Contact')}
                      </span>
                      {contact}
                    </p>
                  )}
                </div>
                <p className='text-muted-foreground text-sm wrap-anywhere whitespace-pre-wrap'>
                  {offline || t('Contact your service provider to top up.')}
                </p>
                <div className='flex flex-wrap gap-2'>
                  {a.ActiveMode === 'live' && (
                    <Button
                      size='sm'
                      onClick={() =>
                        edit({
                          title: 'Online top-up',
                          action: { Op: 'checkout', Customer: actor.Customer },
                        })
                      }
                    >
                      Stripe
                    </Button>
                  )}
                  {offline && (
                    <>
                      <CopyButton
                        size='sm'
                        variant='outline'
                        aria-label={t('Copy payment details')}
                        value={offline}
                      >
                        {t('Copy payment details')}
                      </CopyButton>
                      <Button
                        size='sm'
                        variant='outline'
                        onClick={() =>
                          edit({
                            title: 'Submit transfer reference',
                            action: { Op: 'proof', Customer: actor.Customer },
                          })
                        }
                      >
                        {t('Submit transfer reference')}
                      </Button>
                    </>
                  )}
                  <Button
                    size='sm'
                    variant='outline'
                    onClick={() =>
                      edit({
                        title: 'Request transfer',
                        action: {
                          Op: 'transferRequest',
                          Customer: actor.Customer,
                        },
                      })
                    }
                  >
                    <ArrowLeftRight aria-hidden='true' />
                    {t('Request transfer')}
                  </Button>
                </div>
              </div>
            </div>
          </Card>
        </section>
      )}
      {wallet && !customer && (
        <section className='space-y-3 rounded-xl border p-5'>
          <h2 className='text-muted-foreground text-sm'>
            {t('Available procurement')}
          </h2>
          <div className='text-3xl font-semibold tabular-nums'>
            {money(a.Available)}
          </div>
          <p className='whitespace-pre-wrap'>{a.ProcurementInstructions}</p>
          <p>
            {t('Allocated')} {money(funds.allocated)} · {t('Pending checkout')}{' '}
            {money(funds.pending)}
          </p>
          {!actor.Scope?.length && finance && <WalletPanel {...props} />}
        </section>
      )}
      <Grid
        title={
          customer || props.section === 'transfers'
            ? 'Top-up history'
            : 'Orders'
        }
        exportable
        columns={[
          'Time',
          'Order ID',
          'Customer',
          'Type',
          'Amount',
          'Refunded amount',
          'Original order',
          'Payment method',
          'Status',
          ...(customer
            ? []
            : ['Payment reference', 'Notes', 'Original currency', 'Fee (USD)']),
        ]}
        rows={orders.map((o) => {
          const method = Object.entries(methods).find(
            ([value]) => o.Method === value
          )
          const label = o.Kind === 'receipt' && method ? t(method[1]) : o.Method
          return {
            id: o.ID,
            cells: [
              formatTimestamp(o.PaidAt || o.Created),
              o.ID,
              a.Customers[o.Customer]?.Name || a.Name,
              t(o.Kind === 'credit' ? o.Method : o.Kind),
              amount(o.Amount),
              amount(o.Refunded),
              o.Original,
              ['credit', 'reversal'].includes(o.Kind) ? '—' : label,
              t(o.Status),
              ...(customer
                ? []
                : [
                    o.Reference,
                    [
                      o.Note || o.Exception,
                      o.Review,
                      o.Discount ? `${t('Discount')} ${money(o.Discount)}` : '',
                    ]
                      .filter(Boolean)
                      .join(' · '),
                    o.Currency ? `${o.OriginalAmount / 1e6} ${o.Currency}` : '',
                    money(o.Fee),
                  ]),
            ],
            actions: !customer && actions(o),
          }
        })}
      />
    </>
  )
}

function auditAction(kind: string) {
  if (kind === 'attachFactory') return 'attachCustomer'
  if (kind === 'customerProfile') return 'Customer profile'
  if (kind === 'customerLimits') return 'Usage limits'
  if (kind === 'customerDefaults') return 'Customer defaults'
  if (kind === 'retailRate') return 'Retail pricing'
  if (kind === 'credit') return 'Non-cash credit'
  return kind
}
export function Transactions(props: PanelProps) {
  const { data, a } = props
  const { t } = useTranslation()
  const admin = data.actor.Role === 'platform'
  const records = (data.events ?? []).filter(
    (e) =>
      (!props.customer || props.customer === e.Customer) &&
      (props.section === 'audit'
        ? e.Kind !== 'usage'
        : e.Kind === 'review' || !!e.Order || e.Kind === 'usage')
  )
  const audit = props.section === 'audit'
  const showImages = records.some((e) => e.Images > 0)
  const financial = admin || ['owner', 'finance'].includes(data.actor.Role)
  return (
    <>
      {admin && props.section === 'reconciliation' && (
        <Grid
          title='In-flight requests'
          columns={[
            'Request ID',
            'Customer',
            'Model',
            'Time',
            'Status',
            'Amount',
          ]}
          rows={Object.values(a.Holds).map((h) => ({
            id: h.ID,
            cells: [
              h.ID,
              a.Customers[h.Customer]?.Name,
              h.Model,
              formatTimestamp(h.Created),
              t(h.Status),
              money(h.Actual),
            ],
            actions: (
              <Button
                size='sm'
                onClick={() =>
                  props.edit({
                    title: 'Resolve usage',
                    action: { Op: 'resolve', Original: h.ID },
                    defaults: { Amount: String(h.Actual / 1e6) },
                  })
                }
              >
                {t('Resolve usage')}
              </Button>
            ),
          }))}
        />
      )}
      <Grid
        title={audit ? 'Operation log' : 'Reconciliation ledger'}
        exportable
        columns={[
          'Time',
          'Request ID',
          'Type',
          'Customer',
          'Key',
          ...(!audit ? ['Model', 'Input tokens', 'Output tokens'] : []),
          ...(showImages ? ['Images'] : []),
          'Retail usage',
          ...(financial ? ['Cost', 'Order ID', 'Price version'] : []),
          ...(admin ? ['User ID', 'Token ID'] : []),
          'Status',
          'Operator',
          'Notes',
        ]}
        rows={records.map((e, i) => ({
          id: e.ID + i,
          cells: [
            formatTimestamp(e.Time),
            e.ID,
            t(auditAction(e.Kind)),
            a.Customers[e.Customer]?.Name || '',
            a.Keys[e.Key]?.Name || e.Key,
            ...(!audit ? [e.Model, e.InputTokens, e.OutputTokens] : []),
            ...(showImages ? [e.Images] : []),
            money(e.Retail),
            ...(financial
              ? [
                  money(e.Cost),
                  e.Order || e.Parts?.map((p) => p.Order).join(', ') || '',
                  e.PriceVersion || '',
                ]
              : []),
            ...(admin ? [e.UserID || '', e.TokenID || ''] : []),
            t(e.Status || 'Unknown'),
            e.Actor,
            e.Note,
          ],
        }))}
      />
    </>
  )
}
