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
import { ArrowRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

import { HeroTerminalDemo } from '../hero-terminal-demo'
import { SafetyTips } from '../safety-tips'

interface HeroProps {
  className?: string
  isAuthenticated?: boolean
}

export function Hero(props: HeroProps) {
  const { t } = useTranslation()

  return (
    <section className='river-public-section relative pt-28! md:pt-36!'>
      <div className='river-public-container grid items-center gap-12 lg:grid-cols-2 lg:gap-16'>
        <div className='min-w-0'>
          <p className='text-primary mb-6 text-xs font-medium tracking-[0.16em]'>
            RIVER / AI GATEWAY
          </p>
          <h1 className='river-hero-title'>
            {t('One gateway for your model calls')}
          </h1>
          <p className='text-muted-foreground mt-6 max-w-lg text-base leading-7'>
            {t(
              'Manage API keys, explore model pricing and inspect usage through one clear interface.'
            )}
          </p>
          <div className='mt-8 flex flex-wrap items-center gap-3'>
            <Button
              className='h-12 px-6'
              render={
                <Link to={props.isAuthenticated ? '/dashboard' : '/sign-up'} />
              }
            >
              {props.isAuthenticated ? t('Console') : t('Start connecting')}
              <ArrowRight className='size-4' aria-hidden='true' />
            </Button>
          </div>
          <p className='text-foreground mt-9 text-sm'>
            {t('Where intelligence meets.')}
          </p>
          <SafetyTips />
        </div>
        <HeroTerminalDemo />
      </div>
    </section>
  )
}
