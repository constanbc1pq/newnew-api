import { Building2, Users } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { NavGroup } from '@/components/layout/types'

import { useRiverIdentity } from './api'
import type { Actor } from './types'

export const partnerSections = {
  overview: 'Business overview',
  customers: 'End customers',
  keys: 'Customer keys',
  transfers: 'Receipts and transfers',
  orders: 'Sales orders',
  wallet: 'Procurement wallet',
  pricing: 'Retail pricing',
  usage: 'Customer usage',
  reports: 'Profit reports',
  payments: 'Collection methods',
  branding: 'Partner branding',
  staff: 'Team members',
}
export const platformSections = {
  overview: 'Reseller overview',
  list: 'Reseller list',
  plans: 'Reseller plans',
  customers: 'End customers',
  orders: 'Purchase orders',
  pricing: 'Wholesale pricing',
  usage: 'Customer usage',
  reports: 'Distribution reports',
  reconciliation: 'Reconciliation',
}
export function canOpen(actor: Actor, section: string, platform: boolean) {
  if (platform) {
    return actor.Role === 'platform' && Object.hasOwn(platformSections, section)
  }
  if (!Object.hasOwn(partnerSections, section)) return false
  switch (actor.Role) {
    case 'owner':
      return true
    case 'finance':
      return [
        'overview',
        'customers',
        'wallet',
        'orders',
        'transfers',
        'usage',
        'reports',
      ].includes(section)
    case 'sales':
    case 'support':
      return ['overview', 'customers', 'keys', 'usage', 'orders'].includes(
        section
      )
    default:
      return false
  }
}
export function useRiverNavigation(): NavGroup[] {
  const { t } = useTranslation()
  const { data } = useRiverIdentity()
  if (!data || data.Role === 'direct' || data.Role === 'customer') return []
  const platform = data.Role === 'platform'
  const sections = platform ? platformSections : partnerSections
  const items = Object.entries(sections)
    .filter(([key]) => canOpen(data, key, platform))
    .map(([key, label]) => ({
      title: t(label),
      url: (platform ? '/dashboard/resellers/' : '/dashboard/partner/') + key,
    }))
  if (!items.length) return []
  return [
    {
      id: 'river',
      title: t('Distribution'),
      items: [
        {
          title: platform ? t('Reseller management') : t('Partner management'),
          icon: platform ? Building2 : Users,
          items,
        },
      ],
    },
  ]
}
