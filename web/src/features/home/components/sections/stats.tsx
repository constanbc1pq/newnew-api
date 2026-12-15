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
import { KeyRound, Layers, ListChecks, Network } from 'lucide-react'
import { useTranslation } from 'react-i18next'

interface StatsProps {
  className?: string
}

export function Stats(_props: StatsProps) {
  const { t } = useTranslation()
  const capabilities = [
    { icon: Layers, label: t('Model access') },
    { icon: KeyRound, label: t('API key management') },
    { icon: ListChecks, label: t('Usage records') },
    { icon: Network, label: t('Channel configuration') },
  ]
  return (
    <section
      className='border-border bg-card border-y px-4 py-7 md:px-8'
      aria-label={t('Gateway capabilities')}
    >
      <div className='river-public-container grid grid-cols-2 gap-6 md:grid-cols-4'>
        {capabilities.map((capability) => (
          <div key={capability.label} className='flex items-center gap-3'>
            <capability.icon
              className='text-primary size-4 shrink-0'
              strokeWidth={1.5}
              aria-hidden='true'
            />
            <span className='text-foreground text-sm'>{capability.label}</span>
          </div>
        ))}
      </div>
    </section>
  )
}
