import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { CopyButton } from '@/components/copy-button'
import { formatTimestamp } from '@/lib/format'
import type { PanelProps, Order } from './types'
import { Grid } from './Grid'
import { balances, money } from './lib/balances'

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
  const orders = Object.values(a.Orders)
    .filter((o) => !props.customer || o.Customer === props.customer)
    .filter((o) => !wallet || customer || o.Kind.startsWith('procure'))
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
        {platform &&
          o.Kind.startsWith('procure') &&
          o.Status === 'paid' &&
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
      {wallet && (
        <section className='space-y-3 rounded-xl border p-5'>
          <h2 className='text-muted-foreground text-sm'>
            {customer ? t('Factory balance') : t('Available procurement')}
          </h2>
          <div className='text-3xl font-semibold tabular-nums'>
            {money(customer ? funds.available : a.Available)}
          </div>
          {customer ? (
            <div className='space-y-3'>
              <p>
                {a.Brand.Name || a.Name} · {a.Brand.Contact}
              </p>
              <p className='whitespace-pre-wrap'>
                {a.Offline || t('Contact your service provider to top up.')}
              </p>
              {a.Offline && (
                <CopyButton size='sm' value={a.Offline}>
                  {t('Copy payment details')}
                </CopyButton>
              )}
              <div className='flex flex-wrap gap-2'>
                {a.ActiveMode && (
                  <Button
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
                {a.Offline && (
                  <Button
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
                )}
                <Button
                  variant='ghost'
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
                  {t('Request transfer')}
                </Button>
              </div>
            </div>
          ) : (
            <>
              <p className='whitespace-pre-wrap'>{a.ProcurementInstructions}</p>
              <p>
                {t('Allocated')} {money(funds.allocated)} ·{' '}
                {t('Pending checkout')} {money(funds.pending)}
              </p>
              {!actor.Scope?.length && (
                <div className='flex flex-wrap gap-2'>
                  <Button
                    onClick={() =>
                      edit({
                        title: 'Request procurement',
                        action: { Op: 'procure' },
                      })
                    }
                  >
                    {t('Request procurement')}
                  </Button>
                  <Button
                    variant='outline'
                    onClick={() =>
                      edit({
                        title: 'Purchase with Stripe',
                        action: { Op: 'procureOnline' },
                      })
                    }
                  >
                    {t('Purchase with Stripe')}
                  </Button>
                </div>
              )}
            </>
          )}
        </section>
      )}
      <Grid
        title='Orders'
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
        rows={orders.map((o) => ({
          id: o.ID,
          cells: [
            formatTimestamp(o.PaidAt || o.Created),
            o.ID,
            a.Customers[o.Customer]?.Name || a.Name,
            t(o.Kind),
            money(o.Amount),
            money(o.Refunded),
            o.Original,
            o.Method,
            t(o.Status),
            ...(customer
              ? []
              : [
                  o.Reference,
                  o.Note || o.Exception,
                  o.Currency ? o.OriginalAmount / 1e6 + ' ' + o.Currency : '',
                  money(o.Fee),
                ]),
          ],
          actions: !customer && actions(o),
        }))}
      />
    </>
  )
}

export function Transactions(props: PanelProps) {
  const { data, a } = props
  const { t } = useTranslation()
  const admin = data.actor.Role === 'platform'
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
        title='Usage and audit trail'
        exportable
        columns={[
          'Time',
          'Request ID',
          'Type',
          'Customer',
          'Key',
          'Model',
          'Input tokens',
          'Output tokens',
          'Images',
          'Retail usage',
          ...(financial ? ['Cost', 'Order ID', 'Price version'] : []),
          ...(admin ? ['User ID', 'Token ID'] : []),
          'Status',
          'Operator',
          'Notes',
        ]}
        rows={(data.events ?? [])
          .filter(
            (e) =>
              (!props.customer || props.customer === e.Customer) &&
              (props.section !== 'usage' || e.Kind === 'usage') &&
              (props.section !== 'audit' || e.Kind !== 'usage')
          )
          .map((e, i) => ({
            id: e.ID + i,
            cells: [
              formatTimestamp(e.Time),
              e.ID,
              t(e.Kind),
              a.Customers[e.Customer]?.Name || '',
              a.Keys[e.Key]?.Name || e.Key,
              e.Model,
              e.InputTokens,
              e.OutputTokens,
              e.Images,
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
