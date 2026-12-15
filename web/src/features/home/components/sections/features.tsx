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
import { Code, KeyRound, ListChecks, Settings2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

interface FeaturesProps {
  className?: string
}

export function Features(_props: FeaturesProps) {
  const { t } = useTranslation()
  const features = [
    {
      icon: Code,
      title: t('A familiar interface'),
      description: t(
        'Connect applications through the API formats supported by your configured channels.'
      ),
    },
    {
      icon: KeyRound,
      title: t('Access you can manage'),
      description: t(
        'Create and manage API keys using the access controls available to your account.'
      ),
    },
    {
      icon: ListChecks,
      title: t('Usage you can inspect'),
      description: t(
        'Review request records and usage with the filters and details provided by your console.'
      ),
    },
    {
      icon: Settings2,
      title: t('Configuration in one place'),
      description: t(
        'Manage model and channel settings from the existing administration tools.'
      ),
    },
  ]
  return (
    <section className='river-public-section'>
      <div className='river-public-container'>
        <div className='mb-10 max-w-xl'>
          <p className='text-primary mb-3 text-xs font-medium'>
            {t('Core Features')}
          </p>
          <h2 className='text-2xl font-medium tracking-tight md:text-3xl'>
            {t('A clear path from access to insight')}
          </h2>
        </div>
        <div className='border-border bg-border grid gap-px overflow-hidden rounded-xl border md:grid-cols-2'>
          {features.map((feature, index) => (
            <article key={feature.title} className='bg-card p-6 md:p-8'>
              <div className='text-primary mb-6 flex items-center justify-between'>
                <feature.icon
                  className='size-5'
                  strokeWidth={1.5}
                  aria-hidden='true'
                />
                <span className='text-muted-foreground text-xs tabular-nums'>
                  0{index + 1}
                </span>
              </div>
              <h3 className='mb-3 text-lg font-medium'>{feature.title}</h3>
              <p className='text-muted-foreground max-w-lg text-sm leading-6'>
                {feature.description}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
