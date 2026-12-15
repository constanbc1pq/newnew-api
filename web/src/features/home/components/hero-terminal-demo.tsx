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
import { useTranslation } from 'react-i18next'

import { CopyButton } from '@/components/copy-button'
import { cn } from '@/lib/utils'

const REQUEST_EXAMPLE = String.raw`curl "$RIVER_BASE_URL/v1/chat/completions" \
  -H "Authorization: Bearer $RIVER_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "YOUR_ENABLED_MODEL",
    "messages": [{ "role": "user", "content": "Hello" }]
  }'`

export function HeroTerminalDemo(props: { className?: string }) {
  const { t } = useTranslation()

  return (
    <figure className={cn('min-w-0', props.className)}>
      <div
        className='relative flex h-48 items-center justify-center overflow-hidden md:h-60'
        aria-hidden='true'
      >
        <svg
          viewBox='0 0 520 220'
          className='absolute inset-0 size-full'
          fill='none'
        >
          <path
            d='M35 8V50C35 100 115 100 194 122'
            stroke='var(--primary)'
            strokeWidth='22'
          />
          <path d='M260 8V122' stroke='var(--primary)' strokeWidth='22' />
          <path
            d='M485 8V50C485 100 405 100 326 122'
            stroke='#9BB6FF'
            strokeWidth='22'
          />
          <path d='M260 148V220' stroke='var(--primary)' strokeWidth='22' />
        </svg>
        <div className='bg-primary relative mt-6 flex size-24 items-center justify-center rounded-2xl'>
          <img
            src='/brand/river/mark-white-v1.svg'
            alt=''
            className='size-14'
          />
        </div>
      </div>
      <div className='border-border bg-card relative overflow-hidden rounded-xl border'>
        <div className='border-border flex items-center justify-between gap-3 border-b px-4 py-3'>
          <span className='text-muted-foreground text-xs'>
            {t('Example request')}
          </span>
          <CopyButton
            value={REQUEST_EXAMPLE}
            size='sm'
            aria-label={t('Copy example request')}
          />
        </div>
        <pre className='text-foreground overflow-x-auto p-5 text-[11px] leading-6 sm:text-xs'>
          <code>{REQUEST_EXAMPLE}</code>
        </pre>
      </div>
      <figcaption className='text-muted-foreground mt-3 text-xs leading-5'>
        {t(
          'Illustration of a single request. Choose an enabled model and supply your own base URL and key.'
        )}
      </figcaption>
    </figure>
  )
}
