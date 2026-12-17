import {
  Building2,
  Users,
  Wallet,
  ChartColumn,
  Store,
  Settings,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { NavGroup } from '@/components/layout/types'

import { useRiverIdentity } from './api'
import type { Actor } from './types'

export const partnerSections = {
  overview: 'Business overview',
  customers: 'End customers',
  keys: 'Customer keys',
  transfers: 'Customer top-ups',
  orders: 'Sales orders',
  wallet: 'Procurement wallet',
  pricing: 'Retail pricing',
  usage: 'Customer usage',
  reports: 'Business reports',
  audit: 'Operation log',
  payments: 'Collection methods',
  defaults: 'Customer defaults',
  branding: 'Brand settings',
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
    return (
      actor.Role === 'platform' &&
      (section === 'manage' || Object.hasOwn(platformSections, section))
    )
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
        'audit',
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
  const groups = platform
    ? [
        {
          title: t('Reseller management'),
          icon: Building2,
          sections: platformSections,
        },
      ]
    : [
        {
          title: t('Business management'),
          icon: Store,
          sections: ['overview', 'pricing'],
        },
        { title: t('Customers'), icon: Users, sections: ['customers', 'keys'] },
        {
          title: t('Financial management'),
          icon: Wallet,
          sections: ['transfers', 'orders', 'wallet', 'payments'],
        },
        {
          title: t('Data and reports'),
          icon: ChartColumn,
          sections: ['usage', 'reports', 'audit'],
        },
        {
          title: t('Settings'),
          icon: Settings,
          sections: ['defaults', 'branding', 'staff'],
        },
      ]
  const items = groups
    .map(({ title, icon, sections }) => {
      const pages = Array.isArray(sections)
        ? Object.entries(partnerSections).filter(([key]) =>
            sections.includes(key)
          )
        : Object.entries(sections)
      return {
        title,
        icon,
        items: pages
          .filter(([key]) => canOpen(data, key, platform))
          .map(([key, label]) => ({
            title: t(label),
            url:
              (platform ? '/dashboard/resellers/' : '/dashboard/partner/') +
              key,
          })),
      }
    })
    .filter((group) => group.items.length > 0)
  return items.length ? [{ id: 'river', title: t('Distribution'), items }] : []
}
