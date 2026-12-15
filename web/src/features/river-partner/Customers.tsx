import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { formatTimestamp } from '@/lib/format'

import { Grid } from './Grid'
import { balances, money, limitDefaults } from './lib/balances'
import type { PanelProps, Factory } from './types'

export function Customers(props: PanelProps) {
  const { t } = useTranslation()
  const { a, data, edit } = props
  const actor = data.actor
  const owner = actor.Role === 'owner'
  const admin = actor.Role === 'platform'
  const finance = owner || actor.Role === 'finance'
  const [selected, setSelected] = useState<string[]>([])
  const [state, setState] = useState('')
  const canCreate =
    owner || actor.Role === 'sales' || actor.Permissions?.includes('create')
  const canIssue =
    owner || actor.Role === 'support' || actor.Permissions?.includes('keys')
  function customerStatus(c: Factory) {
    if (c.TransferPending) {
      return t('Transfer pending')
    }
    if (c.Transferred) {
      return t('Transferred')
    }
    return c.Enabled ? t('Enabled') : t('Disabled')
  }
  const factories = Object.values(a.Customers)
    .filter((c) => !props.customer || props.customer === c.ID)
    .filter((c) => !state || state === String(c.Enabled))
  const actions = (c: Factory) => {
    const Customer = c.ID
    if (c.Transferred) return null
    if (admin) {
      return (
        !c.UserID && (
          <Button
            size='sm'
            onClick={() =>
              edit({
                title: 'Create factory identity',
                action: { Op: 'attachFactory', Customer },
              })
            }
          >
            {t('Create factory identity')}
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
        {c.Enabled && finance && (
          <Button
            size='sm'
            onClick={() =>
              edit({
                title: 'Record receipt',
                action: { Op: 'receipt', Customer, Rate: c.Rate },
              })
            }
          >
            {t('Record receipt')}
          </Button>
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
        {c.Enabled && canCreate && (
          <Button
            size='sm'
            variant='outline'
            onClick={() =>
              edit({
                title: 'Invite customer',
                action: { Op: 'invitation', Customer },
              })
            }
          >
            {t('Invite customer')}
          </Button>
        )}
        {owner && (
          <>
            <Button
              size='sm'
              variant='outline'
              onClick={() =>
                edit({
                  title: 'Retail pricing',
                  action: { Op: 'pricing', Customer },
                  defaults: {
                    ...limitDefaults(c),
                    Contact: c.Contact,
                    Note: c.Note,
                    Rate: String(c.Rate / 10000),
                    SelfKeys: c.SelfKeys ? 'yes' : 'no',
                  },
                })
              }
            >
              {t('Edit')}
            </Button>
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
            {props.customer && (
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
        {!props.customer && canCreate && (
          <>
            <Button
              onClick={() =>
                edit({ title: 'Add factory', action: { Op: 'customer' } })
              }
            >
              {t('Add factory')}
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
            <NativeSelectOption value='true'>{t('Enabled')}</NativeSelectOption>
            <NativeSelectOption value='false'>
              {t('Disabled')}
            </NativeSelectOption>
          </NativeSelect>
        )}
      </div>
      <Grid
        title='End customers'
        exportable
        columns={[
          'Customer',
          'Contact',
          'Factory balance',
          'Credit added',
          'Retail usage',
          'Price multiplier',
          'API Keys',
          'Status',
          'Customer ID',
        ]}
        rows={factories.map((c) => ({
          id: c.ID,
          cells: [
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
                money(k.Limit),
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
