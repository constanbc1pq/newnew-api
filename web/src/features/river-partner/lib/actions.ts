import { z } from 'zod'
import { parseTimestampFromInput, formatTimestampForInput } from '@/lib/format'
import type { Action, Agency, Edit } from '../types'

export const inputSchema = z.record(z.string(), z.string().max(2000))
export type Fields = z.infer<typeof inputSchema>

const limits = ['MaxConcurrent', 'Daily', 'Monthly', 'RPM', 'Models']
const policy = [
  'Contact',
  'ProcurementInstructions',
  'Plan',
  'Group',
  'Rate',
  'Rates',
  'Threshold',
  'CustomerLimit',
  'AllowBrand',
  'AllowPayments',
  ...limits,
]
const customer = ['Contact', 'Note', 'Rate', 'SelfKeys', ...limits]
const fields: Record<string, string[]> = {
  agency: ['UserID', 'Name', ...policy],
  policy,
  customer: ['Name', ...customer],
  pricing: customer,
  defaults: ['Rate'],
  agencyStatus: ['State', 'Note'],
  migrate: ['UserID', 'Amount', 'Limit', 'Note'],
  issue: ['Names', 'Limit', 'Expires', 'IPs', ...limits],
  limit: ['Limit'],
  invitation: ['Expires', 'Reusable'],
  staffPolicy: ['Role', 'Scope', 'Permissions'],
  staff: ['Role', 'Expires', 'Scope', 'Permissions'],
  receipt: [
    'Currency',
    'OriginalAmount',
    'Exchange',
    'Fee',
    'Method',
    'Reference',
    'PaidAt',
    'Note',
  ],
  procure: ['Amount', 'Method', 'Reference', 'Note'],
  procureOnline: ['Amount'],
  proof: ['Amount', 'Method', 'Reference', 'Note'],
  checkout: ['Amount'],
  procurementReturn: ['Amount', 'Reference', 'Note'],
  recover: ['Amount', 'Note'],
  refunded: ['Reference', 'Note'],
  paymentReview: ['Reference', 'Note'],
  resolve: ['Amount', 'Note'],
  merchant: ['Mode', 'Secret', 'Webhook'],
  offline: ['Offline'],
  brand: [
    'Name',
    'Logo',
    'Contact',
    'Domain',
    'Slogan',
    'Home',
    'Help',
    'Terms',
  ],
  accept: ['Name'],
  transferRequest: ['Target', 'Note'],
  approve: ['Note'],
  transfer: ['Note'],
}
export const labels: Record<string, string> = {
  ProcurementInstructions: 'Platform collection instructions',
  Names: 'Key names (one per line, up to 20)',
  UserID: 'Platform user ID',
  Name: 'Name',
  Contact: 'Contact',
  Plan: 'Wholesale plan',
  Group: 'Routing group',
  Rate: 'Price multiplier',
  Rates: 'Model multipliers (model=rate)',
  Threshold: 'Low balance threshold (USD)',
  CustomerLimit: 'Customer limit',
  AllowBrand: 'Custom branding',
  AllowPayments: 'Independent payments',
  MaxConcurrent: 'Concurrency',
  Daily: 'Daily limit (USD)',
  Monthly: 'Monthly limit (USD)',
  RPM: 'Requests per minute',
  Models: 'Models (comma separated)',
  Note: 'Notes',
  SelfKeys: 'Self-service keys',
  State: 'Reseller status',
  Amount: 'Amount (USD)',
  Limit: 'Spending limit (USD)',
  Expires: 'Expires at',
  IPs: 'Allowed IPs or networks',
  Reusable: 'Reusable invitation',
  Role: 'Team role',
  Scope: 'Customer IDs (optional)',
  Permissions: 'Extra permissions (keys, create, allocate, refund)',
  Currency: 'Currency',
  OriginalAmount: 'Amount received',
  Exchange: 'Local currency per USD',
  Fee: 'Fee (USD)',
  Method: 'Payment method',
  Reference: 'Payment reference',
  PaidAt: 'Received at',
  Mode: 'Stripe environment',
  Secret: 'Stripe API key',
  Webhook: 'Webhook signing secret',
  Offline: 'Bank details, payment links and instructions',
  Logo: 'Logo URL',
  Domain: 'Custom domain',
  Slogan: 'Slogan',
  Home: 'Introduction',
  Help: 'Help',
  Terms: 'Terms',
  Target: 'Target reseller ID (0 for direct)',
}
export const options: Record<string, string[]> = {
  State: ['active', 'paused', 'frozen', 'terminated'],
  Role: ['sales', 'support', 'finance'],
  Mode: ['off', 'test', 'live'],
  Currency: ['USD', 'CNY'],
  AllowPayments: ['no', 'yes'],
  AllowBrand: ['no', 'yes'],
  SelfKeys: ['yes', 'no'],
  Reusable: ['no', 'yes'],
}
export function fieldsFor(action: Action) {
  if (
    action.Op === 'accept' &&
    (action.CustomerLabel || action.InviteRole !== 'customer')
  )
    return []
  const keys = fields[action.Op] ?? []
  if (action.Op === 'invitation' && action.Customer) return ['Expires']
  return keys
}
export function initialFields(edit: Edit, a?: Agency): Fields {
  const now = Math.floor(Date.now() / 1000)
  const defaults: Fields = {
    Group: 'default',
    Plan: 'Standard',
    Rate: '1',
    MaxConcurrent: '1',
    Method: 'Bank transfer',
    Exchange: '1',
    PaidAt: formatTimestampForInput(now),
  }
  if (edit.action.Op === 'customer')
    defaults.Rate = String((a?.DefaultRate || 20000) / 10000)
  if (['invitation', 'staff'].includes(edit.action.Op))
    defaults.Expires = formatTimestampForInput(now + 86400)
  return Object.fromEntries(
    fieldsFor(edit.action).map((k) => [
      k,
      edit.defaults?.[k] ?? defaults[k] ?? options[k]?.[0] ?? '',
    ])
  )
}

export function fixed(value: string, precision = 6) {
  if (!/^\d+(?:\.\d+)?$/.test(value)) throw Error('Invalid amount or precision')
  const [integer, fraction = ''] = value.split('.')
  if (fraction.length > precision) throw Error('Invalid amount or precision')
  const n = BigInt(integer + fraction.padEnd(precision, '0'))
  if (n > 1000000000000000n) throw Error('Invalid amount or precision')
  return Number(n)
}
export function ceilRatio(amount: number, scale: number, rate: number) {
  if (rate <= 0) throw Error('Invalid amount or precision')
  const n = (BigInt(amount) * BigInt(scale) + BigInt(rate) - 1n) / BigInt(rate)
  if (n > 1000000000000000n) throw Error('Invalid amount or precision')
  return Number(n)
}
export function quote(values: Fields, rate: number) {
  const original = fixed(values.OriginalAmount)
  const exchange = values.Currency === 'CNY' ? fixed(values.Exchange) : 1000000
  const retail = ceilRatio(original, 1000000, exchange)
  return { retail, cost: ceilRatio(retail, 10000, rate), exchange }
}
function list(s: string) {
  return s.split(/[,\s]+/).filter(Boolean)
}
function fieldValue(key: string, value: string) {
  switch (key) {
    case 'Names':
      return value
        .split('\n')
        .map((v) => v.trim())
        .filter(Boolean)
    case 'Models':
    case 'Permissions':
    case 'Scope':
      return list(value)
    case 'Rates':
      return Object.fromEntries(
        list(value).map((pair) => {
          const [model, rate] = pair.split('=')
          return [model, fixed(rate ?? '', 4)]
        })
      )
    case 'MaxConcurrent':
    case 'CustomerLimit':
    case 'RPM':
    case 'UserID':
    case 'Target':
      return fixed(value || '0', 0)
    case 'Amount':
    case 'OriginalAmount':
    case 'Threshold':
    case 'Limit':
    case 'Daily':
    case 'Monthly':
    case 'Fee':
    case 'Exchange':
      return fixed(value || '0')
    case 'Rate':
      return fixed(value, 4)
    case 'Expires':
    case 'PaidAt':
      return value ? parseTimestampFromInput(value) : 0
    case 'SelfKeys':
    case 'AllowPayments':
    case 'AllowBrand':
    case 'Reusable':
      return value === 'yes'
    case 'IPs':
      return list(value).join('\n')
    default:
      return value
  }
}
export function buildAction(edit: Edit, values: Fields, id: string): Action {
  const action: Action = { ...edit.action, ID: id }
  const entries = fieldsFor(action).map(
    (k) =>
      [
        k === 'Scope' ? 'IDs' : k,
        fieldValue(k, (values[k] ?? '').trim()),
      ] as const
  )
  delete action.CustomerLabel
  delete action.InviteRole
  const patch = Object.fromEntries(entries)
  if (action.Op === 'brand') action.Brand = patch
  else Object.assign(action, patch)
  if (action.Op === 'receipt') {
    const preview = quote(values, Number(action.Rate))
    action.Amount = preview.retail
    action.Exchange = preview.exchange
  }
  if (
    [
      'procure',
      'procureOnline',
      'procurementReturn',
      'receipt',
      'recover',
      'checkout',
      'proof',
    ].includes(action.Op) &&
    !action.Amount
  )
    throw Error('Invalid amount or precision')
  if (
    action.Op === 'issue' &&
    (!Array.isArray(action.Names) ||
      action.Names.length < 1 ||
      action.Names.length > 20)
  )
    throw Error('Invalid input')
  if ('Name' in action && !action.Name) throw Error('Name is required')
  if ('UserID' in action && !action.UserID) throw Error('Invalid input')
  return action
}
