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

interface CTAProps {
  className?: string
  isAuthenticated?: boolean
}

export function CTA(props: CTAProps) {
  const { t } = useTranslation()
  if (props.isAuthenticated) return null
  return (
    <section className='river-public-section border-border bg-card border-t'>
      <div className='river-public-container flex flex-col items-start justify-between gap-8 md:flex-row md:items-center'>
        <div>
          <h2 className='text-2xl font-medium tracking-tight md:text-3xl'>
            {t('Bring your next idea to RIVER')}
          </h2>
          <p className='text-muted-foreground mt-3 text-sm leading-6'>
            {t(
              'Explore the available models, then connect with your own API key.'
            )}
          </p>
        </div>
        <div className='flex flex-wrap gap-3'>
          <Button className='h-12 px-6' render={<Link to='/sign-up' />}>
            {t('Start connecting')}
            <ArrowRight className='size-4' aria-hidden='true' />
          </Button>
        </div>
      </div>
    </section>
  )
}
