import { z } from 'zod'

import { parseTimestampFromInput, formatTimestampForInput } from '@/lib/format'

import type { PolicyTemplate, Action, Agency, Edit } from '../types'
import { limitDefaults } from './balances'

const fieldLengths: Record<string, number> = {
  Models: 48000,
  Rates: 48000,
  Proof: 420000,
  Names: 20 * 100 + 19,
}

export const inputSchema = z
  .record(z.string(), z.string())
  .superRefine((data, ctx) => {
    for (const [key, value] of Object.entries(data)) {
      const limit = fieldLengths[key] ?? 2000
      if (value.length > limit) {
        ctx.addIssue({ code: 'custom', path: [key], message: 'Invalid input' })
      }
    }
  })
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
  agency: ['UserID', 'Name', ...policy, 'DefaultRate'],
  saveTemplate: policy.filter((key) => key !== 'Contact'),
  policy,
  customer: ['Name', ...customer],
  customerProfile: ['Name', 'Contact', 'Note'],
  customerLimits: ['SelfKeys', ...limits],
  customerDefaults: ['Rate', 'SelfKeys', ...limits],
  retailRate: ['Rate'],
  defaults: ['Rate'],
  agencyStatus: ['State', 'Note'],
  migrate: ['UserID', 'Amount', 'Limit', 'Note'],
  issue: ['Names', 'Unlimited', 'Limit', 'Expires', 'IPs', ...limits],
  limit: ['Unlimited', 'Limit'],
  invitation: ['Expires', 'Reusable'],
  staffPolicy: ['Role', 'Scope', 'Permissions'],
  staff: ['Role', 'Expires', 'Scope', 'Permissions'],
  credit: ['Method', 'Amount', 'Note'],
  receipt: ['Currency', 'OriginalAmount', 'Method', 'Proof'],
  procure: ['Amount', 'Method', 'Reference', 'Note'],
  procureOnline: ['Amount'],
  proof: [
    'Currency',
    'OriginalAmount',
    'Exchange',
    'Method',
    'Reference',
    'Note',
  ],
  checkout: ['Amount'],
  procurementReturn: ['Amount', 'Reference', 'Note'],
  recover: ['Amount', 'Note'],
  refunded: ['Reference', 'Note'],
  paymentReview: ['Reference', 'Note'],
  resolve: ['Amount', 'Note'],
  merchant: ['Mode', 'Secret', 'Webhook'],
  offline: ['Offline', 'Method', 'Currency', 'Exchange'],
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
  Group: 'Channel group',
  Rate: 'Price multiplier',
  DefaultRate: 'Suggested retail multiplier',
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
  Currency: [
    'USD',
    'CNY',
    'EUR',
    'GBP',
    'JPY',
    'HKD',
    'SGD',
    'AUD',
    'CAD',
    'TWD',
    'KRW',
  ],
  AllowPayments: ['no', 'yes'],
  AllowBrand: ['no', 'yes'],
  SelfKeys: ['no', 'yes'],
  Reusable: ['no', 'yes'],
}
export function fieldsFor(action: Action) {
  if (
    action.Op === 'accept' &&
    (action.CustomerLabel || action.InviteRole !== 'customer')
  ) {
    return []
  }
  const keys = fields[action.Op] ?? []
  if (action.Op === 'invitation' && action.Customer) return ['Expires']
  return keys
}
export function initialFields(edit: Edit, a?: Agency): Fields {
  const now = Math.floor(Date.now() / 1000)
  const defaults: Fields = {
    ...(isPolicy(edit.action.Op)
      ? { RPM: '0', Daily: '0', Monthly: '0', CustomerLimit: '0' }
      : {}),
    Rate: '1',
    MaxConcurrent: '1',
    Method: '',
    DefaultRate: '1',
    Exchange: '1',
    PaidAt: formatTimestampForInput(now),
  }
  if (edit.action.Op === 'issue' || edit.action.Op === 'limit') {
    defaults.Unlimited =
      (edit.action.Op === 'issue' && !edit.defaults?.Limit) ||
      edit.defaults?.Limit === '0'
        ? 'yes'
        : 'no'
  }
  if (edit.action.Op === 'credit') defaults.Method = 'gift'
  if (edit.action.Op === 'proof') {
    defaults.Method = a?.CollectionMethod || ''
    defaults.Currency = a?.CollectionCurrency || 'USD'
    defaults.Exchange = String((a?.CollectionExchange || 1000000) / 1000000)
  }
  if (['customer', 'customerDefaults'].includes(edit.action.Op)) {
    const d = a?.CustomerDefaults
    defaults.Rate = String((a?.DefaultRate || 10000) / 10000)
    defaults.SelfKeys = d?.SelfKeys ? 'yes' : 'no'
    defaults.MaxConcurrent = d?.MaxConcurrent
      ? String(Math.min(d.MaxConcurrent, a?.MaxConcurrent || d.MaxConcurrent))
      : ''
    defaults.Models = d?.Models?.join(', ') || ''
    defaults.Daily = d?.Daily ? String(d.Daily / 1e6) : ''
    defaults.Monthly = d?.Monthly ? String(d.Monthly / 1e6) : ''
    defaults.RPM = d?.RPM ? String(d.RPM) : ''
  }
  if (['invitation', 'staff'].includes(edit.action.Op)) {
    defaults.Expires = formatTimestampForInput(now + 86400)
  }
  return Object.fromEntries(
    fieldsFor(edit.action).map((k) => [
      k,
      edit.defaults?.[k] ?? defaults[k] ?? options[k]?.[0] ?? '',
    ])
  )
}

export function fixed(value: string, precision = 6) {
  if (!/^\d+(?:\.\d+)?$/.test(value)) {
    throw new Error('Invalid amount or precision')
  }
  const [integer, fraction = ''] = value.split('.')
  if (fraction.length > precision) {
    throw new Error('Invalid amount or precision')
  }
  const n = BigInt(integer + fraction.padEnd(precision, '0'))
  if (n > 1000000000000000n) throw new Error('Invalid amount or precision')
  return Number(n)
}
export function ceilRatio(amount: number, scale: number, rate: number) {
  if (rate <= 0) throw new Error('Invalid amount or precision')
  const n = (BigInt(amount) * BigInt(scale) + BigInt(rate) - 1n) / BigInt(rate)
  if (n > 1000000000000000n) throw new Error('Invalid amount or precision')
  return Number(n)
}
export function quote(values: Fields, rate: number) {
  const original = fixed(values.OriginalAmount)
  const exchange = values.Currency !== 'USD' ? fixed(values.Exchange) : 1000000
  const retail = ceilRatio(original, 1000000, exchange)
  return { retail, cost: ceilRatio(retail, 10000, rate), exchange }
}
export function list(s: string) {
  return s.split(/[,\s]+/).filter(Boolean)
}
export function keyNames(value: string) {
  return value
    .split('\n')
    .map((name) => name.trim())
    .filter(Boolean)
}
function fieldValue(key: string, value: string) {
  switch (key) {
    case 'Names':
      return keyNames(value)
    case 'Models':
    case 'Permissions':
    case 'Scope':
      return list(value)
    case 'Rates':
      return Object.fromEntries(
        list(value).map((pair) => {
          const index = pair.lastIndexOf('=')
          if (index < 1) throw new Error('Invalid input')
          const model = pair.slice(0, index)
          const rate = pair.slice(index + 1)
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
    case 'DefaultRate':
    case 'Rate':
      return fixed(value, 4)
    case 'Expires':
    case 'PaidAt':
      return value ? parseTimestampFromInput(value) : 0
    case 'Unlimited':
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
export function keyLimit(values: Fields) {
  if (values.Unlimited === 'yes') return 0
  const amount = fixed(values.Limit?.trim() || '0')
  if (!amount) throw new Error('Amount must be greater than 0')
  return amount
}

export function buildAction(edit: Edit, values: Fields, id: string): Action {
  const action: Action = { ...edit.action, ID: id }
  const entries = fieldsFor(action).map(
    (k) =>
      [
        k === 'Scope' ? 'IDs' : k,
        k === 'Limit' && (action.Op === 'issue' || action.Op === 'limit')
          ? keyLimit(values)
          : fieldValue(k, (values[k] ?? '').trim()),
      ] as const
  )
  delete action.CustomerLabel
  delete action.InviteRole
  const patch = Object.fromEntries(entries)
  if (isPolicy(action.Op)) {
    const error = policyError(values)
    if (error) throw new Error(error.message)
    if (action.Op !== 'saveTemplate') {
      if (values.TemplateID) {
        action.TemplateID = values.TemplateID
        action.Revision = fixed(values.Revision, 0)
      }
      if (!patch.Plan) patch.Plan = 'Custom'
    }
  }
  if (action.Op === 'brand') action.Brand = patch
  else Object.assign(action, patch)
  if (action.Op === 'credit' && (!action.Note || !action.Amount)) {
    throw new Error('Invalid input')
  }
  if (
    action.Op === 'offline' &&
    values.Currency !== 'USD' &&
    !action.Exchange
  ) {
    throw new Error('Invalid amount or precision')
  }
  if (action.Op === 'proof') {
    const preview = quote(values, 10000)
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
  ) {
    throw new Error('Invalid amount or precision')
  }
  if (
    action.Op === 'issue' &&
    (!Array.isArray(action.Names) ||
      action.Names.length < 1 ||
      action.Names.length > 20)
  ) {
    throw new Error('Invalid input')
  }
  if ('Name' in action && !action.Name) throw new Error('Name is required')
  if ('UserID' in action && !action.UserID) throw new Error('Invalid input')
  if (action.Op === 'customer' && values.AccountMode !== 'link') {
    action.Login = values.Login?.trim() || values.Name?.trim()
  }
  if (action.Op === 'customer' && values.AccountMode === 'link') {
    action.Op = 'linkCustomer'
    action.UserID = fixed(values.MatchedUser, 0)
  }
  return action
}
export function isPolicy(op: string) {
  return ['agency', 'policy', 'saveTemplate'].includes(op)
}
export function modelList(value: string) {
  return list(value || '')
}
export function overrides(value: string) {
  return new Map(
    list(value || '').map((pair) => {
      const index = pair.lastIndexOf('=')
      return [pair.slice(0, index), pair.slice(index + 1)]
    })
  )
}
export function policyError(v: Fields) {
  const invalid = (key: string, message = 'Invalid input') => ({ key, message })
  const models = modelList(v.Models)
  if ('UserID' in v && !/^[1-9]\d*$/.test(v.UserID)) {
    return invalid('UserID', 'Select a platform user')
  }
  const bytes = (s: string) => new TextEncoder().encode(s.trim()).length
  if ('Name' in v && (!v.Name.trim() || bytes(v.Name) > 150)) {
    return invalid('Name', 'Invalid reseller name')
  }
  if (!('Contact' in v) && !v.Plan.trim()) {
    return invalid('Plan', 'Name is required')
  }
  if (bytes(v.Plan) > 100) return invalid('Plan')
  if (bytes(v.Contact || '') > 300) return invalid('Contact')
  if (bytes(v.ProcurementInstructions || '') > 2000) {
    return invalid('ProcurementInstructions')
  }
  if (!v.Group.trim()) return invalid('Group', 'Select a group')
  if (
    !models.length ||
    models.length > 256 ||
    new Set(models).size !== models.length
  ) {
    return invalid('Models', 'Select 1 to 256 available models')
  }
  const validRate = (s: string) =>
    /^\d+(\.\d{1,4})?$/.test(s) && Number(s) > 0 && Number(s) <= 100
  if (
    v.DefaultRate !== undefined &&
    (!validRate(v.DefaultRate) || Number(v.DefaultRate) < 1)
  ) {
    return invalid('DefaultRate')
  }
  if (!validRate(v.Rate)) {
    return invalid('Rate', 'Enter a multiplier from 0.0001 to 100')
  }
  for (const [model, rate] of overrides(v.Rates)) {
    if (!models.includes(model) || !validRate(rate)) {
      return invalid('Rates', 'Enter a multiplier from 0.0001 to 100')
    }
  }
  for (const key of ['CustomerLimit', 'RPM', 'Daily', 'Monthly']) {
    if (v[`Limited${key}`] && !(Number(v[key]) > 0)) return invalid(key)
  }
  for (const key of ['MaxConcurrent', 'CustomerLimit', 'RPM']) {
    const n = Number(v[key])
    if (
      !/^\d+$/.test(v[key]) ||
      n < (key === 'MaxConcurrent' ? 1 : 0) ||
      n > (key === 'MaxConcurrent' ? 500 : 100000)
    ) {
      return invalid(key)
    }
  }
  for (const key of ['Daily', 'Monthly', 'Threshold']) {
    try {
      fixed(key === 'Threshold' ? v[key] || '0' : v[key])
    } catch {
      return invalid(key, 'Invalid amount or precision')
    }
  }
}

export function templateDefaults(plan: PolicyTemplate) {
  return {
    ...limitDefaults(plan),
    Plan: plan.Plan,
    Group: plan.Group,
    Rate: String(plan.Rate / 10000),
    Rates: Object.entries(plan.Rates ?? {})
      .map(([name, n]) => `${name}=${n / 10000}`)
      .join(','),
    ProcurementInstructions: plan.ProcurementInstructions,
    AllowBrand: plan.AllowBrand ? 'yes' : 'no',
    AllowPayments: plan.AllowPayments ? 'yes' : 'no',
    Threshold: String(plan.Threshold / 1e6),
    CustomerLimit: String(plan.CustomerLimit),
  }
}

export function validRetailRate(value: string) {
  return (
    /^\d+(\.\d{1,4})?$/.test(value) &&
    Number(value) >= 1 &&
    Number(value) <= 100
  )
}

export function validCustomerLogin(value?: string) {
  return !!value && /^[a-zA-Z0-9_][a-zA-Z0-9_.-]{2,19}$/.test(value)
}
export function customerError(op: string, agency: Agency, v: Fields) {
  if (op === 'customer' && v.AccountMode === 'link' && !v.MatchedUser) {
    return 'Find an eligible account first'
  }
  if (['customer', 'customerProfile'].includes(op) && !v.Name?.trim()) {
    return 'Enter a customer name'
  }
  if (
    op === 'customer' &&
    v.AccountMode !== 'link' &&
    !validCustomerLogin(v.Login?.trim() || v.Name?.trim())
  ) {
    return 'Invalid customer login'
  }
  if (v.Rate !== undefined && !validRetailRate(v.Rate)) {
    return 'Enter a retail multiplier from 1 to 100 with up to 4 decimal places.'
  }
  if (
    v.MaxConcurrent &&
    (!/^\d+$/.test(v.MaxConcurrent) ||
      Number(v.MaxConcurrent) < 1 ||
      Number(v.MaxConcurrent) > agency.MaxConcurrent)
  ) {
    return 'Concurrency must be within the reseller limit.'
  }
  if (v.RPM && (!/^\d+$/.test(v.RPM) || Number(v.RPM) > 100000)) {
    return 'Invalid request limit'
  }
  for (const k of ['Daily', 'Monthly']) {
    if (
      v[k] &&
      (!/^\d+(\.\d{1,6})?$/.test(v[k]) || Number(v[k]) > 1000000000)
    ) {
      return 'Invalid amount or precision'
    }
  }
  if (modelList(v.Models).some((m) => !agency.Models?.includes(m))) {
    return 'Unavailable models'
  }
  return ''
}
