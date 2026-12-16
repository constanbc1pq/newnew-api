import dayjs from 'dayjs'
import type { TFunction } from 'i18next'

import { sendRiver } from '../api'
import type { Actor, Agency } from '../types'
import { spreadsheet, type Cell } from './workbook'

type Metrics = {
  StartedUS: number
  FirstMS: number | null
  DurationMS: number
  CacheRead: number | null
  CacheWrite: number | null
  Endpoint: string
  IP: string
  Effort: string
  Stream: boolean
  Mode: string
}
export type UsageRow = {
  ID: string
  Time: number
  Customer: string
  Key: string
  KeyName: string
  Model: string
  Status: string
  InputTokens: number
  OutputTokens: number
  Images: number
  Metrics: Metrics | null
  Wholesale?: number
  Retail: number
  Original?: number
  Cost?: number
  Orders?: string[]
  PriceVersion?: number
}
export type UsageFilter = {
  Customer: string
  Key: string
  Model: string
  Request: string
  Status: string
  from: string
  to: string
}
export type Cursor = { snapshot: number; before: number }
type UsagePage = { items: UsageRow[]; next: number; snapshot: number }
export type ReportAgency = Pick<Agency, 'ID' | 'Customers' | 'Keys' | 'Models'>
export const firstPage = { snapshot: 0, before: 0 }
export async function readUsage(
  agency: number,
  f: UsageFilter,
  cursor: Cursor,
  limit: number,
  signal: AbortSignal
) {
  const { from, to, ...values } = f
  const Report = {
    ...values,
    Request: f.Request.trim(),
    From: from ? dayjs(from).startOf('day').unix() : 0,
    Until: to ? dayjs(to).add(1, 'day').startOf('day').unix() : 0,
    Limit: limit,
    Snapshot: cursor.snapshot,
  }
  const page = await sendRiver<UsagePage>(
    JSON.stringify({
      Agency: agency,
      Before: cursor.before,
      Action: { Op: 'view', Report },
    }),
    undefined,
    signal
  )
  if (
    !Array.isArray(page.items) ||
    !Number.isSafeInteger(page.snapshot) ||
    !Number.isSafeInteger(page.next) ||
    page.next < 0 ||
    page.next > page.snapshot ||
    (cursor.snapshot && cursor.snapshot !== page.snapshot) ||
    (cursor.before && page.next >= cursor.before)
  ) {
    throw new Error('Invalid report page')
  }
  return page
}

type Column = {
  title: string
  read: (r: UsageRow) => Cell
  detail?: boolean
  money?: boolean
  rate?: boolean
}
function timestamp(row: UsageRow) {
  const us = row.Metrics?.StartedUS
  if (!us) return dayjs.unix(row.Time).format('YYYY-MM-DD HH:mm:ss Z')
  const d = dayjs(Math.floor(us / 1000))
  return (
    d.format('YYYY-MM-DD HH:mm:ss.') +
    String(us % 1000000).padStart(6, '0') +
    d.format(' Z')
  )
}
function amount(value?: number) {
  return value === undefined ? undefined : value / 1e6
}
export function usageColumns(
  a: ReportAgency,
  actor: Actor,
  t: TFunction
): Column[] {
  const financial = ['platform', 'owner', 'finance'].includes(actor.Role)
  const columns: Column[] = [
    { title: t('Time'), read: timestamp },
    {
      title: t('Customer'),
      read: (r) => a.Customers[r.Customer]?.Name || r.Customer,
    },
    {
      title: t('API Key Name'),
      read: (r) => r.KeyName || a.Keys[r.Key]?.Name || r.Key,
    },
    { title: t('Model'), read: (r) => r.Model },
    { title: t('Status'), read: (r) => t(r.Status) },
    { title: t('Input tokens'), read: (r) => r.InputTokens },
    { title: t('Output tokens'), read: (r) => r.OutputTokens },
    {
      title: t('Cache read tokens'),
      read: (r) => r.Metrics?.CacheRead ?? undefined,
    },
    {
      title: t('Cache creation tokens'),
      read: (r) => r.Metrics?.CacheWrite ?? undefined,
    },
    { title: t('Generated images'), read: (r) => r.Images },
    {
      title: t('Customer charge'),
      money: true,
      read: (r) => (r.Status === 'review' ? undefined : amount(r.Retail)),
    },
  ]
  if (financial) {
    columns.push(
      {
        title: t('Procurement cost'),
        money: true,
        read: (r) => (r.Status === 'review' ? undefined : amount(r.Cost)),
      },
      {
        title: t('Gross profit'),
        money: true,
        read: (r) =>
          r.Cost === undefined || r.Status === 'review'
            ? undefined
            : amount(r.Retail - r.Cost),
      },
      {
        title: t('Before wholesale multiplier'),
        money: true,
        read: (r) => amount(r.Original),
        detail: true,
      },
      {
        title: t('Wholesale multiplier'),
        rate: true,
        read: (r) => (r.Wholesale ? r.Wholesale / 10000 : undefined),
        detail: true,
      },
      { title: t('Price version'), read: (r) => r.PriceVersion, detail: true },
      { title: t('Order ID'), read: (r) => r.Orders?.join(', '), detail: true }
    )
  }
  columns.push(
    { title: t('Request ID'), read: (r) => r.ID },
    {
      title: t('Reasoning effort'),
      read: (r) => r.Metrics?.Effort,
      detail: true,
    },
    {
      title: t('Inbound endpoint'),
      read: (r) => r.Metrics?.Endpoint,
      detail: true,
    },
    {
      title: t('Request type'),
      read: (r) => {
        if (!r.Metrics) return
        return r.Metrics.Stream ? t('Streaming') : t('Non-streaming')
      },
      detail: true,
    },
    {
      title: t('Billing mode'),
      read: (r) => {
        if (!r.Metrics) return
        return r.Metrics.Mode === 'fixed' ? t('Per request') : t('Metered')
      },
      detail: true,
    },
    {
      title: t('First response (ms)'),
      read: (r) => r.Metrics?.FirstMS ?? undefined,
      detail: true,
    },
    {
      title: t('Duration (ms)'),
      read: (r) => r.Metrics?.DurationMS,
      detail: true,
    }
  )
  if (['owner', 'platform'].includes(actor.Role)) {
    columns.push({
      title: t('IP address'),
      read: (r) => r.Metrics?.IP,
      detail: true,
    })
  }
  return columns
}

export async function exportUsage(
  agency: number,
  filter: UsageFilter,
  columns: Column[],
  snapshot: number,
  excel: boolean,
  signal: AbortSignal
) {
  const sheet = spreadsheet(
    excel,
    columns.map((c) => (c.money ? `${c.title} (USD)` : c.title))
  )
  let cursor = { snapshot, before: 0 }
  do {
    const page = await readUsage(agency, filter, cursor, 500, signal)
    signal.throwIfAborted()
    sheet.append(page.items.map((row) => columns.map((c) => c.read(row))))
    cursor = { snapshot: page.snapshot, before: page.next }
  } while (cursor.before)
  return sheet.file()
}
