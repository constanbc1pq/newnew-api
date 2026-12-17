import { useMutation, useQueryClient, useQuery } from '@tanstack/react-query'
import { Link, Navigate } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { EmptyState } from '@/components/empty-state'
import { ErrorState } from '@/components/error-state'
import { SectionPageLayout } from '@/components/layout'
import { LoadingState } from '@/components/loading-state'
import { StatusBadge, type StatusVariant } from '@/components/status-badge'
import {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { Button } from '@/components/ui/button'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { api } from '@/lib/api'

import { ActionDialog } from './ActionDialog'
import { ActivationPanel } from './ActivationPanel'
import { useRiverIdentity, useRiverView, sendRiver } from './api'
import { Customers, Keys, CustomerDefaults } from './Customers'
import { Grid } from './Grid'
import { money } from './lib/balances'
import { canOpen, platformSections, partnerSections } from './navigation'
import { Orders, Transactions } from './Orders'
import { Plans } from './Plans'
import { Reports } from './Reports'
import { Settings } from './Settings'
import type { Edit, View, PanelProps } from './types'
import { UsageReport } from './UsageReport'

const statusTones: Record<string, StatusVariant> = {
  active: 'success',
  paused: 'warning',
  frozen: 'danger',
  terminated: 'neutral',
}

function UsageLink(props: { agency?: number }) {
  const { t } = useTranslation()
  return (
    <Button
      size='sm'
      variant='outline'
      render={
        <Link
          to='/dashboard/resellers/$page'
          params={{ page: 'usage' }}
          search={{ agency: props.agency || undefined }}
        />
      }
    >
      {t('Customer usage')}
    </Button>
  )
}

function BusinessPanel(props: PanelProps) {
  const { t } = useTranslation()
  const { a, data, section, customer } = props
  const admin = data.actor.Role === 'platform'
  const [before, setBefore] = useState<number>()
  const [tab, setTab] = useState('overview')
  const tabs = [
    ['overview', 'Overview'],
    ['keys', 'API Keys'],
    ['orders', 'Orders'],
    ['usage', 'Usage Logs'],
    ...(['owner', 'finance'].includes(data.actor.Role)
      ? [['audit', 'Audit Logs']]
      : []),
  ]
  const more = useQuery({
    queryKey: ['river', data.actor.UserID, 'history', a.ID, before],
    gcTime: 0,
    enabled: !!before,
    queryFn: () =>
      sendRiver<View>(
        JSON.stringify({ Agency: a.ID, Before: before, Action: { Op: 'view' } })
      ),
  })
  if (!a.V2) return admin ? <Settings {...props} /> : <ErrorState />
  if (customer && !a.Customers[customer]) {
    return <ErrorState title={t('Access denied')} />
  }
  const history = before ? more.data : data
  return (
    <>
      {customer && (
        <div className='space-y-2'>
          <h2 className='font-semibold'>
            {a.Customers[customer].Name} · {customer} ·{' '}
            {a.Customers[customer].Enabled ? t('Enabled') : t('Disabled')}
          </h2>
          {tab === 'overview' &&
            a.Customers[customer].UserID > 0 &&
            !a.Customers[customer].Transferred &&
            (data.actor.Role === 'owner' ||
              data.actor.Role === 'sales' ||
              data.actor.Permissions?.includes('create')) && (
              <ActivationPanel
                key={customer}
                agency={a.ID}
                customer={customer}
                user={a.Customers[customer].UserID}
                manage={() => setTab('keys')}
              />
            )}
          <div className='flex flex-wrap gap-2'>
            {tabs.map(([key, label]) => (
              <Button
                key={key}
                size='sm'
                aria-pressed={key === tab}
                variant={key === tab ? 'default' : 'outline'}
                onClick={() => {
                  setTab(key)
                  setBefore(undefined)
                }}
              >
                {t(label)}
              </Button>
            ))}
          </div>
        </div>
      )}
      {(['overview', 'reports'].includes(section) ||
        (customer && tab === 'overview')) && <Reports {...props} />}
      {section === 'defaults' && !admin && <CustomerDefaults {...props} />}
      {(['customers', 'transfers'].includes(section) ||
        (section === 'pricing' && !admin)) && <Customers {...props} />}
      {(section === 'keys' || (customer && tab === 'keys')) && (
        <Keys {...props} />
      )}
      {(['orders', 'transfers', 'wallet', 'reconciliation'].includes(section) ||
        (customer && tab === 'orders')) && <Orders {...props} />}
      {(['staff', 'branding', 'payments', 'list', 'manage'].includes(section) ||
        (admin && section === 'pricing')) && <Settings {...props} />}
      {(section === 'usage' || (customer && tab === 'usage')) && (
        <UsageReport
          key={JSON.stringify([a.ID, customer, data.actor])}
          agency={a}
          actor={data.actor}
          customer={customer}
        />
      )}
      {(['reconciliation', 'audit'].includes(section) ||
        (customer && tab === 'audit')) && (
        <>
          {before && more.isLoading && <LoadingState />}
          {before && more.isError && (
            <ErrorState onRetry={() => void more.refetch()} />
          )}
          {history && (
            <Transactions
              {...props}
              section={customer ? tab : section}
              data={{ ...data, events: history.events }}
            />
          )}
          <div className='flex gap-2'>
            {before && (
              <Button variant='outline' onClick={() => setBefore(undefined)}>
                {t('Latest activity')}
              </Button>
            )}
            {history?.next && (
              <Button variant='outline' onClick={() => setBefore(history.next)}>
                {t('Older activity')}
              </Button>
            )}
          </div>
        </>
      )}
    </>
  )
}

type Props = {
  platform?: boolean
  customerView?: boolean
  section: string
  customer?: string
  user?: number
  initialAgency?: number
}
export function RiverWorkspace(props: Props) {
  const { t } = useTranslation()
  const [agency, select] = useState(props.initialAgency ?? 0)
  const [edit, setEdit] = useState<Edit>()
  const [offset, setOffset] = useState(0)
  const query = useRiverView(agency, offset)
  const identity = useRiverIdentity()
  const client = useQueryClient()
  const decline = useMutation({
    mutationFn: () =>
      api.post(
        '/api/river/invite',
        { Code: '' },
        { headers: { 'X-River-Console': '1' } }
      ),
    onSuccess: () => client.invalidateQueries({ queryKey: ['river'] }),
  })
  const code = identity.data?.Invitation
  const data = query.data
  if (query.isLoading || identity.isLoading) return <LoadingState />
  if (query.isError || !data) {
    return <ErrorState onRetry={() => void query.refetch()} />
  }
  const admin = data.actor.Role === 'platform'
  const isCustomer = data.actor.Role === 'customer'
  const direct = data.actor.Role === 'direct'
  const a = data.agency
  const link = direct ? data.link : null
  const invite = direct && !link && code && /^[a-f0-9]{64}$/.test(code)
  const onboarding = invite || !!link
  if (!onboarding && direct) return <Navigate to='/dashboard' />
  if (!onboarding && !props.customerView && isCustomer) {
    return <Navigate to='/wallet' />
  }
  if (!onboarding && admin && !props.platform) {
    return (
      <Navigate
        to='/dashboard/resellers/$page'
        params={{ page: props.section === 'usage' ? 'usage' : 'overview' }}
        search={{ agency: props.initialAgency }}
        replace
      />
    )
  }
  if (
    !onboarding &&
    !(props.customerView && isCustomer) &&
    !canOpen(data.actor, props.section, Boolean(props.platform))
  ) {
    return <ErrorState title={t('Access denied')} />
  }
  const managing = admin && props.section === 'manage'
  if (
    managing &&
    (!a || !props.initialAgency || a.ID !== props.initialAgency)
  ) {
    return (
      <Navigate
        to='/dashboard/resellers/$page'
        params={{ page: 'list' }}
        search={{}}
        replace
      />
    )
  }
  const sections: Record<string, string> = admin
    ? platformSections
    : partnerSections
  let title = sections[props.section] || 'Overview'
  if (link) title = 'Reseller association request'
  if (invite) title = 'Accept invitation'
  if (isCustomer) {
    title = (
      {
        overview: 'Overview',
        usage: 'Usage Logs',
        wallet: 'Wallet',
        keys: 'API Keys',
      } as Record<string, string>
    )[props.section]
  }
  const owner = data.agencies?.find((row) => row.Owner === props.user)
  const agencies = data.agencies ?? []
  return (
    <SectionPageLayout>
      <SectionPageLayout.Breadcrumb>
        {managing ? (
          <Breadcrumb aria-label={t('Reseller management')}>
            <BreadcrumbList>
              <BreadcrumbItem>
                <BreadcrumbLink
                  render={
                    <Link
                      to='/dashboard/resellers/$page'
                      params={{ page: 'list' }}
                      search={{}}
                    />
                  }
                >
                  {t('Reseller list')}
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>{t('Reseller management')}</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
        ) : null}
      </SectionPageLayout.Breadcrumb>
      <SectionPageLayout.Title>
        {managing && a ? (
          <span className='flex min-w-0 items-center gap-3'>
            <span title={a.Name} className='min-w-0 truncate'>
              {a.Name}
            </span>
            <StatusBadge
              label={t(a.State)}
              variant={statusTones[a.State] ?? 'neutral'}
              copyable={false}
              className='shrink-0'
            />
          </span>
        ) : (
          t(title)
        )}
      </SectionPageLayout.Title>
      <SectionPageLayout.Actions>
        {admin && props.section === 'overview' && <UsageLink agency={agency} />}
        {['overview', 'reports'].includes(props.section) && !onboarding && (
          <NativeSelect
            aria-label={t('Time zone')}
            value={offset}
            onChange={(e) => setOffset(Number(e.target.value))}
          >
            {[
              ...new Set([
                0,
                480,
                -new Date().getTimezoneOffset(),
                ...Array.from({ length: 27 }, (_, i) => (i - 12) * 60),
              ]),
            ].map((n) => (
              <NativeSelectOption key={n} value={n}>
                UTC{n >= 0 ? '+' : ''}
                {n / 60}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
        {admin && !managing && props.section !== 'plans' && (
          <NativeSelect
            value={String(agency)}
            aria-label={t('Reseller')}
            onChange={(e) => select(Number(e.target.value))}
          >
            <NativeSelectOption value='0'>
              {t('Select reseller')}
            </NativeSelectOption>
            {agencies.map((item) => (
              <NativeSelectOption key={item.ID} value={String(item.ID)}>
                {item.Name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
        <Button
          variant='outline'
          disabled={query.isFetching}
          onClick={() => {
            void query.refetch()
            if (props.section === 'usage' && a) {
              void client.invalidateQueries({
                queryKey: ['river', data.actor.UserID, 'usage', a.ID],
              })
            }
          }}
        >
          {t('Refresh')}
        </Button>
      </SectionPageLayout.Actions>
      <SectionPageLayout.Content>
        <div className='min-w-0 space-y-6 pb-10'>
          {link && (
            <section className='grid max-w-xl gap-4 rounded-xl border p-5'>
              <p className='font-semibold'>
                {link.Agency} · {link.Name}
              </p>
              <p className='text-muted-foreground text-sm'>
                {t(
                  'Confirm to use this account as an end customer of this reseller. They can manage your reseller balance and keys and view usage. Existing personal assets require platform review.'
                )}
              </p>
              <div className='flex flex-wrap gap-2'>
                <Button
                  onClick={() =>
                    setEdit({
                      title: 'Confirm association',
                      action: { Op: 'confirmLink', Customer: link.Customer },
                    })
                  }
                >
                  {t('Confirm association')}
                </Button>
                <Button
                  variant='outline'
                  onClick={() =>
                    setEdit({
                      title: 'Decline association',
                      action: { Op: 'declineLink', Customer: link.Customer },
                    })
                  }
                >
                  {t('Decline association')}
                </Button>
              </div>
            </section>
          )}
          {invite && (
            <p>
              {identity.data?.InviteAgency} ·{' '}
              {t(
                identity.data?.InviteRole &&
                  identity.data.InviteRole !== 'customer'
                  ? identity.data.InviteRole
                  : 'End customer'
              )}{' '}
              · {identity.data?.InviteCustomer}
            </p>
          )}
          {invite && (
            <Button
              variant='outline'
              disabled={decline.isPending}
              onClick={() => decline.mutate()}
            >
              {t('Decline invitation')}
            </Button>
          )}
          {invite && (
            <Button
              onClick={() =>
                setEdit({
                  title: 'Accept invitation',
                  action: {
                    Op: 'accept',
                    Reference: code,
                    CustomerLabel: identity.data?.InviteCustomer,
                    InviteRole: identity.data?.InviteRole,
                  },
                })
              }
            >
              {t('Accept invitation')}
            </Button>
          )}
          {admin && props.section === 'plans' && (
            <Plans plans={data.plans ?? []} edit={setEdit} />
          )}
          {admin && props.section === 'usage' && !a && (
            <UsageReport
              actor={data.actor}
              agency={{ ID: 0, Keys: {}, Customers: {}, Models: [] }}
            />
          )}
          {admin && props.section !== 'plans' && props.section !== 'usage' && (
            <>
              {props.section === 'overview' && !a && (
                <div className='grid gap-4 sm:grid-cols-2 xl:grid-cols-4'>
                  {[
                    [t('Reseller list'), agencies.length],
                    [
                      t('Customers'),
                      agencies.reduce((n, row) => n + row.Count, 0),
                    ],
                    [
                      t('Available procurement'),
                      money(agencies.reduce((n, row) => n + row.Available, 0)),
                    ],
                    [t('Pending approvals'), data.requests?.length || 0],
                  ].map(([label, value]) => (
                    <div key={label} className='rounded-xl border p-4'>
                      <p className='text-muted-foreground text-sm'>{label}</p>
                      <p className='text-2xl font-semibold tabular-nums'>
                        {value}
                      </p>
                    </div>
                  ))}
                </div>
              )}
              {props.section === 'list' && (
                <Button
                  onClick={() =>
                    owner
                      ? select(owner.ID)
                      : setEdit({
                          title: 'Enable reseller',
                          action: { Op: 'agency' },
                          defaults: {
                            UserID: props.user ? String(props.user) : '',
                          },
                        })
                  }
                >
                  {owner ? t('View reseller') : t('Enable reseller')}{' '}
                  {props.user}
                </Button>
              )}
              {(!a || props.section === 'list') && (
                <Grid
                  title='Reseller list'
                  columns={[
                    'Reseller',
                    'User ID',
                    'Status',
                    'Customers',
                    'Available procurement',
                  ]}
                  rows={agencies.map((item) => ({
                    id: String(item.ID),
                    cells: [
                      item.Name,
                      item.Owner,
                      t(item.State),
                      item.Count,
                      money(item.Available),
                    ],
                    actions: (
                      <>
                        {['overview', 'list'].includes(props.section) ? (
                          <Button
                            variant='outline'
                            size='sm'
                            render={
                              <Link
                                to='/dashboard/resellers/$page'
                                params={{ page: 'manage' }}
                                search={{ agency: item.ID }}
                              />
                            }
                          >
                            {t('Manage')}
                          </Button>
                        ) : (
                          <Button
                            variant='outline'
                            size='sm'
                            onClick={() => select(item.ID)}
                          >
                            {t('Select')}
                          </Button>
                        )}
                        {['overview', 'list'].includes(props.section) && (
                          <>
                            <UsageLink agency={item.ID} />
                            <Button
                              size='sm'
                              variant='outline'
                              render={
                                <Link
                                  to='/dashboard/resellers/$page'
                                  params={{ page: 'orders' }}
                                  search={{ agency: item.ID }}
                                />
                              }
                            >
                              {t('Procurement wallet')}
                            </Button>
                          </>
                        )}
                      </>
                    ),
                  }))}
                />
              )}
              {['overview', 'list'].includes(props.section) &&
                Boolean(data.requests?.length) && (
                  <Grid
                    title='Pending approvals'
                    columns={[
                      'User ID',
                      'Reseller',
                      'Customer ID',
                      'Type',
                      'Target',
                    ]}
                    rows={(data.requests ?? []).map((r) => ({
                      id: String(r.UserID),
                      cells: [
                        r.UserID,
                        r.Agency,
                        r.Customer,
                        t(
                          r.Kind === 'transfer'
                            ? 'Change customer affiliation'
                            : r.Kind
                        ),
                        r.Target,
                      ],
                      actions:
                        r.Agency !== agency ? (
                          <Button onClick={() => select(r.Agency)}>
                            {t('Select reseller')}
                          </Button>
                        ) : (
                          <>
                            <Button
                              onClick={() =>
                                setEdit({
                                  title: 'Approve',
                                  action: {
                                    Op:
                                      r.Kind === 'claim' || r.Kind === 'review'
                                        ? 'approveBinding'
                                        : 'transfer',
                                    UserID: r.UserID,
                                    Customer: r.Customer,
                                    Target: r.Target,
                                  },
                                })
                              }
                            >
                              {t('Approve')}
                            </Button>
                            <Button
                              variant='outline'
                              onClick={() =>
                                setEdit({
                                  title: 'Reject',
                                  action: {
                                    Op: 'rejectBinding',
                                    UserID: r.UserID,
                                  },
                                })
                              }
                            >
                              {t('Reject')}
                            </Button>
                          </>
                        ),
                    }))}
                  />
                )}
              {!a && !agencies.length && (
                <EmptyState title={t('Select reseller')} />
              )}
            </>
          )}
          {managing && a && !a.V2 && (
            <div className='flex flex-wrap gap-2'>
              <Button
                variant='outline'
                size='sm'
                render={
                  <Link
                    to='/dashboard/resellers/$page'
                    params={{ page: 'customers' }}
                    search={{ agency: a.ID }}
                  />
                }
              >
                {t('End customers')}
              </Button>
              <UsageLink agency={a.ID} />
              <Button
                variant='outline'
                size='sm'
                render={
                  <Link
                    to='/dashboard/resellers/$page'
                    params={{ page: 'orders' }}
                    search={{ agency: a.ID }}
                  />
                }
              >
                {t('Procurement wallet')}
              </Button>
            </div>
          )}
          {a && props.section !== 'plans' && (
            <BusinessPanel
              key={a.ID + props.section + offset}
              offset={offset}
              a={a}
              data={data}
              edit={setEdit}
              section={props.section}
              customer={props.customer}
              select={select}
            />
          )}
          {edit && (
            <ActionDialog
              key={edit.action.Op}
              next={setEdit}
              edit={edit}
              view={data}
              select={select}
              close={() => setEdit(undefined)}
            />
          )}
        </div>
      </SectionPageLayout.Content>
    </SectionPageLayout>
  )
}
