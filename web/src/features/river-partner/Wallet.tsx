import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import { formatTimestamp } from '@/lib/format'

import { Grid } from './Grid'
import { fixed, type Fields } from './lib/actions'
import { methodDefaults, purchaseQuote } from './lib/wallet'
import type { Edit, PanelProps, View } from './types'

const usd = (n: number) => `USD ${String(n / 1e6)}`
const methods = ['bank', 'alipay', 'wechat']
export function WalletPanel({ data, a, edit }: PanelProps) {
  const { t } = useTranslation()
  const admin = data.actor.Role === 'platform'
  const p = data.personal
  const button = (
    Op: string,
    title: string,
    disabled = false,
    primary = false
  ) => (
    <Button
      variant={primary ? 'default' : 'outline'}
      disabled={disabled}
      onClick={() => edit({ title, action: { Op } })}
    >
      {t(title)}
    </Button>
  )
  const configured = !!Object.keys(a.PurchaseMethods || {}).length
  return (
    <div className='space-y-3'>
      {admin && (
        <p className='text-lg font-semibold'>
          {a.Name} · {t('Available procurement')} {usd(a.Available)}
        </p>
      )}
      {p && (
        <div className='bg-muted rounded-lg p-3 text-sm tabular-nums'>
          <p>
            {t('Personal balance')} {usd(p.Personal)} ·{' '}
            {t('Transferable balance')} {usd(p.Transferable)}
          </p>
          <p>
            {t(
              'Only verified paid funds can be transferred. Promotional and test balances are excluded.'
            )}
          </p>
          {p.Auto && (
            <p>
              {t('Automatic refill')} · {t('Below')} {usd(p.Threshold)} → +
              {usd(p.Amount)}
            </p>
          )}
        </div>
      )}
      <div className='flex flex-wrap gap-2'>
        {admin ? (
          <>
            {button('walletDeposit', 'Record payment', false, true)}
            {button('walletConfig', 'Procurement settings')}
            {p && button('walletAuthorize', 'Verify transferable funds')}
            {button('walletGrant', 'Grant credit')}
            {button('walletAdjust', 'Adjust balance')}
          </>
        ) : (
          <>
            {p &&
              button(
                'walletTransfer',
                'Transfer personal balance',
                !p.Transferable,
                true
              )}
            {button('procure', 'Offline purchase', !configured)}
            {button(
              'procureOnline',
              'Purchase with Stripe',
              !data.onlineEnabled
            )}
            {p &&
              button(
                'walletAuto',
                'Automatic refill',
                !p.Transferable && !p.Auto
              )}
          </>
        )}
      </div>
      {!admin && (
        <div className='text-muted-foreground text-sm'>
          {!configured && (
            <p>{t('Contact the platform to enable offline payments.')}</p>
          )}
          {!data.onlineEnabled && (
            <p>{t('Live Stripe checkout is unavailable.')}</p>
          )}
        </div>
      )}
      {!!p?.Recent?.length && (
        <details>
          <summary className='cursor-pointer text-sm'>
            {t('Personal transfer history')}
          </summary>
          <Grid
            title='Personal transfer history'
            columns={[
              'Time',
              'Type',
              'Amount',
              'Status',
              'Operator',
              'Notes',
              'Order ID',
            ]}
            rows={p.Recent.map((r) => ({
              id: r.Operation,
              cells: [
                formatTimestamp(r.Created),
                t(r.Kind),
                usd(r.Amount),
                t(r.Status),
                String(r.Actor),
                r.Reason === 'Automatic refill'
                  ? t('Automatic refill')
                  : r.Reason,
                r.Operation,
              ],
            }))}
          />
        </details>
      )}
      {!!data.movements?.length && (
        <details>
          <summary className='cursor-pointer text-sm'>
            {t('Wallet history (last 100)')}
          </summary>
          <Grid
            title='Wallet history (last 100)'
            exportable
            columns={[
              'Time',
              'Type',
              'Operator',
              'Order ID',
              'Before',
              'Amount',
              'After',
              'Notes',
            ]}
            rows={data.movements.map((r, i) => ({
              id: String(i),
              cells: [
                formatTimestamp(r.Time),
                t(r.Kind),
                r.Actor,
                r.Order,
                usd(r.Before),
                usd(r.After - r.Before),
                usd(r.After),
                r.Note === 'Automatic refill' ? t('Automatic refill') : r.Note,
              ],
            }))}
          />
        </details>
      )}
    </div>
  )
}

type Props = {
  edit: Edit
  view: View
  v: Fields
  set: (key: string, value: string) => void
}
export function WalletFields({ edit, view, v, set }: Props) {
  const { t } = useTranslation()
  const op = edit.action.Op
  const a = view.agency
  if (!a) return null
  const p = view.personal
  const config = op === 'walletConfig'
  const offline = op === 'procure'
  const m = a.PurchaseMethods?.[v.Method]
  const o = a.Orders[String(edit.action.Original)]
  const display = (key: string, label: string, type = 'text') => (
    <label className='grid gap-1 text-sm'>
      {t(label)}
      <Input
        type={type}
        inputMode={type === 'number' ? 'decimal' : undefined}
        step='any'
        min='0'
        value={v[key] || ''}
        onChange={(e) => set(key, e.target.value)}
      />
    </label>
  )
  const select = (key: string, label: string, items: string[]) => (
    <label className='grid gap-1 text-sm'>
      {t(label)}
      <NativeSelect
        value={v[key] || items[0]}
        onChange={(e) => {
          const value = e.target.value
          if (config && key === 'Method') {
            for (const [k, s] of Object.entries(
              methodDefaults(value, a.PurchaseMethods?.[value])
            )) {
              set(k, s)
            }
            set('State', 'save')
            set('Upload', '')
          } else set(key, value)
          if (key === 'Currency') set('Amount', '')
        }}
      >
        {items.map((i) => (
          <NativeSelectOption key={i} value={i}>
            {t(i)}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </label>
  )
  const note = (
    <label className='col-span-full grid gap-1 text-sm'>
      {t(config ? 'Payment instructions' : 'Notes')}
      <Textarea
        maxLength={500}
        value={v.Note || ''}
        onChange={(e) => set('Note', e.target.value)}
      />
    </label>
  )
  const upload = (
    <label className='col-span-full grid gap-1 text-sm'>
      {t(config ? 'Payment QR code' : 'Payment receipt')} ·{' '}
      {t('JPG or PNG, up to 300 KB and 1600 px')}
      <Input
        key={v.Method}
        type='file'
        accept='image/jpeg,image/png'
        onChange={(e) => {
          const f = e.target.files?.[0]
          set('Proof', '')
          set('Upload', '')
          if (!f) return
          if (
            f.size > 300 * 1024 ||
            !['image/jpeg', 'image/png'].includes(f.type)
          ) {
            set('Upload', 'error')
            return
          }
          set('Upload', 'busy')
          const reader = new FileReader()
          reader.addEventListener('load', () => {
            set('Proof', String(reader.result).split(',')[1])
            set('Upload', '')
          })
          reader.addEventListener('error', () => set('Upload', 'error'))
          reader.readAsDataURL(f)
        }}
      />
      {v.Upload === 'error' && <span role='alert'>{t('Invalid file')}</span>}
    </label>
  )
  if (config) {
    return (
      <>
        {select('Method', 'Payment method', methods)}
        {select('State', 'Action', ['save', 'remove'])}
        {v.State !== 'remove' && (
          <>
            {select('Currency', 'Currency', ['USD', 'CNY'])}
            {v.Currency === 'CNY' &&
              display('Exchange', 'CNY per USD', 'number')}
            {display('Limit', 'Minimum purchase (USD)', 'number')}
            {note}
            {m?.QR && (
              <>
                <img
                  width={128}
                  src={`data:image/jpeg;base64,${m.QR}`}
                  alt={t('Payment QR code')}
                />
                {select('RemoveQR', 'Remove current QR code', ['no', 'yes'])}
              </>
            )}
            {upload}
            <details className='col-span-full'>
              <summary>{t('Volume discounts (zero disables a tier)')}</summary>
              <div className='grid gap-2 sm:grid-cols-2'>
                {display('Threshold', 'Tier 1 minimum (USD)', 'number')}
                {display('Rate', 'Tier 1 discount (%)', 'number')}
                {display('Second', 'Tier 2 minimum (USD)', 'number')}
                {display('Extra', 'Tier 2 discount (%)', 'number')}
              </div>
            </details>
          </>
        )}
      </>
    )
  }
  const proof = offline || op === 'walletResubmit'
  const reference = display('Reference', 'Payment reference')
  const info = o && (
    <div className='bg-muted col-span-full rounded-lg p-3 text-sm'>
      <p>
        {usd(o.Amount)} · {o.Currency} {o.OriginalAmount / 1e6} · {o.Reference}
      </p>
      <p>{o.Review}</p>
      {op === 'procurementReturn' && (
        <p>
          {t('Unallocated credit')} {usd(o.Unspent || 0)} ·{' '}
          {t('Discounted orders require a full refund.')}
        </p>
      )}
    </div>
  )
  if (op === 'approve') {
    return (
      <>
        {info}
        {!o?.Reference && reference}
        <p className='col-span-full'>
          {t('Confirm actual receipt before crediting this wallet.')}
        </p>
        {note}
      </>
    )
  }
  if (['walletEvidence', 'walletReject'].includes(op)) {
    return (
      <>
        {info}
        {note}
      </>
    )
  }
  if (op === 'walletResubmit') {
    return (
      <>
        {info}
        {reference}
        {upload}
        {note}
      </>
    )
  }
  if (op === 'walletAuto') {
    return (
      <>
        {select('Enabled', 'Automatic refill', ['no', 'yes'])}
        <p className='col-span-full text-sm'>
          {t('At most once per UTC day, using verified personal funds only.')}
        </p>
        {v.Enabled === 'yes' && (
          <>
            {display('Threshold', 'Below (USD)', 'number')}
            {display('Amount', 'Refill (USD)', 'number')}
            {display('Daily', 'Daily cap (USD)', 'number')}
          </>
        )}
      </>
    )
  }
  let amount = 0,
    due = 0,
    saved = 0
  try {
    if (offline && m) {
      const q = purchaseQuote(v, m)
      amount = q.Amount
      due = q.OriginalAmount
      saved = q.Discount
    } else amount = fixed(v.Amount || '0', 2) * 10000
  } catch {
    amount = 0
  }
  let max: number | undefined
  if (op === 'walletTransfer') {
    max = p?.Transferable
  }
  if (op === 'walletAuthorize') {
    max = p?.Personal
  }
  const direction = op === 'procurementReturn' || v.State === 'debit' ? -1 : 1
  return (
    <>
      {info}
      {(offline || op === 'walletDeposit') &&
        select(
          'Method',
          'Payment method',
          offline ? Object.keys(a.PurchaseMethods || {}) : methods
        )}
      {offline && m && (
        <>
          {m.Currency === 'CNY' &&
            select('Currency', 'Credit denomination', ['USD', 'CNY'])}
          <div className='bg-muted col-span-full space-y-1 rounded-lg p-3 text-sm'>
            <p className='whitespace-pre-wrap'>{m.Instructions}</p>
            <p>
              {t('Minimum purchase (USD)')} {m.Minimum / 1e6} · 1 USD ={' '}
              {m.Exchange / 1e6} {m.Currency}
            </p>
            {!!m.Threshold && (
              <p>
                {usd(m.Threshold)} → {m.Discount / 100}%{' '}
                {m.Second ? ` · ${usd(m.Second)} → ${m.Extra / 100}%` : ''}
              </p>
            )}
            {m.QR && (
              <img
                width={180}
                src={`data:image/jpeg;base64,${m.QR}`}
                alt={t('Payment QR code')}
              />
            )}
          </div>
        </>
      )}
      {op === 'walletAdjust' &&
        select('State', 'Direction', ['credit', 'debit'])}
      {display(
        'Amount',
        offline && v.Currency === 'CNY' ? 'Credit value (CNY)' : 'Amount (USD)',
        'number'
      )}
      <div className='flex flex-wrap items-end gap-2'>
        {(max === undefined
          ? [100, 500, 1000]
          : [100, 500].filter((n) => n * 1e6 <= max)
        ).map((n) => (
          <Button
            key={n}
            size='sm'
            variant='outline'
            type='button'
            onClick={() => set('Amount', String(n))}
          >
            {n}
          </Button>
        ))}
        {max !== undefined && (
          <Button
            size='sm'
            variant='outline'
            type='button'
            onClick={() => set('Amount', String(max / 1e6))}
          >
            {t('All')} · {usd(max)}
          </Button>
        )}
      </div>
      <div className='bg-muted col-span-full rounded-lg p-3 text-sm tabular-nums'>
        {op === 'walletAuthorize' ? (
          <p>
            {t(
              'Set the verified limit, not an additional credit. Enter 0 to revoke. This disables automatic refill.'
            )}
          </p>
        ) : (
          <>
            {op === 'walletTransfer' && p && (
              <>
                <p>
                  {t('Personal balance')} {usd(p.Personal)} →{' '}
                  {usd(p.Personal - amount)}
                </p>
                <p>{t('Transfers are one-way and cannot be withdrawn.')}</p>
              </>
            )}
            {offline && (
              <p>
                {t('Amount due')} {m?.Currency} {(due / 1e6).toFixed(2)} ·{' '}
                {t('Discount')} {usd(saved)} · {t('Credit')} {usd(amount)}
              </p>
            )}
            <p>
              {t('Available procurement')} {usd(a.Available)} →{' '}
              {usd(a.Available + direction * amount)}
            </p>
          </>
        )}
      </div>
      {(proof ||
        ['walletAuthorize', 'walletDeposit', 'procurementReturn'].includes(
          op
        )) &&
        reference}
      {offline && (
        <>
          <p className='col-span-full text-sm'>
            {t(
              'Pay first, then enter the transaction reference or upload a receipt. Credit is issued after review.'
            )}
          </p>
          {upload}
        </>
      )}
      {!['walletTransfer', 'procureOnline'].includes(op) && note}
    </>
  )
}
