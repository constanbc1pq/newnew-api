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
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useMediaQuery } from '@/hooks/use-media-query'

import { RIVER_SAFETY_TIP_KEYS } from '../safety-tips'

const CHARACTER_DELAY = 28
const COMPLETE_TIP_HOLD = 8000

function TipRotation({
  tips,
  reducedMotion,
}: {
  tips: string[]
  reducedMotion: boolean
}) {
  const { t } = useTranslation()
  const [frame, setFrame] = useState({ index: 0, length: 0 })
  const text = tips[frame.index]
  const characters = useMemo(() => [...text], [text])
  const complete = reducedMotion || frame.length >= characters.length

  useEffect(() => {
    const timer = window.setTimeout(
      () => {
        setFrame((current) =>
          complete
            ? { index: (current.index + 1) % tips.length, length: 0 }
            : { ...current, length: current.length + 1 }
        )
      },
      complete ? COMPLETE_TIP_HOLD : CHARACTER_DELAY
    )
    return () => window.clearTimeout(timer)
  }, [complete, frame.index, frame.length, tips.length])

  return (
    <section
      aria-label={t('Connection safety tips')}
      className='border-border mt-9 border-t pt-5'
    >
      <p className='text-muted-foreground mb-3 text-xs'>
        {t('A little care goes a long way')}
      </p>
      <div className='relative min-h-24 text-sm leading-6 sm:min-h-20 lg:min-h-24'>
        {/* Reserve the current sentence's full height while letters appear. */}
        <p className='invisible' aria-hidden='true'>
          {text}
          <span className='inline-block w-1.5' />
        </p>
        <p
          className='absolute inset-x-0 top-0'
          aria-hidden='true'
          data-testid='safety-tip-typing'
        >
          {reducedMotion ? text : characters.slice(0, frame.length).join('')}
          {!reducedMotion && (
            <span className='bg-primary ml-0.5 inline-block h-3.5 w-px align-middle' />
          )}
        </p>
        {/* Expose a complete sentence, without announcing each typed character. */}
        <p className='sr-only' aria-live='off'>
          {text}
        </p>
      </div>
    </section>
  )
}

export function SafetyTips() {
  const { t, i18n } = useTranslation()
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  return (
    <TipRotation
      key={i18n.resolvedLanguage || i18n.language}
      tips={RIVER_SAFETY_TIP_KEYS.map((key) => t(key))}
      reducedMotion={reducedMotion}
    />
  )
}
