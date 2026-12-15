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
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { LanguageSwitcher } from '@/components/language-switcher'
import { HeaderLogo } from '@/components/layout/components/header-logo'
import { Skeleton } from '@/components/ui/skeleton'
import { useSystemConfig } from '@/hooks/use-system-config'
import { RIVER_BRAND } from '@/lib/river-brand'

type AuthLayoutProps = {
  children: React.ReactNode
}

export function AuthLayout({ children }: AuthLayoutProps) {
  const { t } = useTranslation()
  const { systemName, logo, loading } = useSystemConfig()

  return (
    <div className='relative grid min-h-svh max-w-none'>
      <Link
        to='/'
        className='absolute top-4 left-4 z-10 flex max-w-[calc(100%-6rem)] items-center gap-2 transition-opacity hover:opacity-80 sm:top-8 sm:left-8'
      >
        <div className='relative h-8 w-8'>
          {loading ? (
            <Skeleton className='absolute inset-0 rounded-full' />
          ) : (
            <HeaderLogo
              src={logo}
              alt={t('Logo')}
              loading={false}
              logoLoaded
              className='h-8 w-8 object-contain'
            />
          )}
        </div>
        {loading ? (
          <Skeleton className='h-6 w-24' />
        ) : (
          <div className='grid min-w-0'>
            <span className='truncate text-xl font-semibold tracking-tight'>
              {systemName}
            </span>
            <span
              className='text-muted-foreground truncate text-[11px] leading-4 sm:text-xs'
              title={RIVER_BRAND.slogan}
            >
              {RIVER_BRAND.slogan}
            </span>
          </div>
        )}
      </Link>
      <div className='absolute top-4 right-4 sm:top-8 sm:right-8'>
        <LanguageSwitcher />
      </div>
      <div className='container flex items-center py-20'>
        <div className='mx-auto flex w-full flex-col justify-center space-y-4 px-4 py-8 sm:w-[480px] sm:p-8'>
          {children}
        </div>
      </div>
    </div>
  )
}
