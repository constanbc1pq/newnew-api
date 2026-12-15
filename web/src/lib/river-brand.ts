/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
/** Product presentation defaults; upstream project attribution stays intact. */
export const RIVER_BRAND = {
  name: 'RIVER',
  nameZh: '大河 RIVER',
  slogan: 'Where intelligence meets',
  mark: '/brand/river/mark-cobalt-v1.svg',
  favicon: '/brand/river/favicon-v1.svg',
  share: '/brand/river/share-v1.png',
  shareZh: '/brand/river/share-zh-v1.png',
} as const

export function resolveRiverName(name?: string): string {
  if (!name?.trim() || name === 'New API') return RIVER_BRAND.name
  return name
}

export function resolveRiverLogo(logo?: string): string {
  if (!logo || logo === '/logo.png') return RIVER_BRAND.mark
  return logo
}

const PAGE_TITLE_KEYS: Record<string, string> = {
  pricing: 'Model Square',
  rankings: 'Rankings',
  about: 'About',
  dashboard: 'Dashboard',
  keys: 'API Keys',
  'usage-logs': 'Usage Logs',
  wallet: 'Wallet',
  profile: 'Profile',
  security: 'Security',
  playground: 'Playground',
  channels: 'Channels',
  models: 'Models',
  users: 'Users',
  subscriptions: 'Subscriptions',
  'system-settings': 'System Settings',
  'system-info': 'System Information',
  'sign-in': 'Sign in',
  'sign-up': 'Sign up',
  setup: 'Initial Setup',
  'redemption-codes': 'Redemption Codes',
  'task-plugins': 'Task Plugins',
  chat: 'Chat',
  chat2link: 'Chat',
  'forgot-password': 'Forgot password',
  reset: 'Reset password',
  user: 'Reset password',
  otp: 'Two-Factor Authentication',
  oauth: 'Sign in',
  register: 'Sign up',
  '401': 'Unauthorized Access',
  '403': 'Access Forbidden',
  '404': 'Oops! Page Not Found!',
  '500': 'Oops! Something went wrong',
  '503': 'Website is under maintenance!',
  'privacy-policy': 'Privacy Policy',
  'user-agreement': 'User Agreement',
}

export function getRiverPageTitleKey(pathname: string): string | undefined {
  const section = pathname.split('/')[1]
  return Object.hasOwn(PAGE_TITLE_KEYS, section)
    ? PAGE_TITLE_KEYS[section]
    : undefined
}
