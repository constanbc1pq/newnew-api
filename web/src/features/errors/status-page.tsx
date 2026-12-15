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
import type { ReactNode } from 'react'

import { ErrorState } from '@/components/error-state'
import { LanguageSwitcher } from '@/components/language-switcher'
import { HeaderLogo } from '@/components/layout/components/header-logo'
import {
  resolveRiverLogo,
  resolveRiverName,
  RIVER_BRAND,
} from '@/lib/river-brand'
import { cn } from '@/lib/utils'
import { useSystemConfigStore } from '@/stores/system-config-store'

type StatusPageProps = {
  code?: number
  title: string
  description: string
  action?: ReactNode
  minimal?: boolean
  className?: string
}

/** HTTP status presentation composed from the shared error and brand controls. */
export function StatusPage(props: StatusPageProps) {
  const config = useSystemConfigStore((state) => state.config)
  const name = resolveRiverName(config.systemName)
  return (
    <section
      data-minimal={props.minimal || undefined}
      className={cn(
        'river-status-page flex min-h-full w-full flex-col gap-8 p-4 sm:p-8',
        props.className
      )}
    >
      {!props.minimal && (
        <header className='flex items-center justify-between gap-4'>
          <Link to='/' className='flex min-w-0 items-center gap-3 font-medium'>
            <HeaderLogo
              src={resolveRiverLogo(config.logo)}
              alt={name}
              loading={false}
              logoLoaded
            />
            <div className='grid min-w-0'>
              <span className='truncate text-xl font-semibold tracking-tight'>
                {name}
              </span>
              <span
                className='text-muted-foreground truncate text-[11px] leading-4 sm:text-xs'
                title={RIVER_BRAND.slogan}
              >
                {RIVER_BRAND.slogan}
              </span>
            </div>
          </Link>
          <LanguageSwitcher />
        </header>
      )}
      <div className='mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center py-8'>
        <h1
          aria-label={props.code ? String(props.code) : props.title}
          className='text-center text-5xl font-medium tracking-tight tabular-nums sm:text-7xl'
        >
          {!props.minimal && props.code}
        </h1>
        <ErrorState
          title={props.title}
          description={props.description}
          action={props.action}
          className='min-h-0 border-0 py-6 [&_[data-slot=empty-content]]:w-full'
        />
      </div>
    </section>
  )
}
