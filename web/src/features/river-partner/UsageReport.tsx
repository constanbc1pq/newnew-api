import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { StaticDataTable } from '@/components/data-table'
import { EmptyState } from '@/components/empty-state'
import { ErrorState } from '@/components/error-state'
import { LoadingState } from '@/components/loading-state'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { formatNumber } from '@/lib/format'

import { money } from './lib/balances'
import {
  exportUsage,
  firstPage,
  readUsage,
  usageColumns,
  type Cursor,
  type UsageRow,
  type UsageFilter,
  type ReportAgency,
} from './lib/usage'
import { download } from './lib/workbook'
import type { Actor } from './types'

export function UsageReport(props: {
  agency: ReportAgency
  actor: Actor
  customer?: string
}) {
  const { t } = useTranslation()
  const a = props.agency
  const awaitingSelection = a.ID === 0
  const fixed = props.customer || props.actor.Customer
  const initial: UsageFilter = {
    Customer: fixed || '',
    Key: '',
    Model: '',
    Request: '',
    Status: '',
    from: '',
    to: '',
  }
  const [draft, setDraft] = useState(initial)
  const [filter, setFilter] = useState(initial)
  const [history, setHistory] = useState<Cursor[]>([firstPage])
  const cursor = history.at(-1) ?? firstPage
  const [details, setDetails] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])
  const query = useQuery({
    enabled: !awaitingSelection,
    queryKey: [
      'river',
      props.actor.UserID,
      'usage',
      a.ID,
      props.actor.Role,
      props.actor.Scope,
      filter,
      cursor,
    ],
    queryFn: ({ signal }) => readUsage(a.ID, filter, cursor, 25, signal),
    gcTime: 0,
    retry: false,
  })
  const page = awaitingSelection
    ? { items: [], snapshot: 0, next: 0 }
    : query.data
  const columns = usageColumns(a, props.actor, t)
  const invalid = Boolean(draft.from && draft.to && draft.from > draft.to)
  const dirty = JSON.stringify(filter) !== JSON.stringify(draft)
  function apply(f: UsageFilter) {
    setFailed(false)
    setFilter(f)
    setDraft(f)
    setHistory([firstPage])
    if (!cursor.snapshot && JSON.stringify(f) === JSON.stringify(filter)) {
      void query.refetch()
    }
  }
  async function save(excel: boolean) {
    if (!page || controller.current) return
    const task = new AbortController()
    controller.current = task
    setBusy(true)
    setFailed(false)
    try {
      const blob = await exportUsage(
        a.ID,
        filter,
        columns,
        page.snapshot,
        excel,
        task.signal
      )
      if (!task.signal.aborted) {
        download(blob, `river-usage-${a.ID}${excel ? '.xlsx' : '.csv'}`)
      }
    } catch {
      if (!task.signal.aborted) setFailed(true)
    } finally {
      controller.current = null
      setBusy(false)
    }
  }
  const keys = Object.values(a.Keys).filter(
    (k) => !draft.Customer || k.Customer === draft.Customer
  )
  const blocked =
    busy || dirty || query.isFetching || query.isError || !page?.items.length
  return (
    <section className='min-w-0 space-y-4'>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!invalid && !busy && !awaitingSelection) apply(draft)
        }}
      >
        <fieldset
          disabled={busy || awaitingSelection}
          className='grid min-w-0 gap-3 text-sm sm:grid-cols-2 xl:grid-cols-4'
        >
          {!fixed && (
            <label>
              {t('Customer')}
              <NativeSelect
                className='mt-1 w-full'
                value={draft.Customer}
                onChange={(e) =>
                  setDraft({ ...draft, Customer: e.target.value, Key: '' })
                }
              >
                <NativeSelectOption value=''>{t('All')}</NativeSelectOption>
                {Object.values(a.Customers).map((c) => (
                  <NativeSelectOption key={c.ID} value={c.ID}>
                    {c.Name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </label>
          )}
          <label>
            {t('API Key Name')}
            <NativeSelect
              className='mt-1 w-full'
              value={draft.Key}
              onChange={(e) => setDraft({ ...draft, Key: e.target.value })}
            >
              <NativeSelectOption value=''>{t('All')}</NativeSelectOption>
              {keys.map((k) => (
                <NativeSelectOption key={k.ID} value={k.ID}>
                  {k.Name} · {k.Mask || k.ID}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </label>
          <label>
            {t('Model')}
            <Input
              className='mt-1'
              list='river-usage-models'
              maxLength={160}
              value={draft.Model}
              onChange={(e) => setDraft({ ...draft, Model: e.target.value })}
            />
          </label>
          <datalist id='river-usage-models'>
            {a.Models?.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
          <label>
            {t('Status')}
            <NativeSelect
              className='mt-1 w-full'
              value={draft.Status}
              onChange={(e) => setDraft({ ...draft, Status: e.target.value })}
            >
              <NativeSelectOption value=''>{t('All')}</NativeSelectOption>
              {['settled', 'released', 'review'].map((s) => (
                <NativeSelectOption key={s} value={s}>
                  {t(s)}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </label>
          <label>
            {t('Start date')}
            <Input
              className='mt-1'
              type='date'
              min='1970-01-01'
              aria-invalid={invalid}
              value={draft.from}
              onChange={(e) => setDraft({ ...draft, from: e.target.value })}
            />
          </label>
          <label>
            {t('End date')}
            <Input
              className='mt-1'
              type='date'
              min='1970-01-01'
              aria-invalid={invalid}
              value={draft.to}
              onChange={(e) => setDraft({ ...draft, to: e.target.value })}
            />
          </label>
          <label>
            {t('Request ID')}
            <Input
              className='mt-1'
              maxLength={160}
              value={draft.Request}
              onChange={(e) => setDraft({ ...draft, Request: e.target.value })}
            />
          </label>
          <div className='flex items-end gap-2'>
            <Button type='submit' disabled={invalid || query.isFetching}>
              {t('Search')}
            </Button>
            <Button
              type='button'
              variant='outline'
              onClick={() => apply(initial)}
            >
              {t('Reset')}
            </Button>
          </div>
        </fieldset>
        {invalid && (
          <p role='alert' className='text-destructive text-sm'>
            {t('End date must be on or after start date')}
          </p>
        )}
      </form>
      <div className='flex flex-wrap items-center gap-2'>
        <Button
          size='sm'
          variant='outline'
          aria-pressed={details}
          onClick={() => setDetails(!details)}
        >
          {details ? t('Summary') : t('All columns')}
        </Button>
        <span className='text-muted-foreground mr-auto text-xs'>
          {t(
            'Exports include all matching rows and columns in USD. Dates use local time.'
          )}
        </span>
        {busy ? (
          <Button variant='outline' onClick={() => controller.current?.abort()}>
            {t('Cancel')}
          </Button>
        ) : (
          <>
            <Button
              size='sm'
              variant='outline'
              disabled={blocked}
              onClick={() => void save(false)}
            >
              CSV
            </Button>
            <Button
              size='sm'
              disabled={blocked}
              onClick={() => void save(true)}
            >
              {t('Export Excel')}
            </Button>
          </>
        )}
      </div>
      {failed && (
        <p role='alert' className='text-destructive text-sm'>
          {t('Export failed. Retry or narrow the date range.')}
        </p>
      )}
      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState onRetry={() => void query.refetch()} />}
      {page && !query.isError && (
        <>
          <StaticDataTable
            data={page.items}
            getRowKey={(r) => r.ID}
            emptyContent={
              <EmptyState
                title={
                  awaitingSelection ? t('Select reseller') : t('No records')
                }
              />
            }
            columns={columns
              .filter(
                (c) =>
                  (details || !c.detail) &&
                  (c.title !== t('Generated images') ||
                    page.items.some((r) => r.Images > 0))
              )
              .map((c) => ({
                id: c.title,
                header: c.title,
                cellClassName: 'whitespace-nowrap tabular-nums',
                cell: (r: UsageRow) => {
                  const value = c.read(r)
                  if (value === undefined || value === '') return '—'
                  if (typeof value === 'string') return value
                  if (c.money) return money(Math.round(value * 1e6))
                  if (c.rate) return `${String(value)}×`
                  return formatNumber(value)
                },
              }))}
          />
          <div className='flex items-center justify-end gap-2'>
            <Button
              size='sm'
              variant='outline'
              disabled={busy || dirty || history.length === 1}
              onClick={() => setHistory(history.slice(0, -1))}
            >
              {t('Previous')}
            </Button>
            {formatNumber(history.length)}
            <Button
              size='sm'
              variant='outline'
              disabled={busy || dirty || !page.next}
              onClick={() =>
                setHistory([
                  ...history.map((entry) =>
                    entry.snapshot
                      ? entry
                      : { ...entry, snapshot: page.snapshot }
                  ),
                  { snapshot: page.snapshot, before: page.next },
                ])
              }
            >
              {t('Next')}
            </Button>
          </div>
        </>
      )}
    </section>
  )
}
