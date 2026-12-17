import { z } from 'zod'

import { parseTimestampFromInput } from '@/lib/format'

import type { Agency, CustomerAccount } from '../types'
import { fixed, keyNames, list, modelList, type Fields } from './actions'

const network = z.union([z.ipv4(), z.ipv6(), z.cidrv4(), z.cidrv6()])

export function issueModels(agency: Agency, customer: CustomerAccount) {
  const allowed = customer.Models
  return (agency.Models ?? []).filter(
    (name) => !allowed?.length || allowed.includes(name)
  )
}

export function issueConcurrency(agency: Agency, customer: CustomerAccount) {
  // Customer views omit the reseller ceiling.
  if (!agency.MaxConcurrent) return customer.MaxConcurrent
  if (customer.InheritConcurrency) return agency.MaxConcurrent
  return Math.min(agency.MaxConcurrent, customer.MaxConcurrent)
}

export function issueError(
  agency: Agency,
  customer: CustomerAccount,
  v: Fields
) {
  const names = keyNames(v.Names)
  const encoder = new TextEncoder()
  if (
    !names.length ||
    names.length > 20 ||
    names.some((n) => encoder.encode(n).length > 100)
  ) {
    return { key: 'Names', message: 'Use 1 to 20 names, up to 100 bytes each.' }
  }
  for (const key of ['Daily', 'Monthly']) {
    try {
      fixed(v[key].trim() || '0')
    } catch {
      return { key, message: 'Invalid amount or precision' }
    }
  }
  if (v.Expires && !(parseTimestampFromInput(v.Expires) > Date.now() / 1000)) {
    return {
      key: 'Expires',
      message: 'Expiration time cannot be earlier than current time',
    }
  }
  if (
    v.MaxConcurrent &&
    (!/^\d+$/.test(v.MaxConcurrent) ||
      Number(v.MaxConcurrent) < 1 ||
      Number(v.MaxConcurrent) > issueConcurrency(agency, customer))
  ) {
    return {
      key: 'MaxConcurrent',
      message: 'Concurrency cannot exceed the customer limit.',
    }
  }
  if (v.RPM && (!/^\d+$/.test(v.RPM) || Number(v.RPM) > 100000)) {
    return { key: 'RPM', message: 'Invalid request limit' }
  }
  const addresses = list(v.IPs)
  if (
    (v.IPs.trim() && !addresses.length) ||
    encoder.encode(addresses.join('\n')).length > 1024 ||
    addresses.some((ip) => !network.safeParse(ip).success)
  ) {
    return {
      key: 'IPs',
      message: 'Separate IP addresses or CIDR ranges with commas.',
    }
  }
  const models = issueModels(agency, customer)
  const selected = modelList(v.Models)
  if (
    !models.length ||
    selected.length > 256 ||
    selected.some((m) => !models.includes(m))
  ) {
    return { key: 'Models', message: 'Select 1 to 256 available models' }
  }
}

export function gatewayURL(gateway: string) {
  const base = gateway.replace(/\/+$/, '')
  return base.endsWith('/v1') ? base : `${base}/v1`
}
