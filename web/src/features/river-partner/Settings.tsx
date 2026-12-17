import { useTranslation } from 'react-i18next'

import { CopyButton } from '@/components/copy-button'
import { Button } from '@/components/ui/button'

import { Grid } from './Grid'
import { limitDefaults, money, balances } from './lib/balances'
import { ResellerDetails } from './ResellerDetails'
import type { PanelProps } from './types'

export function Settings(props: PanelProps) {
  const { t } = useTranslation()
  const { a, data, edit, section } = props
  if (section === 'staff') {
    return (
      <>
        <div className='flex flex-wrap gap-2'>
          <Button
            onClick={() =>
              edit({ title: 'Invite staff', action: { Op: 'staff' } })
            }
          >
            {t('Invite staff')}
          </Button>
          <Button
            variant='outline'
            onClick={() =>
              edit({
                title: 'Cancel unused team invitations',
                action: { Op: 'cancelInvitation' },
              })
            }
          >
            {t('Cancel unused team invitations')}
          </Button>
        </div>
        <Grid
          title='Team members'
          columns={[
            'User ID',
            'Team role',
            'Customers',
            'Permissions',
            'Status',
          ]}
          rows={(data.members ?? [])
            .filter((m) => !m.Customer)
            .map((m) => ({
              id: String(m.UserID),
              cells: [
                m.UserID,
                t(m.Role === 'customer' ? 'End customer' : m.Role),
                m.Scope?.join(', ') || t('All'),
                m.Permissions?.join(', ') || '',
                m.Enabled ? t('Enabled') : t('Disabled'),
              ],
              actions: m.Role !== 'owner' && (
                <>
                  <Button
                    size='sm'
                    variant='outline'
                    onClick={() =>
                      edit({
                        title: 'Edit permissions',
                        action: { Op: 'staffPolicy', UserID: m.UserID },
                        defaults: {
                          Role: m.Role,
                          Scope: m.Scope?.join(', ') || '',
                          Permissions: m.Permissions?.join(', ') || '',
                        },
                      })
                    }
                  >
                    {t('Edit permissions')}
                  </Button>
                  <Button
                    variant='outline'
                    size='sm'
                    onClick={() =>
                      edit({
                        title: m.Enabled ? 'Remove member' : 'Enable',
                        action: {
                          Op: 'member',
                          UserID: m.UserID,
                          Enabled: !m.Enabled,
                        },
                      })
                    }
                  >
                    {m.Enabled ? t('Remove member') : t('Enable')}
                  </Button>
                </>
              ),
            }))}
        />
      </>
    )
  }
  if (section === 'payments') {
    return (
      <div className='space-y-4'>
        <p className='whitespace-pre-wrap'>{a.Offline}</p>
        <Button
          onClick={() =>
            edit({
              title: 'Offline collection',
              action: { Op: 'offline' },
              defaults: {
                Offline: a.Offline,
                Method: a.CollectionMethod || '',
                Currency: a.CollectionCurrency || 'USD',
                Exchange: String((a.CollectionExchange || 1000000) / 1000000),
              },
            })
          }
        >
          {t('Offline collection')}
        </Button>
        <h2>Stripe · {t(a.ActiveMode || 'off')}</h2>
        {a.AllowPayments ? (
          <>
            <p>{t('Webhook URL')}</p>
            {['live', 'test'].map((mode) => {
              const url = `${data.site}/api/river/stripe/${a.ID}/${mode}`
              return (
                <div key={mode} className='flex items-center gap-2'>
                  <code className='break-all'>{url}</code>
                  <CopyButton value={url} />
                </div>
              )
            })}
            <Button
              variant='outline'
              onClick={() =>
                edit({
                  title: 'Configure Stripe',
                  action: { Op: 'merchant' },
                  defaults: { Mode: a.ActiveMode || 'off' },
                })
              }
            >
              {t('Configure Stripe')}
            </Button>
          </>
        ) : (
          <p>{t('Contact the platform for access.')}</p>
        )}
      </div>
    )
  }
  if (section === 'branding') {
    const b = a.Brand
    return (
      <div className='space-y-4'>
        <h2>{b.Name || a.Name}</h2>
        <p>{b.Slogan}</p>
        <p>{b.Contact}</p>
        {a.AllowBrand ? (
          <>
            <Button
              onClick={() =>
                edit({
                  title: 'Partner branding',
                  action: { Op: 'brand' },
                  defaults: {
                    Name: b.Name || a.Name,
                    Logo: b.Logo,
                    Domain: b.Domain,
                    Contact: b.Contact,
                    Slogan: b.Slogan,
                    Home: b.Home,
                    Help: b.Help,
                    Terms: b.Terms,
                  },
                })
              }
            >
              {t('Edit')}
            </Button>
            {b.Domain && (
              <p>
                _river.{b.Domain} · TXT · {b.Challenge}{' '}
                <CopyButton value={b.Challenge} />
              </p>
            )}
            {b.Domain && (
              <Button
                disabled={b.Verified}
                variant='outline'
                onClick={() =>
                  edit({ title: 'Verify domain', action: { Op: 'verify' } })
                }
              >
                {b.Verified ? t('Verified') : t('Verify domain')}
              </Button>
            )}
          </>
        ) : (
          <p>{t('Contact the platform for access.')}</p>
        )}
      </div>
    )
  }
  if (!a.V2) {
    return (
      <>
        <p role='alert'>
          {t(
            'Cutover disables legacy keys. Reissue credentials after linking customer accounts.'
          )}
        </p>
        <Grid
          title='Migration inventory'
          columns={[
            'End customers',
            'API Keys',
            'Orders',
            'Available procurement',
            'Allocated',
            'Pending checkout',
            'In-flight requests',
          ]}
          rows={[
            {
              id: String(a.ID),
              cells: [
                Object.keys(a.Customers).length,
                Object.keys(a.Keys).length,
                Object.keys(a.Orders).length,
                money(a.Available),
                money(balances(a).allocated),
                money(balances(a).pending),
                Object.keys(a.Holds).length,
              ],
            },
          ]}
        />
        <Grid
          title='Team members'
          columns={['Name', 'Team role', 'Customer ID', 'Status']}
          rows={(data.members ?? []).map((m) => ({
            id: m.Login || String(m.UserID),
            cells: [
              m.Login || '',
              t(m.Role === 'customer' ? 'End customer' : m.Role),
              m.Customer,
              m.Enabled ? t('Enabled') : t('Disabled'),
            ],
          }))}
        />
        <Button
          disabled={!!Object.keys(a.Holds).length}
          onClick={() =>
            edit({
              title: 'Migrate account',
              action: { Op: 'migrate' },
              defaults: {
                Amount: String(a.Available / 1e6),
                Limit: String(
                  (balances(a).allocated + balances(a).pending) / 1e6
                ),
              },
            })
          }
        >
          {t('Migrate account')}
        </Button>
      </>
    )
  }
  const pricingAction = a.State !== 'terminated' && (
    <Button
      size={section === 'manage' ? 'sm' : 'default'}
      onClick={() =>
        edit({
          title: 'Wholesale pricing',
          action: { Op: 'policy' },
          defaults: {
            ...limitDefaults(a),
            ProcurementInstructions: a.ProcurementInstructions,
            Group: a.Group,
            Rate: String(a.Wholesale / 10000),
            Contact: a.Contact,
            Plan: a.Plan,
            Threshold: String(a.Threshold / 1e6),
            CustomerLimit: String(a.CustomerLimit),
            AllowBrand: a.AllowBrand ? 'yes' : 'no',
            AllowPayments: a.AllowPayments ? 'yes' : 'no',
            Rates: Object.entries(a.Rates ?? {})
              .map(([key, value]) => `${key}=${value / 10000}`)
              .join(', '),
          },
        })
      }
    >
      {t('Wholesale pricing')}
    </Button>
  )
  const statusAction = a.State !== 'terminated' && (
    <Button
      size={section === 'manage' ? 'sm' : 'default'}
      variant='outline'
      onClick={() =>
        edit({
          title: 'Reseller status',
          action: { Op: 'agencyStatus' },
          defaults: { State: a.State },
        })
      }
    >
      {t('Reseller status')}
      {section !== 'manage' && ` · ${t(a.State)}`}
    </Button>
  )
  if (section === 'manage') {
    return (
      <ResellerDetails
        a={a}
        data={data}
        pricingAction={pricingAction || null}
        statusAction={statusAction || null}
      />
    )
  }
  return (
    <div className='space-y-4'>
      <p>
        {a.Name} · {a.Plan} · {a.Wholesale / 10000}× · {a.Contact}
      </p>
      <p>{a.Models?.join(', ')}</p>
      <p>
        {t('Available procurement')} {money(a.Available)} · {t('Allocated')}{' '}
        {money(balances(a).allocated)}
      </p>
      {a.State === 'terminated' ? (
        <p>{t('terminated')}</p>
      ) : (
        <div className='flex flex-wrap gap-2'>
          {pricingAction}
          {statusAction}
        </div>
      )}
    </div>
  )
}
