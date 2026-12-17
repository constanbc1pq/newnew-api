import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { formatTimestamp } from '@/lib/format'

import { ConnectionGuide } from './ConnectionGuide'
import { CustomerSummary } from './CustomerFields'
import { Grid } from './Grid'
import { accountLabels } from './lib/account-labels'
import { initialFields } from './lib/actions'
import { balances, money, limitDefaults } from './lib/balances'
import { topUpEdit } from './lib/top-up'
import type { PanelProps, CustomerAccount } from './types'

export function Customers(props: PanelProps) {
  const { t } = useTranslation()
  const { a, data, edit } = props
  const actor = data.actor
  const owner = actor.Role === 'owner'
  const admin = actor.Role === 'platform'
  const topUp = props.section === 'transfers'
  const pricing = props.section === 'pricing'
  const [target, setTarget] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [state, setState] = useState('')
  const canCreate =
    owner || actor.Role === 'sales' || actor.Permissions?.includes('create')
  const canIssue =
    owner || actor.Role === 'support' || actor.Permissions?.includes('keys')
  function customerStatus(c: CustomerAccount) {
    if (c.TransferPending) {
      return t('Transfer pending')
    }
    if (c.Transferred) {
      return t('Transferred')
    }
    return t(
      accountLabels[
        data.accountStates?.[c.ID] ?? (c.Enabled ? 'inactive' : 'disabled')
      ]
    )
  }
  const customers = Object.values(a.Customers)
    .filter((c) => !props.customer || props.customer === c.ID)
    .filter((c) => !state || state === data.accountStates?.[c.ID])
  if (topUp) {
    const eligible = customers.filter(
      (c) => c.Enabled && !c.TransferPending && !c.Transferred
    )
    const account = eligible.find((c) => c.ID === target)
    return (
      <section className='grid gap-4 rounded-xl border p-4'>
        <label className='grid gap-2 text-sm'>
          {t('Select a customer')}
          <NativeSelect
            value={account?.ID ?? ''}
            onChange={(e) => setTarget(e.target.value)}
          >
            <NativeSelectOption value=''>
              {t('End customers')}
            </NativeSelectOption>
            {eligible.map((c) => (
              <NativeSelectOption key={c.ID} value={c.ID}>
                {c.Name} · {c.ID}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </label>
        {!eligible.length && <p>{t('No eligible customers')}</p>}
        {account && (
          <p>
            {t('Customer balance')} {money(balances(a, account.ID).available)} ·{' '}
            {t('Price multiplier')} {account.Rate / 10000}×
          </p>
        )}
        <p>
          {t('Available procurement')} {money(a.Available)}
        </p>
        <div className='flex flex-wrap gap-2'>
          <Button
            disabled={!account}
            onClick={() => account && edit(topUpEdit(account.ID, account.Rate))}
          >
            {t('Customer top-up')}
          </Button>
          {owner && (
            <Button
              variant='outline'
              disabled={!account}
              onClick={() =>
                account &&
                edit({
                  title: 'Non-cash credit',
                  action: {
                    Op: 'credit',
                    Customer: account.ID,
                    Rate: account.Rate,
                  },
                })
              }
            >
              {t('Non-cash credit')}
            </Button>
          )}
        </div>
      </section>
    )
  }
  const actions = (c: CustomerAccount) => {
    const Customer = c.ID
    if (c.Transferred || data.accountStates?.[c.ID] === 'pending') return null
    if (pricing) {
      return owner ? (
        <Button
          size='sm'
          variant='outline'
          onClick={() =>
            edit({
              title: 'Retail pricing',
              action: { Op: 'retailRate', Customer },
              defaults: { Rate: String(c.Rate / 10000) },
            })
          }
        >
          {t('Edit pricing')}
        </Button>
      ) : null
    }
    if (admin) {
      return (
        !c.UserID && (
          <Button
            size='sm'
            onClick={() =>
              edit({
                title: 'Create customer account',
                action: { Op: 'attachCustomer', Customer },
              })
            }
          >
            {t('Create customer account')}
          </Button>
        )
      )
    }
    return (
      <>
        {owner && !props.customer && (
          <Checkbox
            aria-label={c.Name}
            checked={selected.includes(c.ID)}
            onCheckedChange={(v) =>
              setSelected(
                v ? [...selected, c.ID] : selected.filter((id) => id !== c.ID)
              )
            }
          />
        )}
        {!props.customer && (
          <Link
            className='text-primary px-2 py-1'
            to='/dashboard/partner/customers/$customerId'
            params={{ customerId: Customer }}
          >
            {t('Details')}
          </Link>
        )}
        {(owner || actor.Role === 'finance') &&
          c.Enabled &&
          !c.TransferPending && (
            <Button
              size='sm'
              variant='outline'
              onClick={() => edit(topUpEdit(Customer, c.Rate))}
            >
              {t('Customer top-up')}
            </Button>
          )}
        {owner && !c.TransferPending && (
          <>
            <Button
              size='sm'
              variant='ghost'
              onClick={() =>
                edit({
                  title: 'Customer profile',
                  action: { Op: 'customerProfile', Customer },
                  defaults: { Name: c.Name, Contact: c.Contact, Note: c.Note },
                })
              }
            >
              {t('Customer profile')}
            </Button>
            <Button
              size='sm'
              variant='ghost'
              onClick={() =>
                edit({
                  title: 'Retail pricing',
                  action: { Op: 'retailRate', Customer },
                  defaults: { Rate: String(c.Rate / 10000) },
                })
              }
            >
              {t('Retail pricing')}
            </Button>
            <Button
              size='sm'
              variant='ghost'
              onClick={() =>
                edit({
                  title: 'Usage limits',
                  action: { Op: 'customerLimits', Customer },
                  defaults: {
                    ...limitDefaults(c),
                    MaxConcurrent: c.InheritConcurrency
                      ? ''
                      : String(c.MaxConcurrent),
                    SelfKeys: c.SelfKeys ? 'yes' : 'no',
                  },
                })
              }
            >
              {t('Usage limits')}
            </Button>
          </>
        )}
        {c.Enabled && canIssue && (
          <Button
            size='sm'
            variant='outline'
            onClick={() =>
              edit({ title: 'Issue key', action: { Op: 'issue', Customer } })
            }
          >
            {t('Issue key')}
          </Button>
        )}
        {!props.customer &&
          c.Enabled &&
          canCreate &&
          data.accountStates?.[c.ID] === 'inactive' && (
            <Button
              size='sm'
              variant='outline'
              onClick={() =>
                edit({
                  title: 'Reissue activation link',
                  action: { Op: 'invitation', Customer },
                })
              }
            >
              {t('Reissue activation link')}
            </Button>
          )}
        {owner && (
          <>
            <Button
              size='sm'
              variant='ghost'
              onClick={() =>
                edit({
                  title: c.Enabled ? 'Disable' : 'Enable',
                  action: {
                    Op: 'customers',
                    Customer,
                    IDs: [Customer],
                    Enabled: !c.Enabled,
                  },
                })
              }
            >
              {c.Enabled ? t('Disable') : t('Enable')}
            </Button>
            {props.customer && data.accountStates?.[c.ID] === 'inactive' && (
              <Button
                size='sm'
                variant='ghost'
                onClick={() =>
                  edit({
                    title: 'Cancel invitations',
                    action: { Op: 'cancelInvitation', Customer },
                  })
                }
              >
                {t('Cancel invitations')}
              </Button>
            )}
          </>
        )}
      </>
    )
  }
  return (
    <>
      <div className='flex flex-wrap gap-2'>
        {owner && !pricing && !props.customer && (
          <Button
            variant='outline'
            onClick={() =>
              edit({
                title: 'Customer defaults',
                action: { Op: 'customerDefaults' },
              })
            }
          >
            {t('Customer defaults')}
          </Button>
        )}
        {!pricing && !props.customer && canCreate && (
          <>
            <Button
              onClick={() =>
                edit({ title: 'Add customer', action: { Op: 'customer' } })
              }
            >
              {t('Add customer')}
            </Button>
            <Button
              variant='outline'
              onClick={() =>
                edit({ title: 'Invitation link', action: { Op: 'invitation' } })
              }
            >
              {t('Invitation link')}
            </Button>
          </>
        )}
        {owner && pricing && (
          <p>
            {t('Suggested retail multiplier')} ·{' '}
            {(a.SuggestedRate || 10000) / 10000}×
          </p>
        )}
        {owner && props.section === 'pricing' && (
          <Button
            onClick={() =>
              edit({
                title: 'Default multiplier',
                action: { Op: 'defaults' },
                defaults: { Rate: String(a.DefaultRate / 10000) },
              })
            }
          >
            {t('Default multiplier')} · {a.DefaultRate / 10000}×
          </Button>
        )}
        {owner &&
          selected.length > 0 &&
          [true, false].map((enabled) => (
            <Button
              key={String(enabled)}
              variant='outline'
              onClick={() =>
                edit({
                  title: enabled ? 'Enable' : 'Disable',
                  action: { Op: 'customers', IDs: selected, Enabled: enabled },
                })
              }
            >
              {enabled ? t('Enable') : t('Disable')} · {selected.length}
            </Button>
          ))}
        {!props.customer && (
          <NativeSelect
            aria-label={t('Status')}
            value={state}
            onChange={(e) => setState(e.target.value)}
          >
            <NativeSelectOption value=''>{t('All')}</NativeSelectOption>
            {Object.entries(accountLabels).map(([value, label]) => (
              <NativeSelectOption key={value} value={value}>
                {t(label)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
      </div>
      <Grid
        title={pricing ? 'Retail pricing' : 'End customers'}
        exportable
        columns={
          pricing
            ? ['Customer', 'Price multiplier', 'Available models', 'Status']
            : [
                'Customer',
                'Contact',
                'Customer balance',
                'Credit added',
                'Retail usage',
                'Price multiplier',
                'API Keys',
                'Status',
                'Customer ID',
              ]
        }
        rows={customers.map((c) => ({
          id: c.ID,
          cells: pricing
            ? [
                c.Name,
                `${c.Rate / 10000}×`,
                (c.Models?.length ? c.Models : a.Models)?.join(', ') ?? '',
                customerStatus(c),
              ]
            : [
                c.Name,
                c.Contact,
                money(balances(a, c.ID).available),
                money(
                  Object.values(a.Orders)
                    .filter(
                      (o) =>
                        o.Customer === c.ID &&
                        (o.AllocatedAt || o.Status === 'allocated')
                    )
                    .reduce((n, o) => n + o.Amount, 0)
                ),
                money(
                  (data.daily ?? [])
                    .filter((u) => u.Customer === c.ID)
                    .reduce((n, u) => n + u.Retail, 0)
                ),
                `${c.Rate / 10000}×`,
                Object.values(a.Keys).filter(
                  (k) => k.Customer === c.ID && k.Enabled
                ).length,
                customerStatus(c),
                c.ID,
              ],
          actions: actions(c),
        }))}
      />
    </>
  )
}

export function Keys(props: PanelProps) {
  const { t } = useTranslation()
  const { data, a, edit } = props
  const cid = props.customer || data.actor.Customer
  const [target, setTarget] = useState('')
  const current = cid || target
  const customer = data.actor.Role === 'customer'
  const canEdit = customer
    ? a.Customers[current]?.SelfKeys
    : ['owner', 'support'].includes(data.actor.Role) ||
      data.actor.Permissions?.includes('keys')
  return (
    <>
      {customer && <ConnectionGuide view={data} models={a.Models} />}
      {canEdit && (
        <div className='flex flex-wrap gap-2'>
          {!cid && (
            <NativeSelect
              aria-label={t('Customer')}
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            >
              <NativeSelectOption value=''>{t('All')}</NativeSelectOption>
              {Object.values(a.Customers).map((c) => (
                <NativeSelectOption key={c.ID} value={c.ID}>
                  {c.Name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          )}
          <Button
            disabled={!a.Customers[current]?.Enabled}
            onClick={() =>
              edit({
                title: 'Issue key',
                action: { Op: 'issue', Customer: current },
              })
            }
          >
            {t('Issue key')}
          </Button>
        </div>
      )}
      <Grid
        title='API Keys'
        columns={[
          'Customer',
          'Name',
          'Key',
          'Usage',
          'Spending limit (USD)',
          'Expires at',
          'Status',
        ]}
        rows={Object.values(a.Keys)
          .filter((k) => !current || current === k.Customer)
          .map((k) => {
            const base = { Key: k.ID, Customer: k.Customer }
            return {
              id: k.ID,
              cells: [
                a.Customers[k.Customer]?.Name,
                k.Name,
                `••••${k.Mask}`,
                money(k.Spent),
                k.Limit === 0 ? t('No spending limit') : money(k.Limit),
                formatTimestamp(k.Expires),
                k.Enabled ? t('Enabled') : t('Disabled'),
              ],
              actions: canEdit && !k.Revoked && (
                <>
                  <Button
                    size='sm'
                    variant='outline'
                    onClick={() =>
                      edit({
                        title: 'Rotate key',
                        action: { Op: 'rotate', ...base },
                      })
                    }
                  >
                    {t('Rotate key')}
                  </Button>
                  <Button
                    size='sm'
                    variant='outline'
                    onClick={() =>
                      edit({
                        title: k.Enabled ? 'Pause' : 'Enable',
                        action: {
                          Op: 'pauseKey',
                          Enabled: !k.Enabled,
                          ...base,
                        },
                      })
                    }
                  >
                    {k.Enabled ? t('Pause') : t('Enable')}
                  </Button>
                  {!customer && (
                    <Button
                      size='sm'
                      variant='outline'
                      onClick={() =>
                        edit({
                          title: 'Change limit',
                          action: { Op: 'limit', ...base },
                          defaults: { Limit: String(k.Limit / 1e6) },
                        })
                      }
                    >
                      {t('Change limit')}
                    </Button>
                  )}
                  <Button
                    size='sm'
                    variant='destructive'
                    onClick={() =>
                      edit({
                        title: 'Revoke',
                        action: { Op: 'revoke', ...base },
                      })
                    }
                  >
                    {t('Revoke')}
                  </Button>
                </>
              ),
            }
          })}
      />
    </>
  )
}

export function CustomerDefaults({ a, edit }: PanelProps) {
  const { t } = useTranslation()
  const dialog = {
    title: 'Customer defaults',
    action: { Op: 'customerDefaults' },
  }
  return (
    <section className='max-w-2xl space-y-4'>
      <p className='text-muted-foreground text-sm'>
        {t('Changes apply only to new customers.')}
      </p>
      <CustomerSummary agency={a} values={initialFields(dialog, a)} />
      <Button onClick={() => edit(dialog)}>{t('Edit defaults')}</Button>
    </section>
  )
}
