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
import { Code, KeyRound, ListChecks } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export function HowItWorks() {
  const { t } = useTranslation()
  const steps = [
    {
      icon: KeyRound,
      title: t('Create an API key'),
      description: t(
        'Sign in and create a key with the permissions your application needs.'
      ),
    },
    {
      icon: Code,
      title: t('Connect your application'),
      description: t(
        'Set your gateway base URL, choose an enabled model and send your request.'
      ),
    },
    {
      icon: ListChecks,
      title: t('Review your usage'),
      description: t('Inspect request records and usage from your console.'),
    },
  ]
  return (
    <section className='river-public-section border-border border-t'>
      <div className='river-public-container'>
        <h2 className='mb-10 text-2xl font-medium tracking-tight md:text-3xl'>
          {t('Three steps to get started')}
        </h2>
        <div className='grid gap-8 md:grid-cols-3 md:gap-12'>
          {steps.map((step, index) => (
            <article key={step.title}>
              <div className='text-primary mb-5 flex items-center gap-3'>
                <span className='border-border flex size-10 items-center justify-center rounded-lg border text-sm tabular-nums'>
                  0{index + 1}
                </span>
                <step.icon
                  className='size-5'
                  strokeWidth={1.5}
                  aria-hidden='true'
                />
              </div>
              <h3 className='mb-3 text-base font-medium'>{step.title}</h3>
              <p className='text-muted-foreground text-sm leading-6'>
                {step.description}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
